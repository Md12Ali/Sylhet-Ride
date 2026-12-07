import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ah, notFound } from "../../lib/errors.js";
import { requireAuth } from "../../middleware/auth.js";

/**
 * Things every signed-in user has, whatever their role: notifications and complaints / support tickets.
 * The ride-sharing guidelines require that passengers and drivers can lodge complaints about a ride.
 */
export const accountRouter = Router();
accountRouter.use(requireAuth);

accountRouter.get(
  "/notifications",
  ah(async (req, res) => {
    const items = await prisma.notification.findMany({
      where: { userId: req.auth!.userId, channel: "IN_APP" },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, template: true, title: true, body: true, data: true, readAt: true, createdAt: true },
    });
    res.json({ items, unread: items.filter((n) => !n.readAt).length });
  }),
);

accountRouter.post(
  "/notifications/read-all",
  ah(async (req, res) => {
    await prisma.notification.updateMany({ where: { userId: req.auth!.userId, readAt: null }, data: { readAt: new Date() } });
    res.json({ ok: true });
  }),
);

const CATEGORIES = ["SAFETY", "FARE", "BEHAVIOUR", "PAYMENT", "LOST_ITEM", "APP", "OTHER"] as const;

accountRouter.get(
  "/complaints",
  ah(async (req, res) => {
    const items = await prisma.complaint.findMany({
      where: { reporterId: req.auth!.userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        category: true,
        description: true,
        status: true,
        resolution: true,
        isSafety: true,
        createdAt: true,
        booking: { select: { code: true } },
        messages: { where: { isInternal: false }, orderBy: { createdAt: "asc" }, select: { body: true, createdAt: true, authorId: true } },
      },
    });
    res.json({ items: items.map((c) => ({ ...c, messages: c.messages.map((m) => ({ body: m.body, createdAt: m.createdAt, fromMe: m.authorId === req.auth!.userId })) })) });
  }),
);

accountRouter.post(
  "/complaints",
  ah(async (req, res) => {
    const body = z
      .object({
        category: z.enum(CATEGORIES),
        description: z.string().trim().min(10).max(2000),
        bookingCode: z.string().trim().toUpperCase().max(12).optional(),
      })
      .parse(req.body);
    let bookingId: string | null = null;
    if (body.bookingCode) {
      // Only a ride the user took part in can be linked.
      const b = await prisma.booking.findFirst({
        where: { code: body.bookingCode, OR: [{ customer: { userId: req.auth!.userId } }, { driver: { userId: req.auth!.userId } }] },
        select: { id: true },
      });
      if (!b) throw notFound("Ride with that reference");
      bookingId = b.id;
    }
    const c = await prisma.complaint.create({
      data: { reporterId: req.auth!.userId, bookingId, category: body.category, description: body.description, isSafety: body.category === "SAFETY" },
      select: { id: true, status: true },
    });
    res.status(201).json(c);
  }),
);

accountRouter.post(
  "/complaints/:id/messages",
  ah(async (req, res) => {
    const { body } = z.object({ body: z.string().trim().min(1).max(2000) }).parse(req.body);
    const c = await prisma.complaint.findFirst({ where: { id: req.params.id, reporterId: req.auth!.userId }, select: { id: true } });
    if (!c) throw notFound("Complaint");
    await prisma.supportMessage.create({ data: { complaintId: c.id, authorId: req.auth!.userId, body } });
    res.status(201).json({ ok: true });
  }),
);
