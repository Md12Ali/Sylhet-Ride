import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { config } from "../config.js";
import { prisma } from "../lib/prisma.js";
import { verifyAccessToken } from "../lib/tokens.js";
import { attachIo } from "./bus.js";

/**
 * Socket.IO is used for push only (offers, status updates, driver location).
 * Every state change still goes through the REST API, so a dropped socket never loses data —
 * clients just re-fetch on reconnect (important on weak mobile networks).
 */
export function startRealtime(httpServer: HttpServer) {
  const io = new Server(httpServer, {
    cors: { origin: config.WEB_ORIGIN, credentials: true },
    pingInterval: 20_000,
    pingTimeout: 25_000,
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60_000 },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== "string") return next(new Error("unauthorized"));
    try {
      const claims = verifyAccessToken(token);
      socket.data.userId = claims.sub;
      socket.data.role = claims.role;
      next();
    } catch {
      next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket) => {
    const userId: string = socket.data.userId;
    socket.join(`user:${userId}`);

    /** Join a booking's live room — only the customer and assigned driver, only while active. */
    socket.on("booking:watch", async (bookingId: unknown, ack?: (r: { ok: boolean }) => void) => {
      if (typeof bookingId !== "string" || bookingId.length > 40) return ack?.({ ok: false });
      const b = await prisma.booking.findUnique({
        where: { id: bookingId },
        select: { status: true, customer: { select: { userId: true } }, driver: { select: { userId: true } } },
      });
      const isParticipant = b && (b.customer.userId === userId || b.driver?.userId === userId);
      const isLive = b && ["SEARCHING", "DRIVER_ASSIGNED", "DRIVER_ACCEPTED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(b.status);
      if (!isParticipant || !isLive) return ack?.({ ok: false });
      socket.join(`booking:${bookingId}`);
      ack?.({ ok: true });
    });

    socket.on("booking:unwatch", (bookingId: unknown) => {
      if (typeof bookingId === "string") socket.leave(`booking:${bookingId}`);
    });
  });

  attachIo(io);
  return io;
}
