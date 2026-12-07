import type { FareConfig } from "./fare";

export const VEHICLE_TYPES = ["CNG", "MOTORCYCLE", "NOAH", "HIACE"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

/** Where a vehicle type may take passengers. Pickup is always inside the operating area (Sylhet District). */
export type Coverage = "DISTRICT" | "NATIONWIDE";

export interface VehicleInfo {
  type: VehicleType;
  en: string;
  bn: string;
  seats: number;
  /** Coverage for ride-now trips. */
  coverage: Coverage;
  /** Coverage for pre-booked trips. */
  scheduledCoverage: Coverage;
  /** Customer must have a verified phone AND a voter ID (NID) on file to book. */
  requiresCustomerNid: boolean;
  descriptionEn: string;
  descriptionBn: string;
}

export const VEHICLES: Record<VehicleType, VehicleInfo> = {
  CNG: {
    type: "CNG", en: "CNG", bn: "সিএনজি", seats: 3, coverage: "DISTRICT",
    // CNG auto-rickshaws are banned from national highways, so even pre-booked CNG trips stay in the district.
    scheduledCoverage: "DISTRICT", requiresCustomerNid: false,
    descriptionEn: "Auto-rickshaw for trips within Sylhet District", descriptionBn: "সিলেট জেলার ভেতরে যাতায়াতের অটোরিকশা",
  },
  MOTORCYCLE: {
    type: "MOTORCYCLE", en: "Motorcycle", bn: "মোটরসাইকেল", seats: 1, coverage: "DISTRICT",
    scheduledCoverage: "NATIONWIDE", requiresCustomerNid: false,
    descriptionEn: "Fastest for one person, within Sylhet District", descriptionBn: "একজনের জন্য সবচেয়ে দ্রুত, সিলেট জেলার ভেতরে",
  },
  NOAH: {
    type: "NOAH", en: "Noah", bn: "নোয়া", seats: 7, coverage: "NATIONWIDE", scheduledCoverage: "NATIONWIDE", requiresCustomerNid: true,
    descriptionEn: "Microbus for families — anywhere in Bangladesh", descriptionBn: "পরিবারের জন্য মাইক্রোবাস — বাংলাদেশের যেকোনো জায়গায়",
  },
  HIACE: {
    type: "HIACE", en: "Hiace", bn: "হায়েস", seats: 11, coverage: "NATIONWIDE", scheduledCoverage: "NATIONWIDE", requiresCustomerNid: true,
    descriptionEn: "Large microbus for groups — anywhere in Bangladesh", descriptionBn: "দলের জন্য বড় মাইক্রোবাস — বাংলাদেশের যেকোনো জায়গায়",
  },
};

export function isVehicleType(v: unknown): v is VehicleType {
  return typeof v === "string" && (VEHICLE_TYPES as readonly string[]).includes(v);
}

const base = { includedKm: 0, waitingChargeEnabled: false, waitingPerMinutePoisha: 0, freeWaitingMinutes: 0, roundingStepPoisha: 100, additionalCharges: [] };

/**
 * DEMO fares per vehicle type — examples only, NOT official or market rates.
 * Real rates are set by an admin (with a legal reference) before launch.
 * CNG reproduces the brief's example: 3 km → ৳100.
 */
export const DEMO_FARES: Record<VehicleType, FareConfig> = {
  CNG: { ...base, baseFarePoisha: 4000, perKmPoisha: 2000, minimumFarePoisha: 6000 },
  MOTORCYCLE: { ...base, baseFarePoisha: 3000, perKmPoisha: 1500, minimumFarePoisha: 5000 },
  NOAH: { ...base, baseFarePoisha: 30000, perKmPoisha: 3500, minimumFarePoisha: 80000, roundingStepPoisha: 1000 },
  HIACE: { ...base, baseFarePoisha: 50000, perKmPoisha: 4500, minimumFarePoisha: 120000, roundingStepPoisha: 1000 },
};

export function coverageFor(type: VehicleType, scheduled: boolean): Coverage {
  return scheduled ? VEHICLES[type].scheduledCoverage : VEHICLES[type].coverage;
}
