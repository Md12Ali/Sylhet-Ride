import { fromBengaliDigits } from "./money";

/**
 * Bangladesh mobile numbers: 11 national digits "01[3-9]XXXXXXXX".
 * Stored everywhere in one normalised E.164 form: "+8801XXXXXXXXX".
 */
const NATIONAL_PATTERN = /^01[3-9]\d{8}$/;

export function normaliseBdMobile(input: string): string | null {
  if (typeof input !== "string") return null;
  let digits = fromBengaliDigits(input.trim()).replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.startsWith("00880")) digits = digits.slice(4); // "008801..." -> "01..."
  else if (digits.startsWith("880")) digits = digits.slice(2); // "8801..." -> "01..."
  // The form already shows "+880", so people type the 10 digits after it ("1712345678").
  else if (/^1[3-9]\d{8}$/.test(digits)) digits = `0${digits}`;
  // "+880" box plus a leading 0 typed out of habit ("01712345678") is handled by NATIONAL_PATTERN.
  if (!NATIONAL_PATTERN.test(digits)) return null;
  return `+88${digits}`;
}

export function isValidBdMobile(input: string): boolean {
  return normaliseBdMobile(input) !== null;
}

/** "+8801712345678" -> "017•••••678" for display in lists and logs. */
export function maskBdMobile(e164: string): string {
  const national = e164.replace(/^\+88/, "");
  if (national.length !== 11) return "•••";
  return `${national.slice(0, 3)}•••••${national.slice(8)}`;
}
