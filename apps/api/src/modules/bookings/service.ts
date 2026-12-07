import type { Booking, BookingStatus as DbStatus, PaymentMethod, Prisma, VehicleType } from "@prisma/client";
import {
  ACTIVE_STATUSES,
  canTransition,
  checkDriverEligibility,
  haversineMeters,
  settlementDirection,
  splitCommission,
  VEHICLES,
  type Actor,
  type BookingStatus,
} from "@sylhet-ride/core";
import { config, defaults } from "../../config.js";
import { prisma, type Tx } from "../../lib/prisma.js";
import { bookingCode, randomToken } from "../../lib/crypto.js";
import { badRequest, conflict, forbidden, HttpError, notFound } from "../../lib/errors.js";
import { getSetting } from "../../lib/settings.js";
import { logger } from "../../lib/logger.js";
import { closeBookingRoom, emitToBooking, emitToUser, emitToUsers } from "../../realtime/bus.js";
import { notify } from "../notifications/service.js";
import { getActiveFareConfig } from "../fares/service.js";

const ACTIVE = ACTIVE_STATUSES as DbStatus[];

// ───────────────────────────── Create ─────────────────────────────

export async function createBooking(userId: string, input: { estimateId: string; paymentMethod: PaymentMethod; idempotencyKey: string }) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { customer: true } });
  if (!user.phoneVerified) throw forbidden("Please verify your phone number before booking.");
  if (user.status !== "ACTIVE" || !user.customer) throw forbidden("This account cannot make bookings.");
  if (await getSetting("maintenance_mode", false)) throw new HttpError(503, "MAINTENANCE", "Booking is paused for maintenance.");
  const customerId = user.customer.id;

  // Idempotency: the same client key always returns the same booking (safe to retry on a bad network).
  const existing = await prisma.booking.findUnique({ where: { customerId_idempotencyKey: { customerId, idempotencyKey: input.idempotencyKey } } });
  if (existing) return existing;

  const estimate = await prisma.fareEstimate.findUnique({ where: { id: input.estimateId }, include: { fareConfiguration: true, booking: true } });
  if (!estimate) throw notFound("Fare estimate");
  if (estimate.userId && estimate.userId !== userId) throw forbidden();
  if (estimate.booking) throw conflict("ESTIMATE_USED", "This estimate has already been used. Please get a new estimate.");
  if (estimate.expiresAt < new Date()) throw badRequest("ESTIMATE_EXPIRED", "This fare estimate has expired. Please check the fare again.");

  // Fare config must still be active: if admin changed fares, the customer must see the new price first.
  const current = await getActiveFareConfig(estimate.fareConfiguration.operatingAreaId, estimate.vehicleType);
  if (current.id !== estimate.fareConfigurationId) throw conflict("FARE_CHANGED", "Fares were updated. Please check the new fare before booking.");

  // Noah / Hiace (long-distance) need the customer's voter ID on file as well as the verified phone.
  if (VEHICLES[estimate.vehicleType].requiresCustomerNid && !user.customer.nidNumberEnc) {
    throw conflict("NID_REQUIRED", "Please add your voter ID (NID) number before booking a Noah or Hiace.");
  }

  const timeoutSec = await getSetting("booking_search_timeout_sec", defaults.bookingSearchTimeoutSec);

  let booking: Booking;
  try {
    booking = await prisma.$transaction(async (tx) => {
      const b = await tx.booking.create({
        data: {
          code: bookingCode(),
          customerId,
          operatingAreaId: estimate.fareConfiguration.operatingAreaId,
          fareEstimateId: estimate.id,
          vehicleType: estimate.vehicleType,
          dropoffDistrict: estimate.dropoffDistrict,
          paymentMethod: input.paymentMethod,
          idempotencyKey: input.idempotencyKey,
          pickupLat: estimate.pickupLat,
          pickupLng: estimate.pickupLng,
          pickupAddress: estimate.pickupAddress,
          dropoffLat: estimate.dropoffLat,
          dropoffLng: estimate.dropoffLng,
          dropoffAddress: estimate.dropoffAddress,
          estimatedFarePoisha: estimate.totalPoisha,
          commissionBps: estimate.fareConfiguration.commissionBps, // snapshot so later rate changes don't alter this trip
          requestExpiresAt: new Date(Date.now() + timeoutSec * 1000),
        },
      });
      await tx.bookingStatusHistory.create({ data: { bookingId: b.id, toStatus: "SEARCHING", actor: "CUSTOMER", actorId: userId } });
      await tx.payment.create({
        data: {
          bookingId: b.id,
          method: input.paymentMethod,
          amountPoisha: estimate.totalPoisha,
          isSandbox: config.BKASH_MODE !== "production",
          merchantInvoice: b.code,
          idempotencyKey: `pay:${b.id}`,
        },
      });
      return b;
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") {
      // Either a retried request (return it) or another active booking exists (partial unique index).
      const retry = await prisma.booking.findUnique({ where: { customerId_idempotencyKey: { customerId, idempotencyKey: input.idempotencyKey } } });
      if (retry) return retry;
      throw conflict("ACTIVE_BOOKING_EXISTS", "You already have an active ride. Finish or cancel it first.");
    }
    throw err;
  }

  await notify({ userId, template: "BOOKING_REQUESTED", title: `Looking for a ${VEHICLES[booking.vehicleType].en}`, body: `Booking ${booking.code} — we're finding a driver near you.`, data: { bookingId: booking.id } });
  offerToNearbyDrivers(booking).catch((err) => logger.error({ err, bookingId: booking.id }, "driver offer failed"));
  return booking;
}

