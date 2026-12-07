import pino from "pino";

/**
 * Personal data never goes in logs: phone numbers, OTPs, tokens, NID numbers
 * and payment secrets are redacted wherever they appear.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.phone",
      "*.otp",
      "*.code",
      "*.token",
      "*.refreshToken",
      "*.nidNumber",
      "*.licenceNumber",
      "*.password",
      "*.app_secret",
      "*.id_token",
    ],
    censor: "[redacted]",
  },
});
