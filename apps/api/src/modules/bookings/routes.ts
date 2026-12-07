import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { config } from "../../config.js";
import { sendSms } from "../sms/sms.js";
import { prisma } from "../../lib/prisma.js";
import { ah, notFound } from "../../lib/errors.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { bookingViewForCustomer, changeStatus, createBooking, createShareLink } from "./service.js";

export const bookingsRouter = Router();
const sosLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 5, standardHeaders: "draft-7", legacyHeaders: false });
bookingsRouter.use(requireAuth, requireRole("CUSTOMER"));

bookingsRouter.post(
  "/",
  ah(async (req, res) => {
    const body = z
      .object({
        estimateId: z.string().uuid(),
        paymentMethod: z.enum(["CASH", "BKASH", "SSLCOMMERZ"]),
        idempotencyKey: z.string().min(8).max(100),
        scheduledFor: z.coerce.date().optional(),
        tripPurpose: z.enum(["AIRPORT", "HOSPITAL", "SIGHTSEEING", "OTHER"]).optional(),
        customerNote: z.string().trim().max(300).optional(),
      })
      .parse(req.body);
    const booking = await createBooking(req.auth!.userId, body);
    res.status(201).json(await bookingViewForCustomer(booking.id));
  }),
);

/** Upcoming pre-bookings, soonest first. */
bookingsRouter.get(
  "/scheduled",
  ah(async (req, res) => {
    const rows = await prisma.booking.findMany({
      where: { customer: { userId: req.auth!.userId }, status: "SCHEDULED" },
      orderBy: { scheduledFor: "asc" },
      select: { id: true, code: true, vehicleType: true, scheduledFor: true, tripPurpose: true, pickupAddress: true, dropoffAddress: true, dropoffDistrict: true, estimatedFarePoisha: true, paymentMethod: true },
    });
    res.json({ items: rows });
  }),
);

bookingsRouter.get(
  "/active",
  ah(async (req, res) => {
    const b = await prisma.booking.findFirst({
      where: { customer: { userId: req.auth!.userId }, status: { notIn: ["TRIP_COMPLETED", "CANCELLED", "SCHEDULED"] } },
      select: { id: true },
    });
    res.json({ booking: b ? await bookingViewForCustomer(b.id) : null });
  }),
);

bookingsRouter.get(
  "/",
  ah(async (req, res) => {
    const { cursor } = z.object({ cursor: z.string().uuid().optional() }).parse(req.query);
    const rows = await prisma.booking.findMany({
      where: { customer: { userId: req.auth!.userId } },
      orderBy: { createdAt: "desc" },
      take: 20,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: { id: true, code: true, status: true, pickupAddress: true, dropoffAddress: true, estimatedFarePoisha: true, finalFarePoisha: true, paymentMethod: true, createdAt: true },
    });
    res.json({ items: rows, nextCursor: rows.length === 20 ? rows[19]!.id : null });
  }),
);

bookingsRouter.get(
  "/:id",
  ah(async (req, res) => {
    const owned = await prisma.booking.findFirst({ where: { id: req.params.id, customer: { userId: req.auth!.userId } }, select: { id: true } });
    if (!owned) throw notFound("Booking");
    res.json(await bookingViewForCustomer(owned.id));
  }),
);

bookingsRouter.post(
  "/:id/cancel",
  ah(async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(3).max(500) }).parse(req.body);
    await changeStatus({ bookingId: req.params.id!, to: "CANCELLED", actor: "CUSTOMER", actorUserId: req.auth!.userId, reason });
    res.json(await bookingViewForCustomer(req.params.id!));
  }),
);

bookingsRouter.post(
  "/:id/share",
  ah(async (req, res) => {
    res.json(await createShareLink(req.auth!.userId, req.params.id!));
  }),
);

