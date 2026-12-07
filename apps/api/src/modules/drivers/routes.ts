import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { haversineMeters, normaliseNid, shouldAcceptLocationUpdate } from "@sylhet-ride/core";
import { defaults, PERSONAL_DOCUMENT_TYPES, requiredDocumentsFor } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { audit } from "../../lib/audit.js";
import { encryptField, last4, sha256 } from "../../lib/crypto.js";
import { getSetting } from "../../lib/settings.js";
import { ah, badRequest, conflict, forbidden, HttpError, notFound } from "../../lib/errors.js";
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
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId }, select: { name: true, phone: true } });
    const lastReview = await prisma.driverVerificationRecord.findFirst({ where: { driverId: d.id }, orderBy: { createdAt: "desc" }, select: { toStatus: true, note: true, createdAt: true } });
    const vehicle = d.vehicles[0] ?? null;
    res.json({
      id: d.id,
      name: user.name,
      phone: user.phone,
      status: d.status,
      isOnline: d.isOnline,
      dateOfBirth: d.dateOfBirth,
      operatingArea: d.operatingArea,
      licenceExpiresAt: d.licenceExpiresAt,
      consentGivenAt: d.consentGivenAt,
      nid: d.nidLast4 ? `•••• ${d.nidLast4}` : null,
      licence: d.licenceLast4 ? `•••• ${d.licenceLast4}` : null,
      ratingAvg: d.ratingAvg,
      ratingCount: d.ratingCount,
      canGoOnline: isDriverEligible(d, { ignoreOnline: true }),
      requiredDocuments: requiredDocumentsFor(vehicle?.type),
      documents: [...d.documents, ...d.vehicles.flatMap((v) => v.documents)].map((doc) => ({ id: doc.id, type: doc.type, reviewStatus: doc.reviewStatus, reviewNote: doc.reviewNote, expiresAt: doc.expiresAt, uploadedAt: doc.uploadedAt })),
      vehicle: vehicle ? { id: vehicle.id, type: vehicle.type, registrationNumber: vehicle.registrationNumber, model: vehicle.modelName, year: vehicle.year, colour: vehicle.colour, seats: vehicle.seats } : null,
      lastReview,
    });
  }),
);

const EDITABLE_STATUSES = ["DRAFT", "MORE_INFO_REQUIRED", "REJECTED"];

/** Registration step 1: personal details and vehicle. Locked while under review or once approved. */
driversRouter.put(
  "/me/profile",
  ah(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().min(2).max(80),
        dateOfBirth: z.coerce.date().refine((d) => d < new Date(Date.now() - 18 * 365.25 * 86_400_000), "Drivers must be at least 18"),
        operatingArea: z.string().trim().min(2).max(80),
        nidNumber: z.string().max(40).optional(),
        licenceNumber: z.string().trim().min(5).max(30).optional(),
        licenceExpiresAt: z.coerce.date().refine((d) => d > new Date(), "Your driving licence has expired"),
        vehicle: z.object({
          type: z.enum(["CNG", "MOTORCYCLE", "NOAH", "HIACE"]),
          registrationNumber: z.string().trim().min(4).max(40),
          model: z.string().trim().max(60).optional(),
          year: z.number().int().min(1990).max(new Date().getFullYear()).optional(),
          colour: z.string().trim().max(30).optional(),
          seats: z.number().int().min(1).max(15).optional(),
        }),
      })
      .parse(req.body);
    const d = await myDriver(req.auth!.userId);
    if (!EDITABLE_STATUSES.includes(d.status)) throw forbidden("Your details are locked while they are being reviewed or after approval. Contact support to change them.");
    let nid: string | null = null;
    if (body.nidNumber) {
      nid = normaliseNid(body.nidNumber);
      if (!nid) throw badRequest("INVALID_NID", "Enter a valid NID number (10, 13 or 17 digits).");
    } else if (!d.nidNumberEnc) throw badRequest("NID_REQUIRED", "Enter your NID number.");
    if (!body.licenceNumber && !d.licenceNumberEnc) throw badRequest("LICENCE_REQUIRED", "Enter your driving licence number.");
    const reg = body.vehicle.registrationNumber.toUpperCase().replace(/\s+/g, " ");

    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: req.auth!.userId }, data: { name: body.name } });
      await tx.driver.update({
        where: { id: d.id },
        data: {
          dateOfBirth: body.dateOfBirth,
          operatingArea: body.operatingArea,
          licenceExpiresAt: body.licenceExpiresAt,
          ...(nid ? { nidNumberEnc: encryptField(nid), nidLast4: last4(nid) } : {}),
          ...(body.licenceNumber ? { licenceNumberEnc: encryptField(body.licenceNumber), licenceLast4: last4(body.licenceNumber) || body.licenceNumber.slice(-4) } : {}),
        },
      });
      const v = { type: body.vehicle.type, registrationNumber: reg, modelName: body.vehicle.model, year: body.vehicle.year, colour: body.vehicle.colour, seats: body.vehicle.seats };
      const current = d.vehicles[0];
      if (current) await tx.vehicle.update({ where: { id: current.id }, data: v });
      else await tx.vehicle.create({ data: { ...v, driverId: d.id } });
      await audit(tx, { req, action: "driver.profile_update", entityType: "driver", entityId: d.id, after: { vehicle: reg, type: body.vehicle.type, nidChanged: Boolean(nid), licenceChanged: Boolean(body.licenceNumber) } });
    });
    res.json({ ok: true });
  }),
);

