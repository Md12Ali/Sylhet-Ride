import { SYLHET_GAZETTEER, SYLHET_LANDMARKS, type GazetteerPlace } from "@sylhet-ride/core";

export type Place = GazetteerPlace;

/** City spots shown as quick picks and in the "Popular destinations" section. */
export const CITY_PLACES: Place[] = SYLHET_LANDMARKS.filter((p) => p.kind !== "tourism");
/** Tourist spots across Sylhet District (coordinates checked against public listings). */
export const TOURIST_PLACES: Place[] = SYLHET_LANDMARKS.filter((p) => p.kind === "tourism");
/** All 13 upazilas of Sylhet District. */
export const UPAZILAS: Place[] = SYLHET_GAZETTEER.filter((p) => p.kind === "upazila").sort((a, b) => a.en.localeCompare(b.en));

/** Kept for older imports: the city quick picks. */
export const POPULAR_PLACES = CITY_PLACES;

export const SYLHET_CENTER = { lat: 24.8949, lng: 91.8687 };
