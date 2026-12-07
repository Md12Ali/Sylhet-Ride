import { z } from "zod";

const bool = z.enum(["true", "false"]).transform((v) => v === "true");
const secret = z.string().min(32, "must be at least 32 characters");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().url(),
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
  DEMO_MODE: bool.default("true"),

  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
  OTP_HMAC_SECRET: secret,
  FIELD_ENCRYPTION_KEY: z.string().optional().default(""),

  SMS_PROVIDER: z.string().optional().default(""),
  SMS_API_URL: z.string().optional().default(""),
  SMS_API_KEY: z.string().optional().default(""),
  SMS_SENDER_ID: z.string().optional().default(""),

  ROUTING_PROVIDER: z.enum(["osrm", "google"]).default("osrm"),
  OSRM_URL: z.string().url().default("https://router.project-osrm.org"),
  GOOGLE_MAPS_SERVER_KEY: z.string().optional().default(""),
  GEOCODER_URL: z.string().url().default("https://photon.komoot.io"),

  BKASH_MODE: z.enum(["sandbox", "production"]).default("sandbox"),
  BKASH_BASE_URL: z.string().url().default("https://tokenized.sandbox.bka.sh/v1.2.0-beta"),
  BKASH_APP_KEY: z.string().optional().default(""),
  BKASH_APP_SECRET: z.string().optional().default(""),
  BKASH_USERNAME: z.string().optional().default(""),
  BKASH_PASSWORD: z.string().optional().default(""),
  BKASH_CALLBACK_URL: z.string().default("http://localhost:4000/api/payments/bkash/callback"),

  // Public URL of this API (payment gateways send customers and notifications back here).
  PUBLIC_API_URL: z.string().url().default("http://localhost:4000"),
  SSLCZ_MODE: z.enum(["sandbox", "live"]).default("sandbox"),
  SSLCZ_STORE_ID: z.string().optional().default(""),
  SSLCZ_STORE_PASSWORD: z.string().optional().default(""),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Print which variables are wrong, never their values.
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;

if (config.NODE_ENV === "production") {
  if (config.FIELD_ENCRYPTION_KEY.length < 40) throw new Error("FIELD_ENCRYPTION_KEY is required in production");
  // A live (non-demo) launch cannot run without real SMS for OTP login.
  if (!config.SMS_PROVIDER && !config.DEMO_MODE) throw new Error("An SMS provider is required in production when DEMO_MODE=false");
}

export const bkashConfigured = Boolean(
  config.BKASH_APP_KEY && config.BKASH_APP_SECRET && config.BKASH_USERNAME && config.BKASH_PASSWORD,
);

export const sslczConfigured = Boolean(config.SSLCZ_STORE_ID && config.SSLCZ_STORE_PASSWORD);

/** Payment methods customers can choose right now (online ones only once their gateway is configured). */
export function availablePaymentMethods(): ("CASH" | "BKASH" | "SSLCOMMERZ")[] {
  return ["CASH", ...(bkashConfigured ? (["BKASH"] as const) : []), ...(sslczConfigured ? (["SSLCOMMERZ"] as const) : [])];
}

/** Operational tunables. Admin-editable values live in system_settings; these are fallbacks. */
export const defaults = {
  otpTtlSec: 300,
  otpMaxAttempts: 5,
  otpResendCooldownSec: 60,
  otpMaxPerHour: 5,
  accessTokenTtlSec: 15 * 60,
  refreshTokenTtlDays: 30,
  fareEstimateTtlSec: 10 * 60,
  bookingSearchTimeoutSec: 5 * 60,
  maxUpcomingPrebookings: 5,
  /** Cancel a pre-booking if it still can't be dispatched this long after its pickup time. */
  scheduledGraceMinutes: 30,
  acceptanceCountdownSec: 30,
  matchRadiusMeters: 3000,
  locationMinIntervalMs: 5000,
  locationMinDistanceMeters: 30,
} as const;

/** Personal documents (stored on the driver) — everything else belongs to the vehicle. */
export const PERSONAL_DOCUMENT_TYPES = ["NID_FRONT", "NID_BACK", "DRIVING_LICENCE", "PROFILE_PHOTO"] as const;

/**
 * Documents a driver must have verified before going online, per vehicle type.
 * Motorcycles have no fitness certificate or route permit in Bangladesh; CNGs and microbuses need both.
 */
export function requiredDocumentsFor(vehicleType: "CNG" | "MOTORCYCLE" | "NOAH" | "HIACE" | null | undefined): string[] {
  const vehicle = ["VEHICLE_REGISTRATION", "TAX_TOKEN", ...(vehicleType === "MOTORCYCLE" ? [] : ["FITNESS_CERTIFICATE", "ROUTE_PERMIT"])];
  return [...PERSONAL_DOCUMENT_TYPES, ...vehicle];
}
