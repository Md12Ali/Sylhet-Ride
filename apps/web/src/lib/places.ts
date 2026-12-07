/**
 * Popular Sylhet destinations for quick selection.
 * Coordinates are approximate map points for the demo — verify each on the ground
 * and replace with exact pickup/drop-off points before launch.
 */
export interface Place {
  id: string;
  en: string;
  bn: string;
  lat: number;
  lng: number;
  kind: "religious" | "transport" | "shopping" | "education" | "landmark";
}

export const POPULAR_PLACES: Place[] = [
  { id: "shahjalal", en: "Hazrat Shah Jalal Dargah", bn: "হযরত শাহজালাল (রহ.) দরগাহ", lat: 24.8998, lng: 91.8707, kind: "religious" },
  { id: "zindabazar", en: "Zindabazar", bn: "জিন্দাবাজার", lat: 24.8960, lng: 91.8697, kind: "shopping" },
  { id: "railway", en: "Sylhet Railway Station", bn: "সিলেট রেলওয়ে স্টেশন", lat: 24.8806, lng: 91.8697, kind: "transport" },
  { id: "kean-bridge", en: "Keane Bridge", bn: "ক্বীন ব্রিজ", lat: 24.8893, lng: 91.8697, kind: "landmark" },
  { id: "amberkhana", en: "Amberkhana", bn: "আম্বরখানা", lat: 24.9047, lng: 91.8680, kind: "shopping" },
  { id: "sust", en: "Shahjalal University (SUST)", bn: "শাহজালাল বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়", lat: 24.9172, lng: 91.8320, kind: "education" },
  { id: "osmani-airport", en: "Osmani International Airport", bn: "ওসমানী আন্তর্জাতিক বিমানবন্দর", lat: 24.9633, lng: 91.8668, kind: "transport" },
  { id: "kadamtali", en: "Kadamtali Bus Terminal", bn: "কদমতলী বাস টার্মিনাল", lat: 24.8740, lng: 91.8745, kind: "transport" },
];

/** City centre, used to centre the map when no location is known. */
export const SYLHET_CENTER = { lat: 24.8949, lng: 91.8687 };
