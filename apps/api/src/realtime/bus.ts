import type { Server } from "socket.io";

/**
 * Thin event bus so services can push real-time events without importing the socket server.
 * Rooms: "user:<userId>" (private to that user), "booking:<bookingId>" (customer + assigned driver only).
 */
let io: Server | null = null;

export function attachIo(server: Server) {
  io = server;
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToUsers(userIds: string[], event: string, payload: unknown) {
  if (!io || userIds.length === 0) return;
  io.to(userIds.map((id) => `user:${id}`)).emit(event, payload);
}

export function emitToBooking(bookingId: string, event: string, payload: unknown) {
  io?.to(`booking:${bookingId}`).emit(event, payload);
}

/** Removes every socket from a booking room, e.g. when the trip ends and location sharing must stop. */
export function closeBookingRoom(bookingId: string) {
  io?.in(`booking:${bookingId}`).socketsLeave(`booking:${bookingId}`);
}
