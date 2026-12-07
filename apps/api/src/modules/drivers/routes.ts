import { Router } from "express";
import { z } from "zod";
import { shouldAcceptLocationUpdate } from "@sylhet-ride/core";
import { defaults } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { ah, forbidden, HttpError, notFound } from "../../lib/errors.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { emitToBooking } from "../../realtime/bus.js";
import { acceptBooking, bookingViewForDriver, changeStatus, confirmCashReceived, isDriverEligible } from "../bookings/service.js";

export const driversRouter = Router();
driversRouter.use(requireAuth, requireRole("DRIVER"));

async function myDriver(userId: string) {
  const d = await prisma.driver.findUnique({
    where: { userId },
    include: { documents: { where: { deletedAt: null } }, vehicles: { where: { isActive: true }, include: { documents: { where: { deletedAt: null } } } } },
  });
  if (!d) throw notFound("Driver profile");
  return d;
}

/** The driver's own profile. NID/licence numbers are shown masked, even to their owner. */
driversRouter.get(
  "/me",
  ah(async (req, res) => {
    const d = await myDriver(req.auth!.userId);
    res.json({
      id: d.id,
      status: d.status,
      isOnline: d.isOnline,
      nid: d.nidLast4 ? `•••• ${d.nidLast4}` : null,
      licence: d.licenceLast4 ? `•••• ${d.licenceLast4}` : null,
      ratingAvg: d.ratingAvg,
      ratingCount: d.ratingCount,
      canGoOnline: isDriverEligible(d, { ignoreOnline: true }),
      documents: [...d.documents, ...d.vehicles.flatMap((v) => v.documents)].map((doc) => ({ type: doc.type, reviewStatus: doc.reviewStatus, expiresAt: doc.expiresAt })),
      vehicle: d.vehicles[0] ? { registrationNumber: d.vehicles[0].registrationNumber } : null,
    });
  }),
);

driversRouter.post(
  "/me/availability",
  ah(async (req, res) => {
    const { online } = z.object({ online: z.boolean() }).parse(req.body);
    const d = await myDriver(req.auth!.userId);
    if (online && !isDriverEligible(d, { ignoreOnline: true })) {
      throw forbidden("You can go online once your account is approved and all documents are valid.");
    }
    await prisma.driver.update({
      where: { id: d.id },
      // Going offline clears the stored position: offline drivers are not tracked.
      data: online ? { isOnline: true } : { isOnline: false, lastLat: null, lastLng: null, lastLocationAt: null },
    });
    res.json({ isOnline: online });
  }),
);

const lastAccepted = new Map<string, { at: number; point: { lat: number; lng: number } }>();

driversRouter.post(
  "/me/location",
  ah(async (req, res) => {
    const body = z
      .object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        accuracyM: z.number().min(0).max(5000).optional(),
        headingDeg: z.number().min(0).max(360).optional(),
        recordedAt: z.coerce.date().optional(),
      })
      .parse(req.body);
    const d = await prisma.driver.findUnique({ where: { userId: req.auth!.userId }, select: { id: true, isOnline: true } });
    if (!d) throw notFound("Driver profile");
    if (!d.isOnline) throw new HttpError(409, "OFFLINE", "Go online to share your location.");

    const next = { at: Date.now(), point: { lat: body.lat, lng: body.lng } };
    if (!shouldAcceptLocationUpdate(lastAccepted.get(d.id) ?? null, next, { minIntervalMs: defaults.locationMinIntervalMs, minDistanceMeters: defaults.locationMinDistanceMeters })) {
      res.json({ accepted: false }); // throttled — not an error, the app just keeps going
      return;
    }
    lastAccepted.set(d.id, next);
    const recordedAt = body.recordedAt ?? new Date();
    await prisma.driver.update({ where: { id: d.id }, data: { lastLat: body.lat, lastLng: body.lng, lastLocationAt: recordedAt } });

    const active = await prisma.booking.findFirst({
      where: { driverId: d.id, status: { in: ["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"] } },
      select: { id: true },
    });
    if (active) {
      await prisma.rideLocation.create({ data: { bookingId: active.id, driverId: d.id, lat: body.lat, lng: body.lng, accuracyM: body.accuracyM, headingDeg: body.headingDeg, recordedAt } });
      emitToBooking(active.id, "driver:location", { lat: body.lat, lng: body.lng, headingDeg: body.headingDeg, updatedAt: recordedAt });
    }
    res.json({ accepted: true });
  }),
);

driversRouter.post(
  "/rides/:id/accept",
  ah(async (req, res) => {
    await acceptBooking(req.auth!.userId, req.params.id!);
    res.json(await bookingViewForDriver(req.params.id!, req.auth!.userId));
  }),
);

const driverStatusSchema = z.object({
  status: z.enum(["DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED", "TRIP_COMPLETED", "CANCELLED"]),
  reason: z.string().trim().max(500).optional(),
});

driversRouter.post(
  "/rides/:id/status",
  ah(async (req, res) => {
    const body = driverStatusSchema.parse(req.body);
    await changeStatus({ bookingId: req.params.id!, to: body.status, actor: "DRIVER", actorUserId: req.auth!.userId, reason: body.reason });
    res.json(await bookingViewForDriver(req.params.id!, req.auth!.userId));
  }),
);

driversRouter.post(
  "/rides/:id/cash-received",
  ah(async (req, res) => {
    res.json(await confirmCashReceived(req.auth!.userId, req.params.id!));
  }),
);

driversRouter.get(
  "/me/rides",
  ah(async (req, res) => {
    const rows = await prisma.booking.findMany({
      where: { driver: { userId: req.auth!.userId } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, code: true, status: true, pickupAddress: true, dropoffAddress: true, finalFarePoisha: true, estimatedFarePoisha: true, paymentMethod: true, createdAt: true },
    });
    res.json({ items: rows });
  }),
);

/** Earnings, commission deductions and the running balance (+ platform owes driver, − driver owes platform). */
driversRouter.get(
  "/me/earnings",
  ah(async (req, res) => {
    const d = await prisma.driver.findUnique({ where: { userId: req.auth!.userId }, select: { id: true } });
    if (!d) throw notFound("Driver profile");
    const [balance, entries, totals] = await Promise.all([
      prisma.driverBalance.findUnique({ where: { driverId: d.id } }),
      prisma.commissionLedger.findMany({ where: { driverId: d.id }, orderBy: { createdAt: "desc" }, take: 50 }),
      prisma.commissionLedger.aggregate({ where: { driverId: d.id, type: "TRIP_COMMISSION" }, _sum: { grossPoisha: true, commissionPoisha: true, driverEarningPoisha: true }, _count: true }),
    ]);
    res.json({
      balancePoisha: balance?.balancePoisha ?? 0,
      trips: totals._count,
      grossPoisha: totals._sum.grossPoisha ?? 0,
      commissionPoisha: totals._sum.commissionPoisha ?? 0,
      earningsPoisha: totals._sum.driverEarningPoisha ?? 0,
      entries,
    });
  }),
);
