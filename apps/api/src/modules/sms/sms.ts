import { config } from "../../config.js";
import { logger } from "../../lib/logger.js";

export type DeliveryStatus = "SENT" | "FAILED" | "NOT_CONFIGURED";

/**
 * SMS sending. Bangladesh SMS gateways differ in their APIs, so the "http-json" provider
 * posts {to, message, sender_id} with a bearer key; adapt `sendViaHttpJson` to the gateway you sign up with.
 *
 * When no provider is configured we NEVER claim the SMS was sent. In development only,
 * the message is printed to the API console so you can test login.
 */
export async function sendSms(toE164: string, message: string): Promise<DeliveryStatus> {
  if (!config.SMS_PROVIDER) {
    if (config.NODE_ENV === "development") {
      logger.warn("SMS provider not configured — development console delivery only");
      // Printed outside the structured logger so redaction rules don't hide it during local testing.
      console.log(`\n[DEV SMS — NOT SENT] to ${toE164}: ${message}\n`);
    }
    return "NOT_CONFIGURED";
  }
  try {
    if (config.SMS_PROVIDER === "http-json") return await sendViaHttpJson(toE164, message);
    logger.error({ provider: config.SMS_PROVIDER }, "Unknown SMS provider");
    return "NOT_CONFIGURED";
  } catch (err) {
    logger.error({ err }, "SMS send failed");
    return "FAILED";
  }
}

async function sendViaHttpJson(toE164: string, message: string): Promise<DeliveryStatus> {
  const res = await fetch(config.SMS_API_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${config.SMS_API_KEY}` },
    body: JSON.stringify({ to: toE164.replace(/^\+/, ""), message, sender_id: config.SMS_SENDER_ID }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok ? "SENT" : "FAILED";
}
