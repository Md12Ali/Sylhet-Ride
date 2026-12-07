import type { RequestHandler } from "express";
import type { Role } from "@prisma/client";
import { verifyAccessToken } from "../lib/tokens.js";
import { forbidden, unauthorized } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: { userId: string; role: Role; permissions?: string[] };
    }
  }
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) return next(unauthorized());
  try {
    const claims = verifyAccessToken(token);
    req.auth = { userId: claims.sub, role: claims.role };
    next();
  } catch {
    next(unauthorized("Session expired. Please log in again."));
  }
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.auth) return next(unauthorized());
    if (!roles.includes(req.auth.role)) return next(forbidden());
    next();
  };

/**
 * Admin permission check, read from the database on every request so that
 * removing an admin's role takes effect immediately rather than at token expiry.
 */
export const requirePermission =
  (permission: string): RequestHandler =>
  async (req, _res, next) => {
    try {
      if (!req.auth || req.auth.role !== "ADMIN") return next(forbidden());
      const admin = await prisma.adminUser.findUnique({ where: { userId: req.auth.userId }, include: { role: true, user: true } });
      if (!admin || !admin.isActive || admin.user.status !== "ACTIVE") return next(forbidden());
      const perms = admin.role.permissions;
      if (!perms.includes("*") && !perms.includes(permission)) return next(forbidden());
      req.auth.permissions = perms;
      next();
    } catch (e) {
      next(e);
    }
  };