// ───────────────────────────── Matching ─────────────────────────────

export async function findEligibleDriverUserIds(pickup: { lat: number; lng: number }, vehicleType: VehicleType) {
  const radius = await getSetting("match_radius_m", defaults.matchRadiusMeters);
  const freshSince = new Date(Date.now() - 2 * 60_000);
  // Bounding box prefilter (~1° lat ≈ 111 km) before exact distance.
  const dLat = radius / 111_000;
  const dLng = radius / (111_000 * Math.cos((pickup.lat * Math.PI) / 180));
  const drivers = await prisma.driver.findMany({
    where: {
      status: "APPROVED",
      isOnline: true,
      user: { status: "ACTIVE" },
      lastLocationAt: { gte: freshSince },
      lastLat: { gte: pickup.lat - dLat, lte: pickup.lat + dLat },
      lastLng: { gte: pickup.lng - dLng, lte: pickup.lng + dLng },
      bookings: { none: { status: { in: ACTIVE } } },
      vehicles: { some: { isActive: true, type: vehicleType } },
    },
    include: { documents: { where: { deletedAt: null } }, vehicles: { where: { isActive: true }, include: { documents: { where: { deletedAt: null } } } } },
    take: 50,
  });
  return drivers
    .filter((d) => haversineMeters(pickup, { lat: d.lastLat!, lng: d.lastLng! }) <= radius)
    .filter((d) => isDriverEligible(d, { ignoreOnline: false, vehicleType }))
    .map((d) => d.userId);
}

type DriverWithDocs = Prisma.DriverGetPayload<{ include: { documents: true; vehicles: { include: { documents: true } } } }>;

export function isDriverEligible(d: DriverWithDocs, opts: { ignoreOnline: boolean; hasActiveTrip?: boolean; vehicleType?: VehicleType }) {
  const vehicle = d.vehicles.find((v) => v.isActive && (!opts.vehicleType || v.type === opts.vehicleType));
  const docs = [...d.documents, ...(vehicle?.documents ?? [])].map((doc) => ({
    type: doc.type,
    verified: doc.reviewStatus === "VERIFIED",
    expiresAt: doc.expiresAt,
  }));
  const result = checkDriverEligibility({
    status: d.status,
    isOnline: opts.ignoreOnline ? true : d.isOnline,
    documents: docs,
    requiredDocumentTypes: defaults.requiredDriverDocuments,
    hasActiveTrip: opts.hasActiveTrip ?? false,
  });
  return result.eligible && Boolean(vehicle);
}

