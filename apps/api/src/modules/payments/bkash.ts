import type { Prisma, TransactionKind } from "@prisma/client";
import { bkashConfigured, config } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../lib/errors.js";

/**
 * bKash Tokenized Checkout client (server-side only).
 * Endpoints follow bKash's Tokenized Checkout API; confirm paths and versions against the
 * documentation you receive during merchant onboarding before going live.
 */

let tokenCache: { idToken: string; expiresAt: number } | null = null;

function assertConfigured() {
  if (!bkashConfigured) {
    throw new HttpError(503, "BKASH_NOT_CONFIGURED", "bKash payment is not available yet. Please pay by cash.");
  }
}

async function log(kind: TransactionKind, paymentId: string | null, request: unknown, response: unknown, httpStatus: number, success: boolean, statusCode?: string) {
  await prisma.paymentTransaction.create({
    data: {
      paymentId,
      kind,
      requestBody: request as Prisma.InputJsonValue,
      responseBody: response as Prisma.InputJsonValue,
      httpStatus,
      statusCode,
      success,
    },
  });
}

async function call<T>(path: string, body: unknown, headers: Record<string, string>): Promise<{ status: number; data: T }> {
  const res = await fetch(`${config.BKASH_BASE_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

async function idToken(): Promise<string> {
  assertConfigured();
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.idToken;
  const { status, data } = await call<{ id_token?: string; expires_in?: number; statusCode?: string; statusMessage?: string }>(
    "/tokenized/checkout/token/grant",
    { app_key: config.BKASH_APP_KEY, app_secret: config.BKASH_APP_SECRET },
    { username: config.BKASH_USERNAME, password: config.BKASH_PASSWORD },
  );
  // Log without secrets or the token itself.
  await log("GRANT_TOKEN", null, { app_key: "[redacted]" }, { statusCode: data.statusCode, statusMessage: data.statusMessage, expires_in: data.expires_in }, status, Boolean(data.id_token), data.statusCode);
  if (!data.id_token) throw new HttpError(502, "BKASH_AUTH_FAILED", "Could not connect to bKash. Please try again.");
  tokenCache = { idToken: data.id_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return data.id_token;
}

async function authHeaders() {
  return { authorization: await idToken(), "x-app-key": config.BKASH_APP_KEY };
}

export interface BkashCreateResult {
  paymentID?: string;
  bkashURL?: string;
  statusCode?: string;
  statusMessage?: string;
}

export async function createBkashPayment(params: { paymentId: string; amountPoisha: number; invoice: string; payerReference: string }) {
  const body = {
    mode: "0011",
    payerReference: params.payerReference,
    callbackURL: config.BKASH_CALLBACK_URL,
    amount: (params.amountPoisha / 100).toFixed(2),
    currency: "BDT",
    intent: "sale",
    merchantInvoiceNumber: params.invoice,
  };
  const { status, data } = await call<BkashCreateResult>("/tokenized/checkout/create", body, await authHeaders());
  const ok = data.statusCode === "0000" && Boolean(data.paymentID && data.bkashURL);
  await log("CREATE", params.paymentId, body, data, status, ok, data.statusCode);
  if (!ok) throw new HttpError(502, "BKASH_CREATE_FAILED", data.statusMessage ?? "Could not start bKash payment.");
  return { paymentID: data.paymentID!, bkashURL: data.bkashURL! };
}

export interface BkashPaymentState {
  paymentID?: string;
  trxID?: string;
  transactionStatus?: string; // "Completed" | "Initiated" | "Failed" | ...
  amount?: string;
  currency?: string;
  merchantInvoiceNumber?: string;
  statusCode?: string;
  statusMessage?: string;
}

export async function executeBkashPayment(paymentId: string, paymentID: string) {
  const { status, data } = await call<BkashPaymentState>("/tokenized/checkout/execute", { paymentID }, await authHeaders());
  await log("EXECUTE", paymentId, { paymentID }, data, status, data.transactionStatus === "Completed", data.statusCode);
  return data;
}

/** The source of truth: ask bKash directly what happened. */
export async function queryBkashPayment(paymentId: string, paymentID: string) {
  const { status, data } = await call<BkashPaymentState>("/tokenized/checkout/payment/status", { paymentID }, await authHeaders());
  await log("QUERY", paymentId, { paymentID }, data, status, data.transactionStatus === "Completed", data.statusCode);
  return data;
}

export async function refundBkashPayment(params: { paymentId: string; paymentID: string; trxID: string; amountPoisha: number; reason: string; sku: string }) {
  const body = { paymentID: params.paymentID, trxID: params.trxID, amount: (params.amountPoisha / 100).toFixed(2), reason: params.reason.slice(0, 255), sku: params.sku };
  const { status, data } = await call<{ refundTrxID?: string; transactionStatus?: string; statusCode?: string; statusMessage?: string }>(
    "/tokenized/checkout/payment/refund",
    body,
    await authHeaders(),
  );
  await log("REFUND", params.paymentId, body, data, status, data.transactionStatus === "Completed", data.statusCode);
  return data;
}
