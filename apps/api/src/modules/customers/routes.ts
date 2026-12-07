import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { maskBdMobile, maskNid, normaliseNid } from "@sylhet-ride/core";
import { prisma } from "../../lib/prisma.js";
import { audit } from "../../lib/audit.js";
import { encryptField, hashIdentifier, last4 } from "../../lib/crypto.js";
import { ah, badRequest, notFound } from "../../lib/errors.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";

export const customersRouter = Router();
customersRouter.use(requireAuth, requireRole("CUSTOMER"));

/** The customer's own profile. Phone and NID are shown masked; the full NID is never returned. */
customersRouter.get(
  "/me",
  ah(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.auth!.userId }, include: { customer: true } });
    if (!user?.customer) throw notFound("Customer profile");
    res.json({
      name: user.name,
      phone: user.phone,
      phoneMasked: maskBdMobile(user.phone),
      phoneVerified: user.phoneVerified,
      email: user.email,
      nid: user.customer.nidLast4 ? `•••••• ${user.customer.nidLast4}` : null,
      nidProvided: Boolean(user.customer.nidNumberEnc),
    });
  }),
);

customersRouter.patch(
  "/me",
  ah(async (req, res) => {
    const body = z.object({ name: z.string().trim().min(2).max(80).optional(), email: z.string().email().max(120).optional() }).parse(req.body);
    await prisma.user.update({ where: { id: req.auth!.userId }, data: body });
    res.json({ ok: true });
  }),
);

const nidLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });

/**
 * Saves the customer's voter ID (NID) number, required for Noah / Hiace bookings.
 * - Format is checked (10, 13 or 17 digits). This does NOT prove the NID is genuine;
 *   that needs an authorised Election Commission verification service.
 * - Stored encrypted (AES-256-GCM) with only the last 4 digits in clear for masked display.
 * - A keyed hash lets staff see if one NID is used across several accounts.
 */
customersRouter.put(
  "/me/nid",
  nidLimiter,
  ah(async (req, res) => {
    const body = z.object({ nidNumber: z.string().max(40), consent: z.literal(true, { errorMap: () => ({ message: "Please agree to how we use your NID" }) }) }).parse(req.body);
    const nid = normaliseNid(body.nidNumber);
    if (!nid) throw badRequest("INVALID_NID", "Enter a valid NID number (10, 13 or 17 digits).");

    const customer = await prisma.customer.findUnique({ where: { userId: req.auth!.userId } });
    if (!customer) throw notFound("Customer profile");
    const nidHash = hashIdentifier("nid", nid);
    const sharedWith = await prisma.customer.count({ where: { nidHash, NOT: { id: customer.id } } });

    await prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id: customer.id },
        data: { nidNumberEnc: encryptField(nid), nidLast4: last4(nid), nidHash, nidConsentAt: new Date() },
      });
      // Audit without the number itself.
      await audit(tx, { req, action: customer.nidNumberEnc ? "customer.nid_update" : "customer.nid_add", entityType: "customer", entityId: customer.id, after: { last4: last4(nid), usedByOtherAccounts: sharedWith } });
    });
    res.json({ nid: maskNid(nid) });
  }),
);