async function offerToNearbyDrivers(booking: Booking) {
  const driverUserIds = await findEligibleDriverUserIds({ lat: booking.pickupLat, lng: booking.pickupLng }, booking.vehicleType);
  const countdown = await getSetting("acceptance_countdown_sec", defaults.acceptanceCountdownSec);
  emitToUsers(driverUserIds, "ride:offer", {
    bookingId: booking.id,
    code: booking.code,
    vehicleType: booking.vehicleType,
    dropoffDistrict: booking.dropoffDistrict,
    pickup: { lat: booking.pickupLat, lng: booking.pickupLng, address: booking.pickupAddress },
    dropoff: { lat: booking.dropoffLat, lng: booking.dropoffLng, address: booking.dropoffAddress },
    estimatedFarePoisha: booking.estimatedFarePoisha,
    paymentMethod: booking.paymentMethod,
    countdownSec: countdown,
  });
  return driverUserIds.length;
}

// ───────────────────────────── Accept (race-safe) ─────────────────────────────

/**
 * Several drivers may tap "Accept" at the same moment. Exactly one wins because the
 * UPDATE only matches a row that is still SEARCHING (or assigned to this driver) — the
 * database applies it atomically. The partial unique index bookings_one_active_per_driver
 * additionally stops one driver holding two active rides.
 */