const MIME_MAGIC: Record<string, (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  "application/pdf": (b) => b.subarray(0, 5).toString("latin1") === "%PDF-",
};
const MAX_DOC_BYTES = 4 * 1024 * 1024;

/** Registration step 2: upload a document. Stored privately; only admins can view it (audited). */
driversRouter.post(
  "/me/documents",
  ah(async (req, res) => {
    const body = z
      .object({
        type: z.enum(["NID_FRONT", "NID_BACK", "DRIVING_LICENCE", "PROFILE_PHOTO", "VEHICLE_REGISTRATION", "FITNESS_CERTIFICATE", "TAX_TOKEN", "ROUTE_PERMIT", "INSURANCE", "RIDE_SHARING_ENLISTMENT", "OTHER"]),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
        dataBase64: z.string().min(100).max(Math.ceil((MAX_DOC_BYTES * 4) / 3) + 8),
        expiresAt: z.coerce.date().optional(),
      })
      .parse(req.body);
    const d = await myDriver(req.auth!.userId);
    if (!EDITABLE_STATUSES.includes(d.status) && d.status !== "APPROVED") throw forbidden("Documents can't be changed while your account is under review.");
    const data = Buffer.from(body.dataBase64, "base64");
    if (data.length > MAX_DOC_BYTES) throw badRequest("FILE_TOO_LARGE", "File is too large (max 4 MB).");
    if (!MIME_MAGIC[body.mimeType]!(data)) throw badRequest("BAD_FILE", "This file isn't a valid JPG, PNG, WebP or PDF.");
    if (body.mimeType === "application/pdf" && body.type === "PROFILE_PHOTO") throw badRequest("BAD_FILE", "Your profile photo must be an image.");
    if (body.expiresAt && body.expiresAt <= new Date()) throw badRequest("EXPIRED", "This document has already expired.");

    const personal = (PERSONAL_DOCUMENT_TYPES as readonly string[]).includes(body.type);
    const vehicle = d.vehicles[0];
    if (!personal && !vehicle) throw badRequest("VEHICLE_REQUIRED", "Add your vehicle details first.");
    const storageKey = `doc/${randomUUID()}`;
    const meta = { type: body.type, storageKey, mimeType: body.mimeType, sizeBytes: data.length, sha256: sha256(data), expiresAt: body.expiresAt ?? null };

    const created = await prisma.$transaction(async (tx) => {
      await tx.documentBlob.create({ data: { storageKey, data, mimeType: body.mimeType, sizeBytes: data.length } });
      // A new upload replaces the previous file of that type (kept, soft-deleted, for the audit trail).
      if (personal) {
        await tx.driverDocument.updateMany({ where: { driverId: d.id, type: body.type, deletedAt: null }, data: { deletedAt: new Date() } });
        return tx.driverDocument.create({ data: { ...meta, driverId: d.id } });
      }
      await tx.vehicleDocument.updateMany({ where: { vehicleId: vehicle!.id, type: body.type, deletedAt: null }, data: { deletedAt: new Date() } });
      return tx.vehicleDocument.create({ data: { ...meta, vehicleId: vehicle!.id } });
    });
    // An approved driver re-uploading (e.g. a renewed tax token) is off the road for that vehicle
    // until staff verify the new file — it appears in the admin's pending-documents queue.
    res.status(201).json({ id: created.id, type: created.type, reviewStatus: created.reviewStatus });
  }),
);

