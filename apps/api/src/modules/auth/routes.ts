import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { normaliseBdMobile } from "@sylhet-ride/core";
import { config, defaults } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { ah, badRequest, HttpError, unauthorized } from "../../lib/errors.js";
import { generateOtp, hashOtp, safeEqualHex } from "../../lib/crypto.js";
import { issueRefreshToken, revokeRefreshToken, rotateRefreshToken, signAccessToken } from "../../lib/tokens.js";
import { requireAuth } from "../../middleware/auth.js";
import { sendSms } from "../sms/sms.js";
import { getSetting } from "../../lib/settings.js";

export const authRouter = Router();

const REFRESH_COOKIE = "sr_refresh";

const ipLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false });

const phoneSchema = z.string().transform((v, ctx) => {
  const n = normaliseBdMobile(v);
  if (!n) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Enter a valid Bangladesh mobile number (e.g. 01712345678)" });
    return z.NEVER;
  }
  return n;
});

authRouter.post(
  "/otp/request",
  ipLimiter,
  ah(async (req, res) => {
    const { phone } = z.object({ phone: phoneSchema }).parse(req.body);
    const now = Date.now();

    const recent = await prisma.otpVerification.findMany({
      where: { phone, createdAt: { gte: new Date(now - 3_600_000) } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const last = recent[0];
    if (last && now - last.createdAt.getTime() < defaults.otpResendCooldownSec * 1000) {
      const wait = Math.ceil((defaults.otpResendCooldownSec * 1000 - (now - last.createdAt.getTime())) / 1000);
      throw new HttpError(429, "OTP_COOLDOWN", `Please wait ${wait} seconds before requesting another code`, { retryAfterSec: wait });
    }
    if (recent.length >= defaults.otpMaxPerHour) {
      throw new HttpError(429, "OTP_LIMIT", "Too many codes requested. Please try again later.");
    }

    const code = generateOtp();
    await prisma.otpVerification.create({
      data: { phone, codeHash: hashOtp(phone, code), expiresAt: new Date(now + defaults.otpTtlSec * 1000), requestIp: req.ip },
    });

    const delivery = await sendSms(phone, `Your Sylhet Ride code is ${code}. It expires in 5 minutes. Never share this code.`);
    if (delivery === "FAILED") throw new HttpError(502, "SMS_FAILED", "We could not send the SMS. Please try again.");
    // Demo mode without an SMS gateway: the code is shown on screen so the site can be tested.
    // Never possible once demo mode is off (config refuses to start in production without SMS).
    const demoMode = config.DEMO_MODE && (await getSetting("demo_mode", true)) !== false;
    if (delivery === "NOT_CONFIGURED" && config.NODE_ENV !== "development" && !demoMode) {
      throw new HttpError(503, "SMS_NOT_CONFIGURED", "Login by SMS is not available yet.");
    }
    // Admin accounts never get the code on screen: in demo mode it goes to the private server log only.
    const isAdminPhone = (await prisma.user.findUnique({ where: { phone }, select: { role: true } }))?.role === "ADMIN";
    if (delivery === "NOT_CONFIGURED" && demoMode && isAdminPhone) {
      console.log(`[DEMO ADMIN OTP — NOT SENT] ${phone}: ${code}`);
      res.json({ smsSent: false, delivery, expiresInSec: defaults.otpTtlSec, adminCodeInLogs: true });
      return;
    }
    // Honest reporting: the client is told whether an SMS really went out.
    res.json({
      smsSent: delivery === "SENT",
      delivery,
      expiresInSec: defaults.otpTtlSec,
      ...(delivery === "NOT_CONFIGURED" && demoMode ? { demoCode: code } : {}),
    });
  }),
);

authRouter.post(
  "/otp/verify",
  ipLimiter,
  ah(async (req, res) => {
    const body = z
      .object({
        phone: phoneSchema,
        code: z.string().regex(/^\d{6}$/, "The code has 6 digits"),
        name: z.string().trim().min(2).max(80).optional(),
        email: z.string().email().max(120).optional(),
        registerAs: z.enum(["CUSTOMER", "DRIVER"]).default("CUSTOMER"),
      })
      .parse(req.body);

    const otp = await prisma.otpVerification.findFirst({
      where: { phone: body.phone, consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!otp || otp.expiresAt < new Date()) throw badRequest("OTP_EXPIRED", "This code has expired. Please request a new one.");
    if (otp.attempts >= defaults.otpMaxAttempts) throw badRequest("OTP_LOCKED", "Too many wrong attempts. Please request a new code.");

    if (!safeEqualHex(otp.codeHash, hashOtp(body.phone, body.code))) {
      await prisma.otpVerification.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw badRequest("OTP_INVALID", "That code is not correct.");
    }
    // Atomic consume: a code can only ever be used once, even with parallel requests.
    const consumed = await prisma.otpVerification.updateMany({ where: { id: otp.id, consumedAt: null }, data: { consumedAt: new Date() } });
    if (consumed.count !== 1) throw badRequest("OTP_EXPIRED", "This code has already been used.");

    const user = await prisma.$transaction(async (tx) => {
      let u = await tx.user.findUnique({ where: { phone: body.phone } });
      if (!u) {
        u = await tx.user.create({
          data: { phone: body.phone, phoneVerified: true, name: body.name, email: body.email, role: body.registerAs },
        });
      } else if (!u.phoneVerified) {
        u = await tx.user.update({ where: { id: u.id }, data: { phoneVerified: true } });
      }
      if (u.role === "CUSTOMER") await tx.customer.upsert({ where: { userId: u.id }, update: {}, create: { userId: u.id } });
      if (u.role === "DRIVER") await tx.driver.upsert({ where: { userId: u.id }, update: {}, create: { userId: u.id } });
      return u;
    });
    if (user.status !== "ACTIVE") throw new HttpError(403, "ACCOUNT_SUSPENDED", "This account is not active. Please contact support.");

    await sendSession(req, res, user.id, user.role);
  }),
);

authRouter.post(
  "/refresh",
  ah(async (req, res) => {
    const presented = readRefreshToken(req);
    if (!presented) throw unauthorized();
    const { user, accessToken, refreshToken } = await rotateRefreshToken(presented, req.get("user-agent"));
    deliverRefresh(req, res, refreshToken);
    res.json({ accessToken, ...(isMobileClient(req) ? { refreshToken } : {}), user: publicUser(user) });
  }),
);

authRouter.post(
  "/logout",
  ah(async (req, res) => {
    const presented = readRefreshToken(req);
    if (presented) await revokeRefreshToken(presented);
    res.clearCookie(REFRESH_COOKIE, { path: "/api/auth" });
    res.json({ ok: true });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  ah(async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    res.json({ user: publicUser(user) });
  }),
);

// ── helpers ──

function isMobileClient(req: Request) {
  return req.get("x-client") === "mobile";
}

/** Web: refresh token in an httpOnly cookie. Mobile apps: in the body, kept in secure storage. */
function readRefreshToken(req: Request): string | undefined {
  if (isMobileClient(req)) return typeof req.body?.refreshToken === "string" ? req.body.refreshToken : undefined;
  // CSRF defence for the cookie flow: SameSite=strict plus a custom header a cross-site form cannot set.
  if (req.get("x-requested-with") !== "sylhet-ride-web") return undefined;
  return req.cookies?.[REFRESH_COOKIE];
}

function deliverRefresh(req: Request, res: Response, token: string) {
  if (isMobileClient(req)) return; // returned in the JSON body by the caller
  res.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth",
    maxAge: defaults.refreshTokenTtlDays * 86_400_000,
  });
}

async function sendSession(req: Request, res: Response, userId: string, role: "CUSTOMER" | "DRIVER" | "ADMIN") {
  const { token } = await issueRefreshToken(userId, undefined, req.get("user-agent"));
  deliverRefresh(req, res, token);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  res.json({
    accessToken: signAccessToken(userId, role),
    ...(isMobileClient(req) ? { refreshToken: token } : {}),
    user: publicUser(user),
  });
}

function publicUser(u: { id: string; phone: string; name: string | null; email: string | null; role: string; locale: string }) {
  return { id: u.id, phone: u.phone, name: u.name, email: u.email, role: u.role, locale: u.locale };
}