export async function acceptBooking(driverUserId: string, bookingId: string) {
  const driver = await prisma.driver.findUnique({
    where: { userId: driverUserId },
    include: { documents: { where: { deletedAt: null } }, vehicles: { where: { isActive: true }, include: { documents: { where: { deletedAt: null } } } } },
  });
  if (!driver) throw forbidden();
  const target = await prisma.booking.findUnique({ where: { id: bookingId }, select: { vehicleType: true } });
  if (!target) throw notFound("Booking");
  // A driver can only accept rides for the type of vehicle they drive.
  if (!isDriverEligible(driver, { ignoreOnline: false, vehicleType: target.vehicleType })) {
    throw forbidden("You are not eligible to accept this ride. Check your status, documents and vehicle type.");
  }
  const vehicle = driver.vehicles.find((v) => v.isActive && v.type === target.vehicleType)!;

  let won: Booking | null = null;
  try {
    won = await prisma.$transaction(async (tx) => {
      const now = new Date();
      const result = await tx.booking.updateMany({
        where: {
          id: bookingId,
          requestExpiresAt: { gt: now },
          vehicleType: target.vehicleType,
          OR: [{ status: "SEARCHING", driverId: null }, { status: "DRIVER_ASSIGNED", driverId: driver.id }],
        },
        data: { status: "DRIVER_ACCEPTED", driverId: driver.id, vehicleId: vehicle.id, acceptedAt: now, version: { increment: 1 } },
      });
      if (result.count !== 1) return null;
      await tx.bookingStatusHistory.create({ data: { bookingId, fromStatus: "SEARCHING", toStatus: "DRIVER_ACCEPTED", actor: "DRIVER", actorId: driverUserId } });
      return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") throw conflict("DRIVER_BUSY", "You already have an active ride.");
    throw err;
  }
  if (!won) throw conflict("RIDE_NO_LONGER_AVAILABLE", "This ride is no longer available.");

  const customer = await prisma.customer.findUniqueOrThrow({ where: { id: won.customerId } });
  emitToUser(customer.userId, "booking:update", await bookingViewForCustomer(won.id));
  // Tell every other driver the request is gone.
  const others = (await findEligibleDriverUserIds({ lat: won.pickupLat, lng: won.pickupLng }, won.vehicleType)).filter((id) => id !== driverUserId);
  emitToUsers(others, "ride:unavailable", { bookingId });
  await notify({ userId: customer.userId, template: "DRIVER_ACCEPTED", title: "Driver on the way", body: `Your ${VEHICLES[won.vehicleType].en} driver accepted booking ${won.code}.`, data: { bookingId }, sms: true });
  return won;
}

// ───────────────────────────── Status changes ─────────────────────────────

const STATUS_TIMESTAMP: Partial<Record<BookingStatus, keyof Booking>> = {
  DRIVER_ARRIVED: "arrivedAt",
  TRIP_STARTED: "startedAt",
  TRIP_COMPLETED: "completedAt",
  CANCELLED: "cancelledAt",
};

const CUSTOMER_MESSAGES: Partial<Record<BookingStatus, [string, string]>> = {
  DRIVER_ARRIVING: ["Driver approaching", "Your driver is nearly at the pickup point."],
  DRIVER_ARRIVED: ["Driver has arrived", "Your driver is waiting at the pickup point."],
  TRIP_STARTED: ["Trip started", "Have a safe journey."],
  TRIP_COMPLETED: ["Trip completed", "Thanks for riding with Sylhet Ride."],
  CANCELLED: ["Ride cancelled", "Your booking was cancelled."],
};

export async function changeStatus(params: {
  bookingId: string;
  to: BookingStatus;
  actor: Actor;
  actorUserId: string | null;
  reason?: string;
}) {
  const booking = await prisma.booking.findUnique({ where: { id: params.bookingId }, include: { customer: true, driver: true, payment: true } });
  if (!booking) throw notFound("Booking");

  // Ownership: customers act only on their bookings, drivers only on rides assigned to them.
  if (params.actor === "CUSTOMER" && booking.customer.userId !== params.actorUserId) throw notFound("Booking");
  if (params.actor === "DRIVER" && booking.driver?.userId !== params.actorUserId) throw notFound("Booking");

  const from = booking.status as BookingStatus;
  if (!canTransition(from, params.to, params.actor)) {
    throw conflict("INVALID_STATUS_CHANGE", `A ride that is ${from.replaceAll("_", " ").toLowerCase()} cannot be changed to ${params.to.replaceAll("_", " ").toLowerCase()}.`);
  }
  if (params.to === "CANCELLED" && !params.reason) throw badRequest("REASON_REQUIRED", "Please give a reason for cancelling.");

  const updated = await prisma.$transaction(async (tx) => {
    const stamp = STATUS_TIMESTAMP[params.to];
    const data: Prisma.BookingUncheckedUpdateManyInput = { status: params.to, version: { increment: 1 } };
    if (stamp) (data as Record<string, unknown>)[stamp] = new Date();
    if (params.to === "CANCELLED") {
      data.cancelledBy = params.actor;
      data.cancelReason = params.reason!.slice(0, 500);
    }
    if (params.to === "SEARCHING" && from === "DRIVER_ASSIGNED") data.driverId = null; // assigned driver declined
    if (params.to === "TRIP_COMPLETED") {
      // Final fare = the estimate the customer accepted. A different fare needs explicit customer
      // approval (fareChangeApprovedAt) through the fare-change flow — never a silent change.
      data.finalFarePoisha = booking.fareChangeApprovedAt && booking.finalFarePoisha != null ? booking.finalFarePoisha : booking.estimatedFarePoisha;
      data.shareToken = null;
    }
    if (params.to === "CANCELLED") data.shareToken = null;

    // Optimistic lock on version: a concurrent change makes this match zero rows.
    const res = await tx.booking.updateMany({ where: { id: booking.id, status: from, version: booking.version }, data });
    if (res.count !== 1) throw conflict("BOOKING_CHANGED", "This ride was just updated. Please refresh.");
    await tx.bookingStatusHistory.create({
      data: { bookingId: booking.id, fromStatus: from, toStatus: params.to, actor: params.actor, actorId: params.actorUserId, note: params.reason },
    });

    if (params.to === "TRIP_COMPLETED" && booking.payment) {
      const fare = (data.finalFarePoisha as number) ?? booking.estimatedFarePoisha;
      await tx.payment.update({
        where: { id: booking.payment.id },
        data: { amountPoisha: fare, status: booking.paymentMethod === "CASH" ? "AWAITING_CASH" : "PENDING" },
      });
    }
    if (params.to === "CANCELLED" && booking.payment && ["PENDING", "INITIATED"].includes(booking.payment.status)) {
      await tx.payment.update({ where: { id: booking.payment.id }, data: { status: "CANCELLED" } });
    }
    return tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
  });

  const view = await bookingViewForCustomer(updated.id);
  emitToBooking(updated.id, "booking:update", view);
  emitToUser(booking.customer.userId, "booking:update", view);
  if (booking.driver) emitToUser(booking.driver.userId, "booking:update", { id: updated.id, status: updated.status });
  if (updated.status === "TRIP_COMPLETED" || updated.status === "CANCELLED") closeBookingRoom(updated.id); // stop location sharing

  const msg = CUSTOMER_MESSAGES[params.to];
  if (msg && params.actor !== "CUSTOMER") {
    await notify({ userId: booking.customer.userId, template: `BOOKING_${params.to}`, title: msg[0], body: msg[1], data: { bookingId: booking.id }, sms: params.to === "DRIVER_ARRIVED" });
  }
  if (params.to === "CANCELLED" && booking.driver && params.actor !== "DRIVER") {
    await notify({ userId: booking.driver.userId, template: "RIDE_CANCELLED", title: "Ride cancelled", body: `Booking ${booking.code} was cancelled.`, data: { bookingId: booking.id } });
  }
  return updated;
}

/** Bookings nobody accepted in time are cancelled by the system. Run on an interval. */
export async function expireStaleSearches() {
  const stale = await prisma.booking.findMany({ where: { status: "SEARCHING", requestExpiresAt: { lt: new Date() } }, select: { id: true } });
  for (const b of stale) {
    await changeStatus({ bookingId: b.id, to: "CANCELLED", actor: "SYSTEM", actorUserId: null, reason: "No driver accepted in time" }).catch(() => undefined);
  }
  return stale.length;
}

// ───────────────────────────── Cash & ledger ─────────────────────────────

/** Driver confirms they actually received the cash. Only now is the commission recorded as owed. */
export async function confirmCashReceived(driverUserId: string, bookingId: string) {
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, include: { driver: true, payment: true } });
  if (!booking || booking.driver?.userId !== driverUserId) throw notFound("Booking");
  if (booking.status !== "TRIP_COMPLETED" || booking.paymentMethod !== "CASH" || !booking.payment) throw conflict("NOT_CASH_DUE", "No cash payment is due for this ride.");

  await prisma.$transaction(async (tx) => {
    const res = await tx.payment.updateMany({
      where: { id: booking.payment!.id, status: "AWAITING_CASH" },
      data: { status: "CASH_CONFIRMED", cashConfirmedAt: new Date(), cashConfirmedBy: driverUserId, paidAt: new Date() },
    });
    if (res.count !== 1) throw conflict("ALREADY_CONFIRMED", "Cash for this ride has already been confirmed.");
    await postTripLedger(tx, booking.id);
  });
  return { ok: true };
}

