import express, { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { ah, conflict, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { postTripLedger } from "../bookings/service.js";
import { notify } from "../notifications/service.js";
import { createBkashPayment, executeBkashPayment, queryBkashPayment } from "./bkash.js";
import { initSslczPayment, validateSslczPayment } from "./sslcommerz.js";

export const paymentsRouter = Router();

/** Customer starts a bKash payment for a completed ride. Returns the bKash checkout URL. */
paymentsRouter.post(
  "/bkash/create",
  requireAuth,
  requireRole("CUSTOMER"),
  ah(async (req, res) => {
    const { bookingId } = z.object({ bookingId: z.string().uuid() }).parse(req.body);
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customer: { userId: req.auth!.userId } },
      include: { payment: true, customer: { include: { user: true } } },
    });
    if (!booking || !booking.payment) throw notFound("Booking");
    if (booking.paymentMethod !== "BKASH") throw conflict("NOT_BKASH", "This ride is set to cash payment.");
    if (booking.status !== "TRIP_COMPLETED") throw conflict("NOT_PAYABLE_YET", "You can pay once the trip is completed.");
    if (booking.payment.status === "PAID") throw conflict("ALREADY_PAID", "This ride is already paid.");

    // Each attempt gets its own invoice suffix; the booking can still only ever be PAID once.
    const attempt = await prisma.paymentTransaction.count({ where: { paymentId: booking.payment.id, kind: "CREATE" } });
    const { paymentID, bkashURL } = await createBkashPayment({
      paymentId: booking.payment.id,
      amountPoisha: booking.payment.amountPoisha,
      invoice: `${booking.code}-${attempt + 1}`,
      payerReference: booking.code,
    });
    await prisma.payment.update({ where: { id: booking.payment.id }, data: { status: "INITIATED", gatewayPaymentId: paymentID } });
    res.json({ bkashURL, isSandbox: booking.payment.isSandbox });
  }),
);

/**
 * bKash redirects the customer's browser here. The query string is NOT trusted:
 * we execute and then query bKash ourselves and only mark PAID if bKash confirms
 * "Completed" for the exact amount of this booking.
 */
paymentsRouter.get(
  "/bkash/callback",
  ah(async (req, res) => {
    const { paymentID, status } = z.object({ paymentID: z.string().min(5).max(100), status: z.string().max(20).optional() }).parse(req.query);
    const payment = await prisma.payment.findUnique({ where: { gatewayPaymentId: paymentID }, include: { booking: { include: { customer: true } } } });
    const redirect = (result: string) => res.redirect(302, `${config.WEB_ORIGIN}/rides/${payment?.bookingId ?? ""}?payment=${result}`);
    if (!payment) return redirect("unknown");
    if (payment.status === "PAID") return redirect("success"); // duplicate callback — already settled

    if (status !== "success") {
      await prisma.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: status === "cancel" ? "PENDING" : "FAILED" } });
      return redirect(status === "cancel" ? "cancelled" : "failed");
    }

    try {
      let state = await queryBkashPayment(payment.id, paymentID);
      if (state.transactionStatus !== "Completed") {
        await executeBkashPayment(payment.id, paymentID);
        state = await queryBkashPayment(payment.id, paymentID); // verify after execute, never trust execute alone
      }
      const expected = (payment.amountPoisha / 100).toFixed(2);
      const verified =
        state.transactionStatus === "Completed" &&
        state.paymentID === paymentID &&
        Boolean(state.trxID) &&
        Number(state.amount).toFixed(2) === expected &&
        (state.currency ?? "BDT") === "BDT";

      if (!verified) {
        logger.warn({ paymentId: payment.id, transactionStatus: state.transactionStatus }, "bKash payment not verified");
        await prisma.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: "FAILED" } });
        await notifyAdmins("PAYMENT_FAILURE", `bKash payment for ${payment.booking.code} could not be verified.`);
        return redirect("failed");
      }

      await prisma.$transaction(async (tx) => {
        // Atomic: only the first verified callback flips the payment to PAID and posts the ledger.
        const res2 = await tx.payment.updateMany({
          where: { id: payment.id, status: { not: "PAID" } },
          data: { status: "PAID", gatewayTrxId: state.trxID, paidAt: new Date() },
        });
        if (res2.count === 1) await postTripLedger(tx, payment.bookingId);
      });
      await notify({ userId: payment.booking.customer.userId, template: "PAYMENT_RECEIVED", title: "Payment received", body: `bKash payment for ${payment.booking.code} confirmed. Transaction ${state.trxID}.`, data: { bookingId: payment.bookingId } });
      return redirect("success");
    } catch (err) {
      logger.error({ err, paymentId: payment.id }, "bKash callback handling failed");
      return redirect("pending"); // status will be re-checked by reconciliation; never assumed paid
    }
  }),
);

