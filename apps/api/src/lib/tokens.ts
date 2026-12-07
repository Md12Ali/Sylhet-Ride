import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { Role } from "@prisma/client";
import { config, defaults } from "../config.js";
import { prisma } from "./prisma.js";
import { randomToken, sha256 } from "./crypto.js";
import { unauthorized } from "./errors.js";

export interface AccessClaims {
  sub: string;
  role: Role;
}

export function signAccessToken(userId: string, role: Role): string {
  return jwt.sign({ role } satisfies Omit<AccessClaims, "sub">, config.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: defaults.accessTokenTtlSec,
    issuer: "sylhet-ride",
    audience: "sylhet-ride-api",
  });
}

export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, config.JWT_ACCESS_SECRET, { issuer: "sylhet-ride", audience: "sylhet-ride-api" });
  if (typeof payload === "string" || !payload.sub) throw unauthorized();
  return { sub: payload.sub, role: (payload as { role: Role }).role };
}

/** Refresh tokens are opaque random strings; only their hash is stored. */
export async function issueRefreshToken(userId: string, familyId = randomUUID(), userAgent?: string) {
  const token = randomToken(48);
  const row = await prisma.refreshToken.create({
    data: {
      userId,
      familyId,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + defaults.refreshTokenTtlDays * 86_400_000),
      userAgent: userAgent?.slice(0, 200),
    },
  });
  return { token, id: row.id };
}

/**
 * Rotation: each refresh token works once. Presenting an already-used token means it was
 * stolen or replayed, so the whole family (every session descended from that login) is revoked.
 */
export async function rotateRefreshToken(presented: string, userAgent?: string) {
  const existing = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(presented) }, include: { user: true } });
  if (!existing) throw unauthorized("Session expired. Please log in again.");

  if (existing.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { familyId: existing.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
    throw unauthorized("Session expired. Please log in again.");
  }
  if (existing.expiresAt < new Date() || existing.user.status !== "ACTIVE") throw unauthorized("Session expired. Please log in again.");

  // Atomic claim: only one concurrent refresh can win.
  const claimed = await prisma.refreshToken.updateMany({ where: { id: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (claimed.count !== 1) throw unauthorized("Session expired. Please log in again.");

  const next = await issueRefreshToken(existing.userId, existing.familyId, userAgent);
  await prisma.refreshToken.update({ where: { id: existing.id }, data: { replacedBy: next.id } });
  return { user: existing.user, refreshToken: next.token, accessToken: signAccessToken(existing.userId, existing.user.role) };
}

export async function revokeRefreshToken(presented: string) {
  await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(presented), revokedAt: null }, data: { revokedAt: new Date() } });
}
