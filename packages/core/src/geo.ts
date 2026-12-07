export interface LatLng {
  lat: number;
  lng: number;
}

export function isValidLatLng(p: unknown): p is LatLng {
  if (!p || typeof p !== "object") return false;
  const { lat, lng } = p as Record<string, unknown>;
  return typeof lat === "number" && typeof lng === "number" && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/** Great-circle distance. Used ONLY for driver matching radius, never for fares. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Simple polygon test (ray casting) for operating-area checks. Polygon is [lng, lat] pairs as in GeoJSON. */
export function pointInPolygon(p: LatLng, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Throttle rule for driver location updates: accept an update only if enough time
 * has passed OR the driver moved far enough. Controls server, database and map costs.
 */
export function shouldAcceptLocationUpdate(
  last: { at: number; point: LatLng } | null,
  next: { at: number; point: LatLng },
  opts: { minIntervalMs: number; minDistanceMeters: number },
): boolean {
  if (!last) return true;
  const elapsed = next.at - last.at;
  if (elapsed < 1000) return false; // hard floor: never more than 1 update per second
  return elapsed >= opts.minIntervalMs || haversineMeters(last.point, next.point) >= opts.minDistanceMeters;
}