bookingsRouter.post(
  "/:id/review",
  ah(async (req, res) => {
    const body = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).parse(req.body);
    const b = await prisma.booking.findFirst({ where: { id: req.params.id, customer: { userId: req.auth!.userId }, status: "TRIP_COMPLETED" } });
    if (!b || !b.driverId) throw notFound("Completed ride");
    const review = await prisma.$transaction(async (tx) => {
      const r = await tx.review.create({ data: { bookingId: b.id, authorRole: "CUSTOMER", customerId: b.customerId, driverId: b.driverId, rating: body.rating, comment: body.comment } });
      const agg = await tx.review.aggregate({ where: { driverId: b.driverId, authorRole: "CUSTOMER", isHidden: false }, _avg: { rating: true }, _count: true });
      await tx.driver.update({ where: { id: b.driverId! }, data: { ratingAvg: agg._avg.rating ?? null, ratingCount: agg._count } });
      return r;
    });
    res.status(201).json({ id: review.id });
  }),
);

/**
 * SOS. Records a safety incident for the support team, shares the live trip link with the
 * customer's emergency contacts by SMS, and reports honestly how many messages actually went out.
 * The website also shows a one-tap call to 999 (national emergency service).
 */
bookingsRouter.post(
  "/:id/sos",
  sosLimiter,
  ah(async (req, res) => {
    const body = z.object({ lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() }).parse(req.body ?? {});
    const b = await prisma.booking.findFirst({
      where: { id: req.params.id, customer: { userId: req.auth!.userId } },
      include: { customer: { include: { user: { select: { name: true } } } }, vehicle: { select: { registrationNumber: true } }, driver: { include: { user: { select: { name: true } } } } },
    });
    if (!b) throw notFound("Booking");
    const live = ["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(b.status);
    const where = body.lat != null && body.lng != null ? ` Location: https://maps.google.com/?q=${body.lat},${body.lng}` : "";
    await prisma.complaint.create({
      data: { reporterId: req.auth!.userId, bookingId: b.id, category: "SAFETY", isSafety: true, description: `SOS pressed during ride ${b.code} (${b.status}).${where}` },
    });
    let shareUrl: string | null = null;
    if (live) {
      const { token } = await createShareLink(req.auth!.userId, b.id);
      shareUrl = `${config.WEB_ORIGIN}/share/${token}`;
    }
    const contacts = await prisma.emergencyContact.findMany({ where: { userId: req.auth!.userId } });
    const who = b.customer.user.name ?? "A Sylhet Ride passenger";
    const vehicle = b.vehicle ? ` Vehicle ${b.vehicle.registrationNumber}.` : "";
    const message = `SOS from ${who} on Sylhet Ride (${b.code}).${vehicle}${shareUrl ? ` Live trip: ${shareUrl}` : ""}${where} Call 999 if they are in danger.`;
    let sent = 0;
    for (const c of contacts) if ((await sendSms(c.phone, message)) === "SENT") sent++;
    res.json({ contacts: contacts.length, smsSent: sent, shareUrl, emergencyNumber: "999" });
  }),
);

/** The assigned driver's verified profile photo, so the customer can check who is picking them up. */
bookingsRouter.get(
  "/:id/driver-photo",
  ah(async (req, res) => {
    const b = await prisma.booking.findFirst({
      where: { id: req.params.id, customer: { userId: req.auth!.userId }, status: { in: ["DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"] } },
      select: { driverId: true },
    });
    if (!b?.driverId) throw notFound("Driver photo");
    const doc = await prisma.driverDocument.findFirst({ where: { driverId: b.driverId, type: "PROFILE_PHOTO", reviewStatus: "VERIFIED", deletedAt: null }, orderBy: { uploadedAt: "desc" } });
    const blob = doc ? await prisma.documentBlob.findUnique({ where: { storageKey: doc.storageKey } }) : null;
    if (!blob) throw notFound("Driver photo");
    res.setHeader("cache-control", "private, max-age=300");
    res.type(blob.mimeType).send(Buffer.from(blob.data));
  }),
);
