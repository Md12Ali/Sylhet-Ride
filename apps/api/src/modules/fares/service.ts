import type { FareConfiguration, Prisma, VehicleType } from "@prisma/client";
import { calculateFare, coverageFor, pointInPolygon, VEHICLE_TYPES, VEHICLES, type FareConfig, type LatLng } from "@sylhet-ride/core";
import { districtOf } from "@sylhet-ride/core/bangladesh";
import { defaults } from "../../config.js";
import { prisma } from "../../lib/prisma.js";
import { HttpError } from "../../lib/errors.js";
import { getRoute } from "../maps/routing.js";

export function toCoreConfig(row: FareConfiguration): FareConfig {
  return {
    baseFarePoisha: row.baseFarePoisha,
    perKmPoisha: row.perKmPoisha,
    minimumFarePoisha: row.minimumFarePoisha,
    includedKm: Number(row.includedKm),
    waitingChargeEnabled: row.waitingChargeEnabled,
    waitingPerMinutePoisha: row.waitingPerMinutePoisha,
    freeWaitingMinutes: row.freeWaitingMinutes,
    roundingStepPoisha: row.roundingStepPoisha,
    additionalCharges: (row.additionalCharges as unknown as FareConfig["additionalCharges"]) ?? [],
  };
}

/** Returns the active operating area containing the point, or null if outside the service area. */
export async function findOperatingArea(p: LatLng) {
  const areas = await prisma.operatingArea.findMany({ where: { isActive: true } });
  return areas.find((a) => pointInPolygon(p, a.polygon as [number, number][])) ?? null;
}

/** Area-specific config for this vehicle type, else the default (area = null) for the type, else null. */
export async function findActiveFareConfig(operatingAreaId: string | null, vehicleType: VehicleType) {
  return (
    (operatingAreaId && (await prisma.fareConfiguration.findFirst({ where: { operatingAreaId, vehicleType, isActive: true } }))) ||
    (await prisma.fareConfiguration.findFirst({ where: { operatingAreaId: null, vehicleType, isActive: true } }))
  );
}

export async function getActiveFareConfig(operatingAreaId: string | null, vehicleType: VehicleType) {
  const cfg = await findActiveFareConfig(operatingAreaId, vehicleType);
  if (!cfg) throw new HttpError(503, "FARES_NOT_CONFIGURED", "Fares for this vehicle have not been set up yet.");
  return cfg;
}

export type UnavailableReason = "OUTSIDE_COVERAGE" | "NOT_CONFIGURED";

/**
 * One route lookup, then a fare for every vehicle type, so the customer can compare.
 * - Pickup must be inside an active operating area (Sylhet District).
 * - CNG / Motorcycle: destination must also be inside the operating area.
 * - Noah / Hiace: destination can be anywhere in Bangladesh.
 * Each available option is stored as its own single-use estimate.
 */
export async function createEstimates(params: { pickup: LatLng & { address?: string }; dropoff: LatLng & { address?: string }; userId?: string; scheduled?: boolean }) {
  const scheduled = params.scheduled === true;
  const area = await findOperatingArea(params.pickup);
  if (!area) throw new HttpError(422, "OUTSIDE_SERVICE_AREA", "Pickup must be inside Sylhet District.");

  const dropDistrict = districtOf(params.dropoff);
  if (!dropDistrict) throw new HttpError(422, "OUTSIDE_BANGLADESH", "Destination must be inside Bangladesh.");
  const dropInArea = (await findOperatingArea(params.dropoff)) !== null;

  const route = await getRoute(params.pickup, params.dropoff);
  if (route.distanceMeters < 100) throw new HttpError(422, "TOO_SHORT", "Pickup and destination are too close together.");

  const expiresAt = new Date(Date.now() + defaults.fareEstimateTtlSec * 1000);
  const options = [];
  for (const type of VEHICLE_TYPES) {
    const info = VEHICLES[type];
    // Pre-booked motorcycles may go anywhere in Bangladesh; CNG never leaves the district (highway ban).
    if (coverageFor(type, scheduled) === "DISTRICT" && !dropInArea) {
      options.push({ vehicleType: type, available: false as const, reason: "OUTSIDE_COVERAGE" as UnavailableReason });
      continue;
    }
    const cfg = await findActiveFareConfig(area.id, type);
    if (!cfg) {
      options.push({ vehicleType: type, available: false as const, reason: "NOT_CONFIGURED" as UnavailableReason });
      continue;
    }
    const fare = calculateFare({ routeDistanceMeters: route.distanceMeters }, toCoreConfig(cfg));
    const row = await prisma.fareEstimate.create({
      data: {
        fareConfigurationId: cfg.id,
        vehicleType: type,
        dropoffDistrict: dropDistrict.en,
        forScheduled: scheduled,
        userId: params.userId,
        pickupLat: params.pickup.lat,
        pickupLng: params.pickup.lng,
        pickupAddress: params.pickup.address?.slice(0, 300),
        dropoffLat: params.dropoff.lat,
        dropoffLng: params.dropoff.lng,
        dropoffAddress: params.dropoff.address?.slice(0, 300),
        routeDistanceMeters: route.distanceMeters,
        routeDurationSec: route.durationSec,
        routeProvider: route.provider,
        routePolyline: route.polyline,
        breakdown: fare.lines as unknown as Prisma.InputJsonValue,
        totalPoisha: fare.totalPoisha,
        expiresAt,
      },
    });
    options.push({
      vehicleType: type,
      available: true as const,
      estimateId: row.id,
      fare: { totalPoisha: fare.totalPoisha, lines: fare.lines },
      isDemoFare: cfg.isDemo,
      requiresCustomerNid: info.requiresCustomerNid,
    });
  }

  return {
    operatingArea: { id: area.id, name: area.name, nameBn: area.nameBn },
    distanceMeters: route.distanceMeters,
    durationSec: route.durationSec,
    polyline: route.polyline,
    dropoffDistrict: { en: dropDistrict.en, bn: dropDistrict.bn, division: dropDistrict.division },
    isIntercity: !dropInArea,
    scheduled,
    options,
    expiresAt,
  };
}
