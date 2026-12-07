import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { BD_DISTRICT_HQS, haversineMeters, isInSylhetDistrict, searchGazetteer, SYLHET_DISTRICT_BBOX, SYLHET_GAZETTEER, type GazetteerPlace } from "@sylhet-ride/core";
import { BD_BBOX, districtOf } from "@sylhet-ride/core/bangladesh";
import { config } from "../../config.js";
import { ah } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

/**
 * Place search for Sylhet District.
 *  1. Built-in gazetteer: landmarks, 13 upazilas and union parishads (instant, works offline).
 *  2. Live OpenStreetMap search (Photon) for every village, bazaar, mosque, school or street,
 *     restricted to the district boundary.
 * The public Photon server is fine for a demo; self-host Photon with the Bangladesh extract for production.
 */
export const placesRouter = Router();

export interface PlaceResult {
  id: string;
  name: string;
  context: string | null;
  lat: number;
  lng: number;
  kind: string;
  source: "gazetteer" | "osm";
}

const limiter = rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-7", legacyHeaders: false });

// Small in-memory cache: repeated searches don't hit the geocoder again.
const cache = new Map<string, { at: number; value: PlaceResult[] }>();
const CACHE_TTL = 24 * 3600_000;
function cached(key: string): PlaceResult[] | null {
  const hit = cache.get(key);
  if (!hit || Date.now() - hit.at > CACHE_TTL) return null;
  return hit.value;
}
function store(key: string, value: PlaceResult[]) {
  if (cache.size > 3000) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), value });
}

function fromGazetteer(p: GazetteerPlace, lang: "en" | "bn"): PlaceResult {
  const upazila = lang === "bn" ? p.upazilaBn : p.upazila;
  const kindLabel = p.kind === "upazila" ? (lang === "bn" ? "উপজেলা" : "Upazila") : p.kind === "union" ? (lang === "bn" ? "ইউনিয়ন" : "Union") : null;
  return {
    id: `g:${p.id}`,
    name: lang === "bn" ? p.bn : p.en,
    context: [kindLabel, upazila, lang === "bn" ? "সিলেট" : "Sylhet"].filter(Boolean).join(", "),
    lat: p.lat,
    lng: p.lng,
    kind: p.kind,
    source: "gazetteer",
  };
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_id?: number;
    osm_type?: string;
    osm_value?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    district?: string;
    locality?: string;
    county?: string;
    state?: string;
    countrycode?: string;
  };
}

const KIND: Record<string, string> = { village: "village", hamlet: "village", isolated_dwelling: "village", town: "town", suburb: "locality", neighbourhood: "locality", quarter: "locality" };

type Scope = "sylhet" | "bd";

function fromPhoton(f: PhotonFeature, scope: Scope = "sylhet"): PlaceResult | null {
  const p = f.properties;
  const [lng, lat] = f.geometry.coordinates;
  if (p.countrycode && p.countrycode.toUpperCase() !== "BD") return null;
  if (scope === "sylhet" ? !isInSylhetDistrict({ lat, lng }) : !districtOf({ lat, lng })) return null;
  const name = p.name ?? (p.street ? [p.street, p.housenumber].filter(Boolean).join(" ") : null);
  // OpenStreetMap is community-edited: skip entries whose "name" is really a note or comment.
  if (!name || name.length > 60 || /https?:|warning|bribe|\?|!/i.test(name)) return null;
  const context = [p.locality, p.district, p.city, p.county].filter((v, i, a) => v && v !== name && a.indexOf(v) === i).slice(0, 2).join(", ") || null;
  return { id: `osm:${p.osm_type ?? "x"}${p.osm_id ?? `${lat},${lng}`}`, name, context, lat, lng, kind: KIND[p.osm_value ?? ""] ?? p.osm_value ?? "place", source: "osm" };
}