/**
 * Books a completed, paid trip into the commission ledger exactly once
 * (unique on bookingId+type) and updates the driver's running balance.
 */
export async function postTripLedger(tx: Tx, bookingId: string) {
  const b = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  if (!b.driverId || b.finalFarePoisha == null) throw new Error("Trip not complete");
  const split = splitCommission(b.finalFarePoisha, b.commissionBps ?? 0);
  const direction = settlementDirection(b.paymentMethod, split);
  const delta = direction.platformOwesDriverPoisha - direction.driverOwesPlatformPoisha;

  await tx.commissionLedger.create({
    data: {
      driverId: b.driverId,
      bookingId: b.id,
      type: "TRIP_COMMISSION",
      paymentMethod: b.paymentMethod,
      grossPoisha: split.grossPoisha,
      commissionPoisha: split.commissionPoisha,
      driverEarningPoisha: split.driverEarningPoisha,
      balanceDeltaPoisha: delta,
      // Cash: platform has not received anything yet → OUTSTANDING. bKash: platform already holds the fare.
      commissionStatus: b.paymentMethod === "CASH" ? "OUTSTANDING" : "SETTLED",
    },
  });
  await tx.driverBalance.upsert({
    where: { driverId: b.driverId },
    create: { driverId: b.driverId, balancePoisha: delta },
    update: { balancePoisha: { increment: delta } },
  });
}

