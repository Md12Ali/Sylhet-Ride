import { BD_DISTRICT_HQS, SYLHET_GAZETTEER, SYLHET_LANDMARKS, type DistrictHQ, type GazetteerPlace } from "@sylhet-ride/core";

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

/** Popular intercity destinations for Noah / Hiace (district towns). The rest are found by search. */
const INTERCITY_IDS = ["Dhaka", "Chattogram", "Cox's Bazar", "Moulvibazar", "Sunamganj", "Habiganj", "Cumilla", "Mymensingh", "Rajshahi", "Khulna", "Barishal", "Rangpur"];
export const INTERCITY_PLACES: DistrictHQ[] = INTERCITY_IDS.map((n) => BD_DISTRICT_HQS.find((d) => d.en === n)).filter((d): d is DistrictHQ => Boolean(d));
