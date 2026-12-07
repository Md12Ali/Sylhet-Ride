/**
 * All money is held as integer poisha (1 taka = 100 poisha) so that fares,
 * commission and ledger entries never suffer floating-point drift.
 */
export type Poisha = number;

export const POISHA_PER_TAKA = 100;

const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function assertPoisha(value: number, field = "amount"): asserts value is Poisha {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field} must be a non-negative whole number of poisha`);
  }
}

export function takaToPoisha(taka: number): Poisha {
  if (!Number.isFinite(taka) || taka < 0) throw new RangeError("taka must be a non-negative number");
  return Math.round(taka * POISHA_PER_TAKA);
}

/** Integer division rounding half away from zero (inputs are non-negative). */
export function divRoundHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) throw new RangeError("denominator must be positive");
  return Math.floor((numerator * 2 + denominator) / (denominator * 2));
}

/** Rounds to the nearest multiple of `step` poisha (half up). step=100 → nearest taka. */
export function roundToStep(amount: Poisha, step: number): Poisha {
  if (step <= 1) return amount;
  return divRoundHalfUp(amount, step) * step;
}

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]!);
}

export function fromBengaliDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
}

export type Locale = "en" | "bn";

/** Formats poisha as BDT, e.g. 10000 → "৳100" (en) or "৳১০০" (bn). Shows poisha only when non-zero. */
export function formatBDT(amount: Poisha, locale: Locale = "en"): string {
  assertPoisha(amount);
  const taka = Math.floor(amount / POISHA_PER_TAKA);
  const rest = amount % POISHA_PER_TAKA;
  const takaStr = taka.toLocaleString("en-IN");
  const text = rest === 0 ? takaStr : `${takaStr}.${String(rest).padStart(2, "0")}`;
  return `৳${locale === "bn" ? toBengaliDigits(text) : text}`;
}