async function photonSearch(q: string, lang: "en" | "bn", scope: Scope): Promise<PlaceResult[]> {
  const key = `s:${scope}:${lang}:${q.toLowerCase()}`;
  const hit = cached(key);
  if (hit) return hit;
  const b = scope === "bd" ? BD_BBOX : SYLHET_DISTRICT_BBOX;
  const url = new URL("/api/", config.GEOCODER_URL);
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "15");
  url.searchParams.set("bbox", `${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}`);
  // Photon has no Bangla UI language; "default" returns each place's local name (often in Bangla script).
  url.searchParams.set("lang", lang === "bn" ? "default" : "en");
  const res = await fetch(url, { headers: { "user-agent": "SylhetRide/0.1 (+demo)" }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`geocoder ${res.status}`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  const results = (data.features ?? []).map((f) => fromPhoton(f, scope)).filter((r): r is PlaceResult => r !== null);
  store(key, results);
  return results;
}

placesRouter.get(
  "/search",
  limiter,
  ah(async (req, res) => {
    const { q, lang, scope } = z
      .object({ q: z.string().trim().min(2).max(80), lang: z.enum(["en", "bn"]).default("en"), scope: z.enum(["sylhet", "bd"]).default("sylhet") })
      .parse(req.query);
    let local = searchGazetteer(q, 6).map((p) => fromGazetteer(p, lang));
    if (scope === "bd") {
      // Intercity (Noah / Hiace): district headquarters of all 64 districts come first.
      const n = q.toLowerCase();
      const districts = BD_DISTRICT_HQS.filter((d) => d.en.toLowerCase().startsWith(n) || d.bn.startsWith(q) || (n.length >= 3 && d.en.toLowerCase().includes(n)))
        .slice(0, 4)
        .map((d): PlaceResult => ({ id: `d:${d.id}`, name: lang === "bn" ? d.bn : d.en, context: lang === "bn" ? `জেলা সদর, ${d.divisionBn} বিভাগ` : `District town, ${d.division} Division`, lat: d.lat, lng: d.lng, kind: "district", source: "gazetteer" }));
      local = [...districts, ...local.slice(0, 3)];
    }
    let osm: PlaceResult[] = [];
    let osmAvailable = true;
    if (q.length >= 3) {
      try {
        osm = await photonSearch(q, lang, scope);
      } catch (err) {
        osmAvailable = false;
        logger.warn({ err }, "geocoder unavailable");
      }
    }
    // Drop OSM hits that duplicate a gazetteer place (same name within 1.5 km).
    const dedup = osm.filter((o) => !local.some((l) => l.name.toLowerCase() === o.name.toLowerCase() && haversineMeters(l, o) < 1500));
    res.json({ results: [...local, ...dedup].slice(0, 12), osmAvailable });
  }),
);

/** Name for a map tap or GPS fix: nearest OSM place, falling back to the nearest gazetteer area. */
placesRouter.get(
  "/reverse",
  limiter,
  ah(async (req, res) => {
    const { lat, lng, lang } = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180), lang: z.enum(["en", "bn"]).default("en") }).parse(req.query);
    const inside = isInSylhetDistrict({ lat, lng });
    const district = districtOf({ lat, lng });
    const nearest = SYLHET_GAZETTEER.reduce<{ p: GazetteerPlace; d: number } | null>((best, p) => {
      const d = haversineMeters({ lat, lng }, p);
      return !best || d < best.d ? { p, d } : best;
    }, null);
    let place: PlaceResult | null = null;
    try {
      const key = `r:${lang}:${lat.toFixed(4)},${lng.toFixed(4)}`;
      const hit = cached(key);
      if (hit) place = hit[0] ?? null;
      else {
        const url = new URL("/reverse", config.GEOCODER_URL);
        url.searchParams.set("lat", String(lat));
        url.searchParams.set("lon", String(lng));
        url.searchParams.set("lang", lang === "bn" ? "default" : "en");
        const r = await fetch(url, { headers: { "user-agent": "SylhetRide/0.1 (+demo)" }, signal: AbortSignal.timeout(5000) });
        if (r.ok) {
          const data = (await r.json()) as { features?: PhotonFeature[] };
          const f = data.features?.[0];
          place = f ? fromPhoton(f, "bd") : null;
          store(key, place ? [place] : []);
        }
      }
    } catch (err) {
      logger.warn({ err }, "reverse geocoder unavailable");
    }
    const near = inside && nearest && nearest.d < 5000 ? fromGazetteer(nearest.p, lang) : null;
    res.json({
      insideServiceArea: inside,
      insideBangladesh: district !== null,
      district: district ? { en: district.en, bn: district.bn } : null,
      name: place?.name ?? (near ? (lang === "bn" ? `${near.name}-এর কাছে` : `Near ${near.name}`) : null),
      context: place?.context ?? near?.context ?? (district ? (lang === "bn" ? district.bn : district.en) : null),
    });
  }),
);
