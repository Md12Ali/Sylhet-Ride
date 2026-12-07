import { assertPoisha, divRoundHalfUp, type Poisha } from "./money";

/** Commission rate in basis points: 1000 bps = 10%. Always admin-configured. */
export const DEMO_COMMISSION_BPS = 1000;

export interface CommissionSplit {
  grossPoisha: Poisha;
  commissionPoisha: Poisha;
  driverEarningPoisha: Poisha;
  rateBps: number;
}

export function splitCommission(grossPoisha: Poisha, rateBps: number): CommissionSplit {
  assertPoisha(grossPoisha, "grossPoisha");
  if (!Number.isInteger(rateBps) || rateBps < 0 || rateBps > 10000) {
    throw new RangeError("rateBps must be a whole number between 0 and 10000");
  }
  const commissionPoisha = divRoundHalfUp(grossPoisha * rateBps, 10000);
  return { grossPoisha, commissionPoisha, driverEarningPoisha: grossPoisha - commissionPoisha, rateBps };
}

/** CASH is paid to the driver; every other method is collected online into the platform's merchant account. */
export type PaymentMethod = "CASH" | "BKASH" | "SSLCOMMERZ";

/**
 * Who owes whom after a completed ride.
 * - CASH: the driver holds the whole fare, so the driver owes the platform its commission.
 *   Nothing is recorded as "received" until the driver actually settles it.
 * - BKASH / SSLCOMMERZ (Nagad, Rocket, cards…): the platform's merchant account holds the fare, so the platform owes the driver
 *   their earning, paid through an approved settlement/payout process.
 */
export function settlementDirection(method: PaymentMethod, split: CommissionSplit) {
  return method === "CASH"
    ? { driverOwesPlatformPoisha: split.commissionPoisha, platformOwesDriverPoisha: 0 }
    : { driverOwesPlatformPoisha: 0, platformOwesDriverPoisha: split.driverEarningPoisha };
}
