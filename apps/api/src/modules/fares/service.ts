import type { FareConfiguration, Prisma } from "@prisma/client";
import { calculateFare, pointInPolygon, type FareConfig, type LatLng } from "@sylhet-ride/core";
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

export async function getActiveFareConfig(operatingAreaId: string | null) {
  const cfg =
    (operatingAreaId && (await prisma.fareConfiguration.findFirst({ where: { operatingAreaId, isActive: true } }))) ||
    (await prisma.fareConfiguration.findFirst({ where: { operatingAreaId: null, isActive: true } }));
  if (!cfg) throw new HttpError(503, "FARES_NOT_CONFIGURED", "Fares have not been set up yet.");
  return cfg;
}

export async function createEstimate(params: {
  pickup: LatLng & { address?: string };
  dropoff: LatLng & { address?: string };
  userId?: string;
}) {
  const area = await findOperatingArea(params.pickup);
  if (!area) throw new HttpError(422, "OUTSIDE_SERVICE_AREA", "Pickup is outside our current service area.");
  const dropArea = await findOperatingArea(params.dropoff);
  if (!dropArea) throw new HttpError(422, "OUTSIDE_SERVICE_AREA", "Destination is outside our current service area.");

  const route = await getRoute(params.pickup, params.dropoff);
  if (route.distanceMeters < 100) throw new HttpError(422, "TOO_SHORT", "Pickup and destination are too close together.");

  const cfgRow = await getActiveFareConfig(area.id);
  const fare = calculateFare({ routeDistanceMeters: route.distanceMeters }, toCoreConfig(cfgRow));

  const estimate = await prisma.fareEstimate.create({
    data: {
      fareConfigurationId: cfgRow.id,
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
      expiresAt: new Date(Date.now() + defaults.fareEstimateTtlSec * 1000),
    },
  });

  return {
    estimateId: estimate.id,
    operatingArea: { id: area.id, name: area.name, nameBn: area.nameBn },
    distanceMeters: route.distanceMeters,
    durationSec: route.durationSec,
    polyline: route.polyline,
    fare: { totalPoisha: fare.totalPoisha, lines: fare.lines },
    isDemoFare: cfgRow.isDemo,
    expiresAt: estimate.expiresAt,
  };
}
