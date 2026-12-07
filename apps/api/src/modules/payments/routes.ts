import { Router } from "express";
import { z } from "zod";
import { config } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { ah, conflict, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { postTripLedger } from "../bookings/service.js";
import { notify } from "../notifications/service.js";
import { createBkashPayment, executeBkashPayment, queryBkashPayment } from "./bkash.js";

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
