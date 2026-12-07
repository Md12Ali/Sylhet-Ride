import type { LatLng } from "@sylhet-ride/core";
import { config } from "../../config.js";
import { HttpError } from "../../lib/errors.js";

export interface RouteResult {
  distanceMeters: number;
  durationSec: number;
  polyline: string | null; // encoded polyline (precision 5)
  provider: "osrm" | "google";
}

/**
 * Road-network routing, done on the SERVER so the fare can never be based on a
 * distance the client made up. Swap providers with ROUTING_PROVIDER.
 *
 * - osrm: OpenStreetMap routing. The public demo server is fine for development only;
 *   self-host OSRM with the Bangladesh extract for production (see docs/ARCHITECTURE.md).
 * - google: Google Maps Routes API (billed per request).
 */
export async function getRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
  try {
    return config.ROUTING_PROVIDER === "google" ? await googleRoute(from, to) : await osrmRoute(from, to);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(503, "ROUTING_UNAVAILABLE", "We couldn't calculate the route right now. Please try again.");
  }
}

async function osrmRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
  const coords = `${from.lng},${from.lat};${to.lng},${to.lat}`;
  const url = `${config.OSRM_URL}/route/v1/driving/${coords}?overview=simplified&geometries=polyline&alternatives=false`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`OSRM ${res.status}`);
  const data = (await res.json()) as { code: string; routes?: { distance: number; duration: number; geometry: string }[] };
  const r = data.routes?.[0];
  if (data.code !== "Ok" || !r) throw new HttpError(422, "NO_ROUTE", "No road route was found between these points.");
  return { distanceMeters: Math.round(r.distance), durationSec: Math.round(r.duration), polyline: r.geometry, provider: "osrm" };
}

async function googleRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
  if (!config.GOOGLE_MAPS_SERVER_KEY) throw new Error("GOOGLE_MAPS_SERVER_KEY not set");
  const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": config.GOOGLE_MAPS_SERVER_KEY,
      "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
      destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
      travelMode: "DRIVE",
      regionCode: "BD",
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google Routes ${res.status}`);
  const data = (await res.json()) as { routes?: { distanceMeters: number; duration: string; polyline?: { encodedPolyline: string } }[] };
  const r = data.routes?.[0];
  if (!r) throw new HttpError(422, "NO_ROUTE", "No road route was found between these points.");
  return {
    distanceMeters: r.distanceMeters,
    durationSec: Number.parseInt(r.duration, 10) || 0,
    polyline: r.polyline?.encodedPolyline ?? null,
    provider: "google",
  };
}