async function notifyAdmins(template: string, body: string) {
  const admins = await prisma.adminUser.findMany({ where: { isActive: true }, select: { userId: true } });
  await Promise.all(admins.map((a) => notify({ userId: a.userId, template, title: "Payment alert", body })));
}

/** Reconciliation: re-query bKash for payments stuck in INITIATED. Run on an interval. */
export async function reconcileBkashPayments() {
  const stuck = await prisma.payment.findMany({
    where: { method: "BKASH", status: "INITIATED", gatewayPaymentId: { not: null }, updatedAt: { lt: new Date(Date.now() - 5 * 60_000) } },
    take: 25,
  });
  for (const p of stuck) {
    try {
      const state = await queryBkashPayment(p.id, p.gatewayPaymentId!);
      if (state.transactionStatus === "Completed" && Number(state.amount).toFixed(2) === (p.amountPoisha / 100).toFixed(2) && state.trxID) {
        await prisma.$transaction(async (tx) => {
          const r = await tx.payment.updateMany({ where: { id: p.id, status: { not: "PAID" } }, data: { status: "PAID", gatewayTrxId: state.trxID, paidAt: new Date() } });
          if (r.count === 1) await postTripLedger(tx, p.bookingId);
        });
      } else if (state.transactionStatus && state.transactionStatus !== "Initiated") {
        await prisma.payment.updateMany({ where: { id: p.id, status: "INITIATED" }, data: { status: "FAILED" } });
      }
    } catch (err) {
      logger.error({ err, paymentId: p.id }, "reconciliation query failed");
    }
  }
}

// ───────────────────────────── SSLCOMMERZ (Nagad, Rocket, cards…) ─────────────────────────────

/** Customer starts an online payment for a completed ride; returns SSLCOMMERZ's checkout page URL. */
paymentsRouter.post(
  "/sslcommerz/create",
  requireAuth,
  requireRole("CUSTOMER"),
  ah(async (req, res) => {
    const { bookingId } = z.object({ bookingId: z.string().uuid() }).parse(req.body);
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, customer: { userId: req.auth!.userId } },
      include: { payment: true, customer: { include: { user: true } } },
    });
    if (!booking || !booking.payment) throw notFound("Booking");
    if (booking.paymentMethod !== "SSLCOMMERZ") throw conflict("WRONG_METHOD", "This ride is set to a different payment method.");
    if (booking.status !== "TRIP_COMPLETED") throw conflict("NOT_PAYABLE_YET", "You can pay once the trip is completed.");
    if (booking.payment.status === "PAID") throw conflict("ALREADY_PAID", "This ride is already paid.");

    const attempt = await prisma.paymentTransaction.count({ where: { paymentId: booking.payment.id, kind: "CREATE" } });
    const tranId = `${booking.code}-${attempt + 1}`;
    const { gatewayUrl } = await initSslczPayment({
      paymentId: booking.payment.id,
      tranId,
      amountPoisha: booking.payment.amountPoisha,
      bookingCode: booking.code,
      customer: { name: booking.customer.user.name ?? "", phone: booking.customer.user.phone, email: booking.customer.user.email },
    });
    await prisma.payment.update({ where: { id: booking.payment.id }, data: { status: "INITIATED", gatewayPaymentId: tranId } });
    res.json({ gatewayUrl, isSandbox: config.SSLCZ_MODE !== "live" });
  }),
);