// ───────────────────────────── Views (privacy-safe) ─────────────────────────────

/** What a customer may see: driver name, photo flag, vehicle number, rating. Never documents or NID. */
export async function bookingViewForCustomer(bookingId: string) {
  const b = await prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { driver: { include: { user: { select: { name: true } } } }, vehicle: { select: { registrationNumber: true, colour: true } }, payment: { select: { status: true, method: true, amountPoisha: true } } },
  });
  const sharing = ["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(b.status);
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    vehicleType: b.vehicleType,
    dropoffDistrict: b.dropoffDistrict,
    paymentMethod: b.paymentMethod,
    payment: b.payment,
    pickup: { lat: b.pickupLat, lng: b.pickupLng, address: b.pickupAddress },
    dropoff: { lat: b.dropoffLat, lng: b.dropoffLng, address: b.dropoffAddress },
    estimatedFarePoisha: b.estimatedFarePoisha,
    finalFarePoisha: b.finalFarePoisha,
    createdAt: b.createdAt,
    requestExpiresAt: b.requestExpiresAt,
    driver: b.driver
      ? {
          name: b.driver.user.name,
          ratingAvg: b.driver.ratingAvg,
          vehicle: b.vehicle,
          location: sharing && b.driver.lastLat != null ? { lat: b.driver.lastLat, lng: b.driver.lastLng, updatedAt: b.driver.lastLocationAt } : null,
        }
      : null,
  };
}

/** What a driver may see about a ride: first name and masked phone only. */
export async function bookingViewForDriver(bookingId: string, driverUserId: string) {
  const b = await prisma.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: { customer: { include: { user: { select: { name: true } } } }, driver: true },
  });
  if (b.driver?.userId !== driverUserId) throw notFound("Booking");
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    vehicleType: b.vehicleType,
    dropoffDistrict: b.dropoffDistrict,
    paymentMethod: b.paymentMethod,
    pickup: { lat: b.pickupLat, lng: b.pickupLng, address: b.pickupAddress },
    dropoff: { lat: b.dropoffLat, lng: b.dropoffLng, address: b.dropoffAddress },
    estimatedFarePoisha: b.estimatedFarePoisha,
    finalFarePoisha: b.finalFarePoisha,
    customer: { firstName: b.customer.user.name?.split(" ")[0] ?? "Customer" },
    navigationUrl: `https://www.google.com/maps/dir/?api=1&destination=${b.status === "TRIP_STARTED" ? `${b.dropoffLat},${b.dropoffLng}` : `${b.pickupLat},${b.pickupLng}`}`,
  };
}

export async function createShareLink(customerUserId: string, bookingId: string) {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, include: { customer: true } });
  if (!b || b.customer.userId !== customerUserId) throw notFound("Booking");
  if (!["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(b.status)) {
    throw conflict("NOT_SHAREABLE", "You can share a trip once a driver has accepted it.");
  }
  const token = b.shareToken ?? randomToken(24);
  if (!b.shareToken) await prisma.booking.update({ where: { id: b.id }, data: { shareToken: token } });
  return { token };
}
