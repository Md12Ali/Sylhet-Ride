import { fromBengaliDigits } from "./money";

/**
 * Bangladesh National ID (voter ID) number format check.
 * Accepted: 10 digits (smart card), 13 digits (older card) or 17 digits (older card with birth year prefix).
 * This only checks the FORMAT. It does not prove the number is real or belongs to the person —
 * that needs an authorised Election Commission verification service.
 */
export function normaliseNid(input: string): string | null {
  if (typeof input !== "string") return null;
  const digits = fromBengaliDigits(input).replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 10 || digits.length === 13) return digits;
  if (digits.length === 17) {
    const year = Number(digits.slice(0, 4));
    return year >= 1900 && year <= new Date().getFullYear() ? digits : null;
  }
  return null;
}

/** "1234567890" → "••••••7890" */
export function maskNid(nid: string): string {
  return `${"•".repeat(Math.max(0, nid.length - 4))}${nid.slice(-4)}`;
}
