import { assertPoisha, divRoundHalfUp, roundToStep, type Poisha } from "./money";

/**
 * Fare rules are always supplied by an admin-controlled configuration.
 * Nothing in this file is an official Sylhet CNG rate.
 */
export interface AdditionalCharge {
  code: string;
  label: string;
  amountPoisha: Poisha;
}

export interface FareConfig {
  baseFarePoisha: Poisha;
  perKmPoisha: Poisha;
  minimumFarePoisha: Poisha;
  /** Kilometres already covered by the base fare. */
  includedKm: number;
  /** Charged per started minute after the free allowance, only if enabled by admin. */
  waitingChargeEnabled: boolean;
  waitingPerMinutePoisha: Poisha;
  freeWaitingMinutes: number;
  /** Rounding step for the final fare; 100 = nearest whole taka. */
  roundingStepPoisha: number;
  additionalCharges: AdditionalCharge[];
}

export interface FareInput {
  /** Road route distance from the routing provider (never straight-line). */
  routeDistanceMeters: number;
  waitingMinutes?: number;
}

export type FareLineCode = "BASE" | "DISTANCE" | "WAITING" | "MINIMUM_TOP_UP" | "ROUNDING" | string;

export interface FareLine {
  code: FareLineCode;
  label: string;
  amountPoisha: number; // may be negative for rounding down
}

export interface FareBreakdown {
  lines: FareLine[];
  totalPoisha: Poisha;
  chargeableKm: number;
}

/**
 * Example settings for DEMO mode only. They are NOT official fares.
 * They reproduce the brief's demonstration: 3 km → ৳100.
 */
export const DEMO_FARE_CONFIG: FareConfig = {
  baseFarePoisha: 4000,
  perKmPoisha: 2000,
  minimumFarePoisha: 6000,
  includedKm: 0,
  waitingChargeEnabled: false,
  waitingPerMinutePoisha: 0,
  freeWaitingMinutes: 0,
  roundingStepPoisha: 100,
  additionalCharges: [],
};

export function validateFareConfig(c: FareConfig): void {
  assertPoisha(c.baseFarePoisha, "baseFarePoisha");
  assertPoisha(c.perKmPoisha, "perKmPoisha");
  assertPoisha(c.minimumFarePoisha, "minimumFarePoisha");
  assertPoisha(c.waitingPerMinutePoisha, "waitingPerMinutePoisha");
  if (!(c.includedKm >= 0)) throw new RangeError("includedKm must be ≥ 0");
  if (!Number.isInteger(c.freeWaitingMinutes) || c.freeWaitingMinutes < 0) throw new RangeError("freeWaitingMinutes must be a whole number ≥ 0");
  if (!Number.isInteger(c.roundingStepPoisha) || c.roundingStepPoisha < 1) throw new RangeError("roundingStepPoisha must be ≥ 1");
  for (const ch of c.additionalCharges) assertPoisha(ch.amountPoisha, `charge ${ch.code}`);
}

export function calculateFare(input: FareInput, config: FareConfig): FareBreakdown {
  validateFareConfig(config);
  const meters = input.routeDistanceMeters;
  if (!Number.isFinite(meters) || meters < 0) throw new RangeError("routeDistanceMeters must be ≥ 0");
  const waiting = input.waitingMinutes ?? 0;
  if (!Number.isFinite(waiting) || waiting < 0) throw new RangeError("waitingMinutes must be ≥ 0");

  const lines: FareLine[] = [{ code: "BASE", label: "Base fare", amountPoisha: config.baseFarePoisha }];

  const chargeableMeters = Math.max(0, Math.round(meters) - Math.round(config.includedKm * 1000));
  // Each line is rounded to the rounding step (normally whole taka) so customers see clean amounts
  // and the breakdown always adds up exactly to the total.
  const distanceCost = roundToStep(divRoundHalfUp(chargeableMeters * config.perKmPoisha, 1000), config.roundingStepPoisha);
  if (distanceCost > 0) lines.push({ code: "DISTANCE", label: "Distance", amountPoisha: distanceCost });

  if (config.waitingChargeEnabled) {
    const billable = Math.max(0, Math.ceil(waiting) - config.freeWaitingMinutes);
    if (billable > 0) lines.push({ code: "WAITING", label: "Waiting time", amountPoisha: billable * config.waitingPerMinutePoisha });
  }

  for (const ch of config.additionalCharges) {
    if (ch.amountPoisha > 0) lines.push({ code: ch.code, label: ch.label, amountPoisha: ch.amountPoisha });
  }

  let subtotal = lines.reduce((s, l) => s + l.amountPoisha, 0);
  if (subtotal < config.minimumFarePoisha) {
    lines.push({ code: "MINIMUM_TOP_UP", label: "Minimum fare adjustment", amountPoisha: config.minimumFarePoisha - subtotal });
    subtotal = config.minimumFarePoisha;
  }

  const rounded = roundToStep(subtotal, config.roundingStepPoisha);
  if (rounded !== subtotal) lines.push({ code: "ROUNDING", label: "Rounding", amountPoisha: rounded - subtotal });

  return { lines, totalPoisha: rounded, chargeableKm: chargeableMeters / 1000 };
}