/** Registration step 3: informed consent + submit for review. */
driversRouter.post(
  "/me/submit",
  ah(async (req, res) => {
    z.object({ consent: z.literal(true, { errorMap: () => ({ message: "Please agree to the document consent" }) }) }).parse(req.body);
    const d = await myDriver(req.auth!.userId);
    if (!EDITABLE_STATUSES.includes(d.status)) throw conflict("ALREADY_SUBMITTED", "Your application has already been submitted.");
    const vehicle = d.vehicles[0];
    if (!vehicle || !d.nidNumberEnc || !d.licenceNumberEnc || !d.dateOfBirth) throw badRequest("PROFILE_INCOMPLETE", "Complete your personal and vehicle details first.");
    const have = new Set([...d.documents, ...vehicle.documents].filter((x) => x.reviewStatus !== "REJECTED").map((x) => x.type as string));
    const missing = requiredDocumentsFor(vehicle.type).filter((t) => !have.has(t));
    if (missing.length) throw badRequest("DOCUMENTS_MISSING", `Please upload: ${missing.map((m) => m.replaceAll("_", " ").toLowerCase()).join(", ")}.`, { missing });
    await prisma.$transaction(async (tx) => {
      await tx.driver.update({ where: { id: d.id }, data: { status: "SUBMITTED", consentGivenAt: new Date(), consentVersion: "2026-12" } });
      await tx.driverVerificationRecord.create({ data: { driverId: d.id, fromStatus: d.status, toStatus: "SUBMITTED", note: "Submitted by driver" } });
      await audit(tx, { req, action: "driver.submit", entityType: "driver", entityId: d.id });
    });
    res.json({ status: "SUBMITTED" });
  }),
);

/** Open ride requests near the driver, for their vehicle type. The website polls this; apps also get socket offers. */
driversRouter.get(
  "/offers",
  ah(async (req, res) => {
    const d = await myDriver(req.auth!.userId);
    const vehicle = d.vehicles[0];
    if (!d.isOnline || !vehicle || d.lastLat == null || d.lastLng == null) {
      res.json({ items: [], reason: !d.isOnline ? "OFFLINE" : "NO_LOCATION" });
      return;
    }
    if (!isDriverEligible(d, { ignoreOnline: false, vehicleType: vehicle.type })) {
      res.json({ items: [], reason: "NOT_ELIGIBLE" });
      return;
    }
    const radius = await getSetting("match_radius_m", defaults.matchRadiusMeters);
    const here = { lat: d.lastLat, lng: d.lastLng };
    const rows = await prisma.booking.findMany({
      where: { status: "SEARCHING", driverId: null, vehicleType: vehicle.type, requestExpiresAt: { gt: new Date() } },
      orderBy: { createdAt: "asc" },
      take: 30,
      select: { id: true, code: true, vehicleType: true, dropoffDistrict: true, scheduledFor: true, tripPurpose: true, customerNote: true, pickupLat: true, pickupLng: true, pickupAddress: true, dropoffLat: true, dropoffLng: true, dropoffAddress: true, estimatedFarePoisha: true, paymentMethod: true, requestExpiresAt: true },
    });
    const items = rows
      .map((b) => ({ ...b, pickupDistanceMeters: Math.round(haversineMeters(here, { lat: b.pickupLat, lng: b.pickupLng })), tripDistanceMeters: Math.round(haversineMeters({ lat: b.pickupLat, lng: b.pickupLng }, { lat: b.dropoffLat, lng: b.dropoffLng })) }))
      .filter((b) => b.pickupDistanceMeters <= radius)
      .sort((a, b) => a.pickupDistanceMeters - b.pickupDistanceMeters);
    res.json({ items });
  }),
);

/** The driver's current ride, if any. */
driversRouter.get(
  "/active",
  ah(async (req, res) => {
    const b = await prisma.booking.findFirst({
      where: { driver: { userId: req.auth!.userId }, OR: [{ status: { in: ["DRIVER_ASSIGNED", "DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"] } }, { status: "TRIP_COMPLETED", paymentMethod: "CASH", payment: { status: "AWAITING_CASH" } }] },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });
    res.json({ ride: b ? await bookingViewForDriver(b.id, req.auth!.userId) : null });
  }),
);

/** Driver rates the passenger (two-way ratings, as required by the ride-sharing guidelines). */
driversRouter.post(
  "/rides/:id/review",
  ah(async (req, res) => {
    const body = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).parse(req.body);
    const b = await prisma.booking.findFirst({ where: { id: req.params.id, driver: { userId: req.auth!.userId }, status: "TRIP_COMPLETED" } });
    if (!b || !b.driverId) throw notFound("Completed ride");
    await prisma.$transaction(async (tx) => {
      await tx.review.create({ data: { bookingId: b.id, authorRole: "DRIVER", customerId: b.customerId, driverId: b.driverId, rating: body.rating, comment: body.comment } });
      const agg = await tx.review.aggregate({ where: { customerId: b.customerId, authorRole: "DRIVER", isHidden: false }, _avg: { rating: true }, _count: true });
      await tx.customer.update({ where: { id: b.customerId }, data: { ratingAvg: agg._avg.rating ?? null, ratingCount: agg._count } });
    });
    res.status(201).json({ ok: true });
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
  pin: z.string().regex(/^\d{4}$/).optional(),
});

driversRouter.post(
  "/rides/:id/status",
  ah(async (req, res) => {
    const body = driverStatusSchema.parse(req.body);
    await changeStatus({ bookingId: req.params.id!, to: body.status, actor: "DRIVER", actorUserId: req.auth!.userId, reason: body.reason, pin: body.pin });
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