/**
 * Verifies with SSLCOMMERZ and, only if it confirms the exact amount for our transaction,
 * marks the payment PAID and posts the trip to the ledger (once, atomically).
 */
async function settleSslcz(valId: string): Promise<{ bookingId: string | null; result: "success" | "failed" }> {
  const v = await validateSslczPayment(null, valId);
  if (!v.tran_id) return { bookingId: null, result: "failed" };
  const payment = await prisma.payment.findUnique({ where: { gatewayPaymentId: v.tran_id }, include: { booking: { include: { customer: true } } } });
  if (!payment) return { bookingId: null, result: "failed" };
  if (payment.status === "PAID") return { bookingId: payment.bookingId, result: "success" };

  const verified =
    (v.status === "VALID" || v.status === "VALIDATED") &&
    (v.currency ?? "BDT") === "BDT" &&
    Number(v.amount).toFixed(2) === (payment.amountPoisha / 100).toFixed(2) &&
    v.risk_level !== "1"; // SSLCOMMERZ flags risky transactions with risk_level 1 — hold those for review
  if (!verified) {
    await prisma.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: "FAILED" } });
    return { bookingId: payment.bookingId, result: "failed" };
  }
  await prisma.$transaction(async (tx) => {
    const r = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: "PAID" } },
      data: { status: "PAID", gatewayTrxId: v.bank_tran_id || v.val_id || valId, paidAt: new Date() },
    });
    if (r.count === 1) await postTripLedger(tx, payment.bookingId);
  });
  await notify({ userId: payment.booking.customer.userId, template: "PAYMENT_RECEIVED", title: "Payment received", body: `Online payment for ${payment.booking.code} confirmed${v.card_type ? ` (${v.card_type.split("-")[0]})` : ""}.`, data: { bookingId: payment.bookingId } });
  return { bookingId: payment.bookingId, result: "success" };
}

const formBody = express.urlencoded({ extended: false, limit: "20kb" });

/** The customer's browser is sent here (form POST) after paying, failing or cancelling. */
paymentsRouter.post(
  "/sslcommerz/return",
  formBody,
  ah(async (req, res) => {
    const body = z.object({ val_id: z.string().max(100).optional(), tran_id: z.string().max(60).optional(), status: z.string().max(30).optional() }).parse(req.body ?? {});
    const toSite = (bookingId: string | null, result: string) => res.redirect(303, `${config.WEB_ORIGIN}/rides/${bookingId ?? ""}?payment=${result}`);
    if (!body.val_id || (body.status && !["VALID", "VALIDATED"].includes(body.status))) {
      const payment = body.tran_id ? await prisma.payment.findUnique({ where: { gatewayPaymentId: body.tran_id } }) : null;
      if (payment) await prisma.payment.updateMany({ where: { id: payment.id, status: "INITIATED" }, data: { status: body.status === "CANCELLED" ? "PENDING" : "FAILED" } });
      return toSite(payment?.bookingId ?? null, body.status === "CANCELLED" ? "cancelled" : "failed");
    }
    try {
      const { bookingId, result } = await settleSslcz(body.val_id);
      return toSite(bookingId, result);
    } catch (err) {
      logger.error({ err }, "SSLCOMMERZ return handling failed");
      return toSite(null, "pending"); // never assumed paid; the IPN or a re-check settles it
    }
  }),
);

/** Server-to-server notification from SSLCOMMERZ (IPN). Validated the same way. */
paymentsRouter.post(
  "/sslcommerz/ipn",
  formBody,
  ah(async (req, res) => {
    const valId = typeof req.body?.val_id === "string" ? req.body.val_id.slice(0, 100) : null;
    if (valId) {
      try {
        await settleSslcz(valId);
      } catch (err) {
        logger.error({ err }, "SSLCOMMERZ IPN handling failed");
      }
    }
    res.json({ received: true });
  }),
);
