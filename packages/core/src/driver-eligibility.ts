export type DriverStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "MORE_INFO_REQUIRED"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";

export interface EligibilityInput {
  status: DriverStatus;
  isOnline: boolean;
  /** Required documents with their expiry; null expiry = no expiry recorded. */
  documents: { type: string; verified: boolean; expiresAt: Date | null }[];
  requiredDocumentTypes: readonly string[];
  hasActiveTrip: boolean;
  now?: Date;
}

export type IneligibleReason =
  | "NOT_APPROVED"
  | "OFFLINE"
  | "ON_ACTIVE_TRIP"
  | { missing: string }
  | { expired: string }
  | { unverified: string };

/** A driver may receive ride requests only when every check passes. */
export function checkDriverEligibility(input: EligibilityInput): { eligible: boolean; reasons: IneligibleReason[] } {
  const now = input.now ?? new Date();
  const reasons: IneligibleReason[] = [];
  if (input.status !== "APPROVED") reasons.push("NOT_APPROVED");
  if (!input.isOnline) reasons.push("OFFLINE");
  if (input.hasActiveTrip) reasons.push("ON_ACTIVE_TRIP");
  for (const type of input.requiredDocumentTypes) {
    const doc = input.documents.find((d) => d.type === type);
    if (!doc) reasons.push({ missing: type });
    else if (!doc.verified) reasons.push({ unverified: type });
    else if (doc.expiresAt && doc.expiresAt.getTime() <= now.getTime()) reasons.push({ expired: type });
  }
  return { eligible: reasons.length === 0, reasons };
}

/** Documents expiring within `days` — used for driver expiry alerts. */
export function documentsExpiringSoon<T extends { expiresAt: Date | null }>(docs: T[], days: number, now = new Date()): T[] {
  const limit = now.getTime() + days * 86_400_000;
  return docs.filter((d) => d.expiresAt && d.expiresAt.getTime() > now.getTime() && d.expiresAt.getTime() <= limit);
}
