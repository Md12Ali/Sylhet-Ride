import { Router } from "express";
import type { DriverStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { maskBdMobile, validateFareConfig } from "@sylhet-ride/core";
import { prisma } from "../../lib/prisma.js";
import { audit } from "../../lib/audit.js";
import { ah, badRequest, conflict, notFound } from "../../lib/errors.js";
import { invalidateSetting } from "../../lib/settings.js";
import { requireAuth, requirePermission, requireRole } from "../../middleware/auth.js";
import { notify } from "../notifications/service.js";
import { changeStatus } from "../bookings/service.js";
import { toCoreConfig } from "../fares/service.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("ADMIN"));

// ───────────────────────────── Dashboard ─────────────────────────────

adminRouter.get(
  "/dashboard",
  requirePermission("dashboard:read"),
  ah(async (_req, res) => {
    const [customers, drivers, byDriverStatus, online, bookings, byBookingStatus, completedSums, byMethod, outstanding, recent] = await Promise.all([
      prisma.customer.count(),
      prisma.driver.count(),
      prisma.driver.groupBy({ by: ["status"], _count: true }),
      prisma.driver.count({ where: { isOnline: true, status: "APPROVED" } }),
      prisma.booking.count(),
      prisma.booking.groupBy({ by: ["status"], _count: true }),
      prisma.commissionLedger.aggregate({ where: { type: "TRIP_COMMISSION" }, _sum: { grossPoisha: true, commissionPoisha: true } }),
      prisma.booking.groupBy({ by: ["paymentMethod"], where: { status: "TRIP_COMPLETED" }, _count: true }),
      prisma.commissionLedger.aggregate({ where: { commissionStatus: "OUTSTANDING" }, _sum: { commissionPoisha: true } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { action: true, entityType: true, createdAt: true } }),
    ]);
    const count = <T extends { _count: number }>(rows: T[], pick: (r: T) => string, key: string) => rows.find((r) => pick(r) === key)?._count ?? 0;
    res.json({
      customers,
      drivers: {
        total: drivers,
        approved: count(byDriverStatus, (r) => r.status, "APPROVED"),
        pending: ["SUBMITTED", "UNDER_REVIEW", "MORE_INFO_REQUIRED"].reduce((s, k) => s + count(byDriverStatus, (r) => r.status, k), 0),
        online,
      },
      bookings: {
        total: bookings,
        completed: count(byBookingStatus, (r) => r.status, "TRIP_COMPLETED"),
        cancelled: count(byBookingStatus, (r) => r.status, "CANCELLED"),
        cashRides: count(byMethod, (r) => r.paymentMethod, "CASH"),
        bkashRides: count(byMethod, (r) => r.paymentMethod, "BKASH"),
      },
      money: {
        rideValuePoisha: completedSums._sum.grossPoisha ?? 0,
        commissionPoisha: completedSums._sum.commissionPoisha ?? 0,
        commissionOutstandingPoisha: outstanding._sum.commissionPoisha ?? 0,
      },
      recentActivity: recent,
    });
  }),
);

// ───────────────────────────── Fare configuration ─────────────────────────────

const poisha = z.number().int().min(0).max(10_000_000);
const fareSchema = z.object({
  name: z.string().trim().min(3).max(100),
  operatingAreaId: z.string().uuid().nullable().default(null),
  vehicleType: z.enum(["CNG", "MOTORCYCLE", "NOAH", "HIACE"]),
  baseFarePoisha: poisha,
  perKmPoisha: poisha,
  minimumFarePoisha: poisha,
  includedKm: z.number().min(0).max(100).default(0),
  waitingChargeEnabled: z.boolean().default(false),
  waitingPerMinutePoisha: poisha.default(0),
  freeWaitingMinutes: z.number().int().min(0).max(120).default(0),
  roundingStepPoisha: z.number().int().min(1).max(1000).default(100),
  additionalCharges: z.array(z.object({ code: z.string().regex(/^[A-Z_]{2,30}$/), label: z.string().max(60), amountPoisha: poisha })).max(10).default([]),
  commissionBps: z.number().int().min(0).max(5000),
  isDemo: z.boolean().default(true),
  legalReference: z.string().trim().max(300).optional(),
});

adminRouter.get(
  "/fare-configs",
  requirePermission("fares:read"),
  ah(async (_req, res) => {
    res.json({ items: await prisma.fareConfiguration.findMany({ orderBy: { createdAt: "desc" }, include: { operatingArea: { select: { name: true } } } }) });
  }),
);

/** Fare configs are immutable once created: a change is a new version, so history is preserved. */
adminRouter.post(
  "/fare-configs",
  requirePermission("fares:write"),
  ah(async (req, res) => {
    const body = fareSchema.parse(req.body);
    if (!body.isDemo && !body.legalReference) throw badRequest("LEGAL_REFERENCE_REQUIRED", "Live (non-demo) fares need a reference to the authority or approval they are based on.");
    const created = await prisma.$transaction(async (tx) => {
      const latest = await tx.fareConfiguration.findFirst({ where: { operatingAreaId: body.operatingAreaId, vehicleType: body.vehicleType }, orderBy: { version: "desc" }, select: { version: true } });
      const row = await tx.fareConfiguration.create({
        data: { ...body, additionalCharges: body.additionalCharges as Prisma.InputJsonValue, version: (latest?.version ?? 0) + 1, createdById: req.auth!.userId, isActive: false },
      });
      validateFareConfig(toCoreConfig(row));
      await audit(tx, { req, action: "fare_config.create", entityType: "fare_configuration", entityId: row.id, after: row });
      return row;
    });
    res.status(201).json(created);
  }),
);

adminRouter.post(
  "/fare-configs/:id/activate",
  requirePermission("fares:write"),
  ah(async (req, res) => {
    const row = await prisma.fareConfiguration.findUnique({ where: { id: req.params.id } });
    if (!row) throw notFound("Fare configuration");
    await prisma.$transaction(async (tx) => {
      const scope = { operatingAreaId: row.operatingAreaId, vehicleType: row.vehicleType, isActive: true };
      const previous = await tx.fareConfiguration.findFirst({ where: scope });
      await tx.fareConfiguration.updateMany({ where: scope, data: { isActive: false } });
      await tx.fareConfiguration.update({ where: { id: row.id }, data: { isActive: true, activatedAt: new Date() } });
      await audit(tx, { req, action: "fare_config.activate", entityType: "fare_configuration", entityId: row.id, before: previous ? { activeId: previous.id } : null, after: { activeId: row.id } });
    });
    res.json({ ok: true });
  }),
);

// ───────────────────────────── Drivers ─────────────────────────────

adminRouter.get(
  "/drivers",
  requirePermission("drivers:read"),
  ah(async (req, res) => {
    const q = z.object({ status: z.string().optional(), search: z.string().trim().max(50).optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    const where: Prisma.DriverWhereInput = {
      ...(q.status ? { status: q.status as DriverStatus } : {}),
      ...(q.search
        ? { OR: [{ user: { name: { contains: q.search, mode: "insensitive" } } }, { user: { phone: { contains: q.search.replace(/^0/, "") } } }, { vehicles: { some: { registrationNumber: { contains: q.search.toUpperCase() } } } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      prisma.driver.findMany({ where, include: { user: { select: { name: true, phone: true } }, vehicles: { select: { registrationNumber: true, type: true } } }, orderBy: { updatedAt: "desc" }, skip: (q.page - 1) * 25, take: 25 }),
      prisma.driver.count({ where }),
    ]);
    // Masked by default: full phone/NID only through audited detail views.
    res.json({
      total,
      items: items.map((d) => ({ id: d.id, name: d.user.name, phone: maskBdMobile(d.user.phone), status: d.status, isOnline: d.isOnline, nid: d.nidLast4 ? `•••• ${d.nidLast4}` : null, vehicles: d.vehicles, ratingAvg: d.ratingAvg, updatedAt: d.updatedAt })),
    });
  }),
);

const DRIVER_TRANSITIONS: Record<DriverStatus, DriverStatus[]> = {
  DRAFT: [],
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["APPROVED", "REJECTED", "MORE_INFO_REQUIRED"],
  MORE_INFO_REQUIRED: ["UNDER_REVIEW", "REJECTED"],
  APPROVED: ["SUSPENDED"],
  REJECTED: ["UNDER_REVIEW"],
  SUSPENDED: ["APPROVED", "REJECTED"],
};

adminRouter.post(
  "/drivers/:id/status",
  requirePermission("drivers:review"),
  ah(async (req, res) => {
    const body = z.object({ status: z.enum(["UNDER_REVIEW", "APPROVED", "REJECTED", "MORE_INFO_REQUIRED", "SUSPENDED"]), note: z.string().trim().min(3).max(1000) }).parse(req.body);
    const driver = await prisma.driver.findUnique({ where: { id: req.params.id }, include: { documents: true, vehicles: { include: { documents: true } } } });
    if (!driver) throw notFound("Driver");
    if (!DRIVER_TRANSITIONS[driver.status].includes(body.status)) throw conflict("INVALID_STATUS_CHANGE", `Cannot move a driver from ${driver.status} to ${body.status}.`);
    if (body.status === "APPROVED") {
      const unverified = [...driver.documents, ...driver.vehicles.flatMap((v) => v.documents)].filter((d) => !d.deletedAt && d.reviewStatus !== "VERIFIED");
      if (unverified.length) throw conflict("DOCUMENTS_NOT_VERIFIED", "Review and verify every document before approving.");
      if (!driver.consentGivenAt) throw conflict("NO_CONSENT", "The driver has not given consent for document processing.");
    }
    await prisma.$transaction(async (tx) => {
      await tx.driver.update({ where: { id: driver.id }, data: { status: body.status, ...(body.status === "SUSPENDED" ? { isOnline: false } : {}) } });
      await tx.driverVerificationRecord.create({ data: { driverId: driver.id, fromStatus: driver.status, toStatus: body.status, reviewerId: req.auth!.userId, note: body.note } });
      await audit(tx, { req, action: `driver.${body.status.toLowerCase()}`, entityType: "driver", entityId: driver.id, before: { status: driver.status }, after: { status: body.status } });
    });
    await notify({ userId: driver.userId, template: "DRIVER_STATUS", title: "Account update", body: `Your driver account status is now: ${body.status.replaceAll("_", " ").toLowerCase()}.`, sms: true });
    res.json({ ok: true });
  }),
);

adminRouter.post(
  "/documents/:kind/:id/review",
  requirePermission("drivers:review"),
  ah(async (req, res) => {
    const kind = z.enum(["driver", "vehicle"]).parse(req.params.kind);
    const body = z.object({ decision: z.enum(["VERIFIED", "REJECTED"]), note: z.string().trim().max(500).optional(), expiresAt: z.coerce.date().optional() }).parse(req.body);
    await prisma.$transaction(async (tx) => {
      const data = { reviewStatus: body.decision, reviewNote: body.note, reviewedAt: new Date(), ...(body.expiresAt ? { expiresAt: body.expiresAt } : {}) };
      if (kind === "driver") await tx.driverDocument.update({ where: { id: req.params.id }, data });
      else await tx.vehicleDocument.update({ where: { id: req.params.id }, data });
      await audit(tx, { req, action: `document.${body.decision.toLowerCase()}`, entityType: `${kind}_document`, entityId: req.params.id, after: { decision: body.decision, expiresAt: body.expiresAt } });
    });
    res.json({ ok: true });
  }),
);

// ───────────────────────────── Bookings ─────────────────────────────

adminRouter.get(
  "/bookings",
  requirePermission("bookings:read"),
  ah(async (req, res) => {
    const q = z.object({ status: z.string().optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional(), page: z.coerce.number().int().min(1).default(1) }).parse(req.query);
    const where: Prisma.BookingWhereInput = {
      ...(q.status ? { status: q.status as Prisma.EnumBookingStatusFilter["equals"] } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * 25,
        take: 25,
        include: { driver: { include: { user: { select: { name: true } } } }, customer: { include: { user: { select: { name: true, phone: true } } } }, payment: { select: { status: true } } },
      }),
      prisma.booking.count({ where }),
    ]);
    res.json({
      total,
      items: items.map((b) => ({ id: b.id, code: b.code, status: b.status, vehicleType: b.vehicleType, scheduledFor: b.scheduledFor, tripPurpose: b.tripPurpose, dropoffDistrict: b.dropoffDistrict, customer: b.customer.user.name, customerPhone: maskBdMobile(b.customer.user.phone), customerNid: b.customer.nidLast4 ? `•••••• ${b.customer.nidLast4}` : null, driver: b.driver?.user.name ?? null, pickup: b.pickupAddress, dropoff: b.dropoffAddress, fare: b.finalFarePoisha ?? b.estimatedFarePoisha, paymentMethod: b.paymentMethod, paymentStatus: b.payment?.status, cancelReason: b.cancelReason, createdAt: b.createdAt })),
    });
  }),
);

adminRouter.post(
  "/bookings/:id/cancel",
  requirePermission("bookings:write"),
  ah(async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
    const updated = await changeStatus({ bookingId: req.params.id!, to: "CANCELLED", actor: "ADMIN", actorUserId: req.auth!.userId, reason });
    await audit(prisma, { req, action: "booking.cancel", entityType: "booking", entityId: updated.id, after: { reason } });
    res.json({ ok: true });
  }),
);

// ───────────────────────────── Commission & balances ─────────────────────────────

adminRouter.get(
  "/driver-balances",
  requirePermission("finance:read"),
  ah(async (_req, res) => {
    const rows = await prisma.driverBalance.findMany({ where: { balancePoisha: { not: 0 } }, include: { driver: { include: { user: { select: { name: true, phone: true } } } } }, orderBy: { balancePoisha: "asc" } });
    res.json({ items: rows.map((r) => ({ driverId: r.driverId, name: r.driver.user.name, phone: maskBdMobile(r.driver.user.phone), balancePoisha: r.balancePoisha, owesPlatform: r.balancePoisha < 0 })) });
  }),
);

/** Records cash commission a driver has actually handed over to the platform. */
adminRouter.post(
  "/drivers/:id/commission-settlement",
  requirePermission("finance:write"),
  ah(async (req, res) => {
    const body = z.object({ amountPoisha: z.number().int().positive(), reference: z.string().trim().min(3).max(100), idempotencyKey: z.string().min(8).max(100) }).parse(req.body);
    const driverId = req.params.id!;
    await prisma.$transaction(async (tx) => {
      const dup = await tx.auditLog.findFirst({ where: { action: "commission.settlement", entityId: `${driverId}:${body.idempotencyKey}` } });
      if (dup) return;
      const bal = await tx.driverBalance.findUnique({ where: { driverId } });
      if (!bal || bal.balancePoisha >= 0) throw conflict("NOTHING_OWED", "This driver does not owe any commission.");
      if (body.amountPoisha > -bal.balancePoisha) throw badRequest("TOO_MUCH", "Amount is more than the driver owes.");
      await tx.commissionLedger.create({ data: { driverId, type: "COMMISSION_SETTLEMENT", balanceDeltaPoisha: body.amountPoisha, commissionPoisha: body.amountPoisha, commissionStatus: "SETTLED", note: body.reference, createdById: req.auth!.userId } });
      await tx.driverBalance.update({ where: { driverId }, data: { balancePoisha: { increment: body.amountPoisha } } });
      // Oldest outstanding trip commissions are marked settled when fully covered.
      let remaining = body.amountPoisha;
      const open = await tx.commissionLedger.findMany({ where: { driverId, commissionStatus: "OUTSTANDING" }, orderBy: { createdAt: "asc" } });
      for (const e of open) {
        if (remaining < e.commissionPoisha) break;
        remaining -= e.commissionPoisha;
        await tx.commissionLedger.update({ where: { id: e.id }, data: { commissionStatus: "SETTLED" } });
      }
      await audit(tx, { req, action: "commission.settlement", entityType: "driver_balance", entityId: `${driverId}:${body.idempotencyKey}`, after: { amountPoisha: body.amountPoisha, reference: body.reference } });
    });
    res.json({ ok: true });
  }),
);

adminRouter.get(
  "/reports/commission.csv",
  requirePermission("finance:read"),
  ah(async (req, res) => {
    const q = z.object({ from: z.coerce.date(), to: z.coerce.date() }).parse(req.query);
    const rows = await prisma.commissionLedger.findMany({ where: { createdAt: { gte: q.from, lte: q.to } }, orderBy: { createdAt: "asc" }, include: { booking: { select: { code: true } } } });
    const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
    const lines = [
      ["date", "booking", "type", "method", "gross_bdt", "commission_bdt", "driver_earning_bdt", "status"].join(","),
      ...rows.map((r) => [r.createdAt.toISOString(), r.booking?.code, r.type, r.paymentMethod, r.grossPoisha / 100, r.commissionPoisha / 100, r.driverEarningPoisha / 100, r.commissionStatus].map(esc).join(",")),
    ];
    await audit(prisma, { req, action: "report.export", entityType: "commission_ledger", after: { from: q.from, to: q.to, rows: rows.length } });
    res.type("text/csv").attachment(`commission-${q.from.toISOString().slice(0, 10)}.csv`).send(lines.join("\n"));
  }),
);

// ───────────────────────────── Settings ─────────────────────────────

const EDITABLE_SETTINGS = ["demo_mode", "maintenance_mode", "acceptance_countdown_sec", "booking_search_timeout_sec", "match_radius_m", "support_info", "cancellation_policy"] as const;

adminRouter.put(
  "/settings/:key",
  requirePermission("settings:write"),
  ah(async (req, res) => {
    const key = z.enum(EDITABLE_SETTINGS).parse(req.params.key);
    const { value } = z.object({ value: z.unknown() }).parse(req.body);
    await prisma.$transaction(async (tx) => {
      const before = await tx.systemSetting.findUnique({ where: { key } });
      await tx.systemSetting.upsert({ where: { key }, create: { key, value: value as Prisma.InputJsonValue, updatedById: req.auth!.userId }, update: { value: value as Prisma.InputJsonValue, updatedById: req.auth!.userId } });
      await audit(tx, { req, action: "setting.update", entityType: "system_setting", entityId: key, before: before?.value, after: value });
    });
    invalidateSetting(key);
    res.json({ ok: true });
  }),
);
