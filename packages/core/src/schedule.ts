/**
 * Pre-booking (scheduled rides). All times are absolute instants; the UI shows and
 * collects them in Bangladesh time (Asia/Dhaka, UTC+6, no daylight saving).
 */
export const DHAKA_OFFSET_MINUTES = 6 * 60;

export interface ScheduleRules {
  /** Earliest pickup: this many minutes from now. */
  minLeadMinutes: number;
  /** Latest pickup: this many days ahead. */
  maxDaysAhead: number;
}

export const DEFAULT_SCHEDULE_RULES: ScheduleRules = { minLeadMinutes: 30, maxDaysAhead: 30 };

export type ScheduleError = "TOO_SOON" | "TOO_FAR" | "INVALID";

export function validateScheduledTime(when: Date, now: Date, rules: ScheduleRules = DEFAULT_SCHEDULE_RULES): ScheduleError | null {
  const t = when.getTime();
  if (!Number.isFinite(t)) return "INVALID";
  if (t < now.getTime() + rules.minLeadMinutes * 60_000) return "TOO_SOON";
  if (t > now.getTime() + rules.maxDaysAhead * 86_400_000) return "TOO_FAR";
  return null;
}

/** How long before pickup a pre-booked ride is sent to drivers. Long trips are dispatched earlier. */
export function dispatchLeadMinutes(isIntercity: boolean): number {
  return isIntercity ? 60 : 20;
}

/** "2026-12-24T07:30" typed in Bangladesh time → absolute Date. */
export function dhakaLocalToDate(local: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as number[];
  const utc = Date.UTC(y!, mo! - 1, d!, h!, mi!) - DHAKA_OFFSET_MINUTES * 60_000;
  const date = new Date(utc);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Absolute Date → "2026-12-24T07:30" in Bangladesh time (for datetime-local inputs). */
export function dateToDhakaLocal(date: Date): string {
  const d = new Date(date.getTime() + DHAKA_OFFSET_MINUTES * 60_000);
  return d.toISOString().slice(0, 16);
}
