import type { Prisma, TransactionKind } from "@prisma/client";
import { config, sslczConfigured } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../lib/errors.js";

/**
 * SSLCOMMERZ hosted checkout (API v4) — one integration that offers Nagad, Rocket, Upay,
 * other mobile wallets, Visa/Mastercard/Amex and internet banking on SSLCOMMERZ's own page.
 * Server-side only: store credentials never reach the browser, and a payment is only
 * treated as paid after the Order Validation API confirms it.
 * Docs: https://developer.sslcommerz.com/doc/v4/
 */

function baseUrl() {
  return config.SSLCZ_MODE === "live" ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com";
}

function assertConfigured() {
  if (!sslczConfigured) throw new HttpError(503, "SSLCZ_NOT_CONFIGURED", "Nagad, Rocket and card payments are not available yet. Please pay by cash.");
}

async function log(kind: TransactionKind, paymentId: string | null, request: unknown, response: unknown, httpStatus: number, success: boolean, statusCode?: string) {
  await prisma.paymentTransaction.create({
    data: { paymentId, kind, requestBody: request as Prisma.InputJsonValue, responseBody: response as Prisma.InputJsonValue, httpStatus, statusCode, success },
  });
}

export interface SslczInitParams {
  paymentId: string;
  tranId: string;
  amountPoisha: number;
  bookingCode: string;
  customer: { name: string; phone: string; email?: string | null };
}

export async function initSslczPayment(p: SslczInitParams): Promise<{ gatewayUrl: string; sessionKey: string }> {
  assertConfigured();
  const api = config.PUBLIC_API_URL.replace(/\/$/, "");
  const form = new URLSearchParams({
    store_id: config.SSLCZ_STORE_ID,
    store_passwd: config.SSLCZ_STORE_PASSWORD,
    total_amount: (p.amountPoisha / 100).toFixed(2),
    currency: "BDT",
    tran_id: p.tranId,
    success_url: `${api}/api/payments/sslcommerz/return`,
    fail_url: `${api}/api/payments/sslcommerz/return`,
    cancel_url: `${api}/api/payments/sslcommerz/return`,
    ipn_url: `${api}/api/payments/sslcommerz/ipn`,
    product_name: `Sylhet Ride trip ${p.bookingCode}`,
    product_category: "Transport",
    product_profile: "non-physical-goods",
    shipping_method: "NO",
    num_of_item: "1",
    cus_name: p.customer.name || "Sylhet Ride customer",
    cus_email: p.customer.email || "no-email@sylhetride.invalid",
    cus_phone: p.customer.phone,
    cus_add1: "Sylhet",
    cus_city: "Sylhet",
    cus_country: "Bangladesh",
    value_a: p.paymentId, // echoed back by SSLCOMMERZ; still re-checked against our records
  });
  const res = await fetch(`${baseUrl()}/gwprocess/v4/api.php`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) });
  const data = (await res.json().catch(() => ({}))) as { status?: string; GatewayPageURL?: string; sessionkey?: string; failedreason?: string };
  const ok = data.status === "SUCCESS" && Boolean(data.GatewayPageURL);
  await log("CREATE", p.paymentId, { tran_id: p.tranId, total_amount: form.get("total_amount") }, { status: data.status, sessionkey: data.sessionkey, failedreason: data.failedreason }, res.status, ok, data.status);
  if (!ok) throw new HttpError(502, "SSLCZ_INIT_FAILED", data.failedreason ?? "Could not start the payment. Please try again.");
  return { gatewayUrl: data.GatewayPageURL!, sessionKey: data.sessionkey ?? "" };
}

export interface SslczValidation {
  status?: string; // VALID | VALIDATED | INVALID_TRANSACTION
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  currency_amount?: string;
  bank_tran_id?: string;
  card_type?: string; // e.g. "NAGAD-Nagad", "DBBLMOBILEB-Dbbl Mobile Banking", "VISA-Dutch Bangla"
  risk_level?: string;
}

/** Order Validation API — the only thing we trust to mark a payment as paid. */
export async function validateSslczPayment(paymentId: string | null, valId: string): Promise<SslczValidation> {
  assertConfigured();
  const url = new URL(`${baseUrl()}/validator/api/validationserverAPI.php`);
  url.searchParams.set("val_id", valId);
  url.searchParams.set("store_id", config.SSLCZ_STORE_ID);
  url.searchParams.set("store_passwd", config.SSLCZ_STORE_PASSWORD);
  url.searchParams.set("format", "json");
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  const data = (await res.json().catch(() => ({}))) as SslczValidation;
  const ok = data.status === "VALID" || data.status === "VALIDATED";
  await log("QUERY", paymentId, { val_id: valId }, { status: data.status, tran_id: data.tran_id, amount: data.amount, currency: data.currency, card_type: data.card_type, risk_level: data.risk_level }, res.status, ok, data.status);
  return data;
}
