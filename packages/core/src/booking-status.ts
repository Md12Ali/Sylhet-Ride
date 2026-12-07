export const BOOKING_STATUSES = [
  "SCHEDULED", // pre-booked; dispatched to drivers shortly before the pickup time
  "SEARCHING",
  "DRIVER_ASSIGNED",
  "DRIVER_ACCEPTED",
  "DRIVER_ARRIVING",
  "DRIVER_ARRIVED",
  "TRIP_STARTED",
  "TRIP_COMPLETED",
  "CANCELLED",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type Actor = "CUSTOMER" | "DRIVER" | "ADMIN" | "SYSTEM";

export const ACTIVE_STATUSES: readonly BookingStatus[] = [
  "SEARCHING",
  "DRIVER_ASSIGNED",
  "DRIVER_ACCEPTED",
  "DRIVER_ARRIVING",
  "DRIVER_ARRIVED",
  "TRIP_STARTED",
];

export const TERMINAL_STATUSES: readonly BookingStatus[] = ["TRIP_COMPLETED", "CANCELLED"];

/** Statuses in which both parties may see each other's live location. */
export const LOCATION_SHARING_STATUSES: readonly BookingStatus[] = [
  "DRIVER_ACCEPTED",
  "DRIVER_ARRIVING",
  "DRIVER_ARRIVED",
  "TRIP_STARTED",
];

/**
 * Allowed transitions and who may make them.
 * DRIVER_ASSIGNED is used when an admin/dispatcher assigns a driver, who must then accept.
 * When a driver accepts an open request directly, the booking goes SEARCHING → DRIVER_ACCEPTED.
 */
const TRANSITIONS: Record<BookingStatus, Partial<Record<BookingStatus, readonly Actor[]>>> = {
  SCHEDULED: {
    SEARCHING: ["SYSTEM", "ADMIN"], // dispatch window reached
    CANCELLED: ["CUSTOMER", "ADMIN", "SYSTEM"],
  },
  SEARCHING: {
    DRIVER_ASSIGNED: ["ADMIN", "SYSTEM"],
    DRIVER_ACCEPTED: ["DRIVER"],
    CANCELLED: ["CUSTOMER", "ADMIN", "SYSTEM"],
  },
  DRIVER_ASSIGNED: {
    DRIVER_ACCEPTED: ["DRIVER"],
    SEARCHING: ["DRIVER", "SYSTEM", "ADMIN"], // assigned driver declined or timed out
    CANCELLED: ["CUSTOMER", "ADMIN", "SYSTEM"],
  },
  DRIVER_ACCEPTED: {
    DRIVER_ARRIVING: ["DRIVER"],
    DRIVER_ARRIVED: ["DRIVER"],
    CANCELLED: ["CUSTOMER", "DRIVER", "ADMIN"],
  },
  DRIVER_ARRIVING: {
    DRIVER_ARRIVED: ["DRIVER"],
    CANCELLED: ["CUSTOMER", "DRIVER", "ADMIN"],
  },
  DRIVER_ARRIVED: {
    TRIP_STARTED: ["DRIVER"],
    CANCELLED: ["CUSTOMER", "DRIVER", "ADMIN"],
  },
  TRIP_STARTED: {
    TRIP_COMPLETED: ["DRIVER", "ADMIN"],
    CANCELLED: ["ADMIN"], // only an admin can cancel a trip in progress, e.g. after an incident
  },
  TRIP_COMPLETED: {},
  CANCELLED: {},
};

export function canTransition(from: BookingStatus, to: BookingStatus, actor: Actor): boolean {
  return TRANSITIONS[from][to]?.includes(actor) ?? false;
}

export function nextStatuses(from: BookingStatus, actor: Actor): BookingStatus[] {
  return (Object.keys(TRANSITIONS[from]) as BookingStatus[]).filter((to) => canTransition(from, to, actor));
}

export function isActive(status: BookingStatus): boolean {
  return ACTIVE_STATUSES.includes(status);
}
