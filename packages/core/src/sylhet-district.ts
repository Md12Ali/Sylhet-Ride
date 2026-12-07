/**
 * Sylhet District gazetteer — GENERATED, do not edit by hand.
 *
 * - District boundary, 13 upazilas and union parishads: from nuhil/bangladesh-geocode
 *   (MIT licence, https://github.com/nuhil/bangladesh-geocode), boundary simplified to ~250 points.
 *   Upazila and union points are area reference points, not exact bazaar/HQ locations.
 * - Landmarks: coordinates checked against Wikipedia, Wikivoyage and other public listings (Dec 2026).
 * - Individual villages are not listed here; they are found through live OpenStreetMap search
 *   (see apps/api/src/modules/places), restricted to this boundary.
 */
import { pointInPolygon, type LatLng } from "./geo";

export type PlaceKind = "upazila" | "union" | "religious" | "shopping" | "transport" | "landmark" | "education" | "tourism" | "village" | "locality";

export interface GazetteerPlace {
  id: string;
  en: string;
  bn: string;
  lat: number;
  lng: number;
  kind: PlaceKind;
  upazila?: string;
  upazilaBn?: string;
}

/** [lng, lat] ring, GeoJSON order. */
export const SYLHET_DISTRICT_POLYGON: [number, number][] = [[92.2508,24.8362],[92.2373,24.8309],[92.2435,24.8195],[92.2238,24.8171],[92.2131,24.8132],[92.2108,24.8051],[92.2033,24.8025],[92.2009,24.807],[92.1954,24.8022],[92.1932,24.7905],[92.1982,24.778],[92.1923,24.7681],[92.1745,24.7735],[92.1271,24.7603],[92.1146,24.7644],[92.0994,24.7566],[92.0929,24.7649],[92.0773,24.7648],[92.0773,24.7492],[92.084,24.7482],[92.082,24.7308],[92.0778,24.728],[92.0805,24.7235],[92.0757,24.7179],[92.0631,24.7185],[92.0629,24.7266],[92.0575,24.7285],[92.0597,24.7102],[92.0489,24.6975],[92.0389,24.7065],[92.0299,24.6983],[92.0348,24.6883],[92.0294,24.6526],[91.9958,24.6548],[91.9838,24.6439],[91.9665,24.6389],[91.9641,24.6455],[91.9298,24.6595],[91.9228,24.6524],[91.91,24.6557],[91.9102,24.6624],[91.9029,24.6634],[91.9024,24.6519],[91.8907,24.6462],[91.8848,24.6569],[91.8663,24.6575],[91.8612,24.6496],[91.8483,24.6448],[91.8409,24.6518],[91.8286,24.6537],[91.7996,24.6374],[91.7948,24.6463],[91.7836,24.6433],[91.779,24.6383],[91.7812,24.6265],[91.7706,24.6246],[91.7485,24.5981],[91.7246,24.5936],[91.6858,24.6052],[91.675,24.6312],[91.6609,24.6259],[91.634,24.6307],[91.6454,24.642],[91.6403,24.6571],[91.6569,24.6796],[91.6491,24.675],[91.6538,24.6957],[91.6472,24.6968],[91.6456,24.6912],[91.6431,24.6952],[91.6614,24.7008],[91.6583,24.7135],[91.653,24.7159],[91.6596,24.7238],[91.6721,24.7191],[91.6722,24.729],[91.6617,24.7407],[91.6642,24.7479],[91.6733,24.7497],[91.677,24.7562],[91.6707,24.768],[91.6624,24.7728],[91.6496,24.7708],[91.651,24.7776],[91.6363,24.781],[91.6507,24.7867],[91.6543,24.7931],[91.6641,24.7863],[91.6754,24.7872],[91.6741,24.8066],[91.6582,24.8086],[91.6581,24.8161],[91.6614,24.8154],[91.6573,24.828],[91.6601,24.8321],[91.6609,24.8238],[91.6645,24.8256],[91.6649,24.8355],[91.6573,24.8468],[91.6742,24.8567],[91.675,24.869],[91.6834,24.8678],[91.6876,24.8602],[91.6978,24.8668],[91.6958,24.8777],[91.6855,24.8776],[91.6775,24.8908],[91.6892,24.8941],[91.6948,24.9012],[91.6813,24.9044],[91.6951,24.9114],[91.6897,24.9229],[91.6908,24.9383],[91.7012,24.938],[91.7137,24.9466],[91.7045,24.9504],[91.7122,24.9651],[91.7005,24.9739],[91.7044,24.9797],[91.6733,24.9917],[91.666,24.9986],[91.6877,24.9947],[91.6957,24.9992],[91.668,25.023],[91.681,25.0245],[91.6726,25.0384],[91.6871,25.0412],[91.6856,25.0563],[91.7032,25.0601],[91.7087,25.0657],[91.735,25.0654],[91.7292,25.0705],[91.7338,25.0765],[91.7185,25.0937],[91.7196,25.1129],[91.7271,25.1297],[91.719,25.1296],[91.7127,25.147],[91.7006,25.1555],[91.7035,25.16],[91.7144,25.1576],[91.7165,25.1524],[91.7354,25.1498],[91.7364,25.1437],[91.7458,25.1405],[91.7424,25.1445],[91.7492,25.1608],[91.7447,25.1704],[91.7536,25.177],[91.7585,25.1685],[91.7757,25.1633],[91.8064,25.1684],[91.8041,25.1719],[91.8176,25.1713],[91.8265,25.1778],[91.8806,25.173],[91.8984,25.1802],[91.9207,25.1813],[91.9805,25.1718],[92.0034,25.1862],[92.0169,25.1862],[92.0261,25.1793],[92.0278,25.1835],[92.0493,25.1871],[92.0832,25.1824],[92.1328,25.1603],[92.1327,25.1565],[92.1396,25.1547],[92.1338,25.1485],[92.1361,25.1398],[92.1473,25.1354],[92.1508,25.1384],[92.1526,25.1338],[92.1618,25.136],[92.1587,25.1331],[92.1641,25.1255],[92.179,25.1261],[92.1838,25.1182],[92.1914,25.1354],[92.1935,25.1265],[92.2193,25.1171],[92.2003,25.1201],[92.1961,25.1082],[92.2152,25.1066],[92.2232,25.1032],[92.2264,25.0957],[92.311,25.0693],[92.319,25.07],[92.3221,25.0783],[92.3328,25.079],[92.3485,25.0728],[92.349,25.0613],[92.3381,25.0516],[92.3418,25.0489],[92.3622,25.0499],[92.3698,25.0419],[92.3927,25.0399],[92.3985,25.0331],[92.4129,25.0288],[92.4237,25.0301],[92.4248,25.0134],[92.4165,24.9919],[92.4221,24.9873],[92.4194,24.9676],[92.4462,24.9658],[92.4574,24.9707],[92.4678,24.9635],[92.4661,24.9572],[92.4513,24.9521],[92.4489,24.9391],[92.4876,24.9467],[92.4839,24.9286],[92.4947,24.9153],[92.4928,24.9062],[92.4967,24.9022],[92.4878,24.8714],[92.4791,24.8725],[92.4766,24.8688],[92.4614,24.8743],[92.4452,24.8731],[92.4364,24.8572],[92.425,24.8541],[92.4072,24.8601],[92.4002,24.8497],[92.3851,24.8541],[92.3762,24.8734],[92.3632,24.8726],[92.3487,24.8923],[92.3446,24.8919],[92.3447,24.8808],[92.3383,24.8794],[92.3264,24.896],[92.315,24.8959],[92.3072,24.9017],[92.3067,24.9105],[92.2989,24.9161],[92.28,24.9057],[92.2475,24.9095],[92.2321,24.9004],[92.2365,24.8921],[92.2471,24.8877],[92.2447,24.8671],[92.2388,24.8685],[92.2352,24.8639],[92.2424,24.8406],[92.2512,24.8395],[92.2508,24.8362]];

export const SYLHET_DISTRICT_BBOX = { minLng: 91.634, minLat: 24.5936, maxLng: 92.4967, maxLat: 25.1871 };

export function isInSylhetDistrict(p: LatLng): boolean {
  return pointInPolygon(p, SYLHET_DISTRICT_POLYGON);
}

export const SYLHET_LANDMARKS: GazetteerPlace[] = [
 {
  "id": "shahjalal",
  "en": "Hazrat Shah Jalal Dargah",
  "bn": "হযরত শাহজালাল (রহ.) দরগাহ",
  "lat": 24.9026,
  "lng": 91.8666,
  "kind": "religious",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "shahparan",
  "en": "Hazrat Shah Paran Dargah",
  "bn": "হযরত শাহপরান (রহ.) দরগাহ",
  "lat": 24.9065,
  "lng": 91.9351,
  "kind": "religious",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "zindabazar",
  "en": "Zindabazar",
  "bn": "জিন্দাবাজার",
  "lat": 24.896,
  "lng": 91.8697,
  "kind": "shopping",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "amberkhana",
  "en": "Amberkhana",
  "bn": "আম্বরখানা",
  "lat": 24.9047,
  "lng": 91.868,
  "kind": "shopping",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "railway",
  "en": "Sylhet Railway Station",
  "bn": "সিলেট রেলওয়ে স্টেশন",
  "lat": 24.8821,
  "lng": 91.8683,
  "kind": "transport",
  "upazila": "Dakkhin Surma",
  "upazilaBn": "দক্ষিণ সুরমা"
 },
 {
  "id": "kean-bridge",
  "en": "Keane Bridge & Ali Amjad's Clock",
  "bn": "ক্বীন ব্রিজ ও আলী আমজাদের ঘড়ি",
  "lat": 24.8884,
  "lng": 91.8678,
  "kind": "landmark",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "osmani-airport",
  "en": "Osmani International Airport",
  "bn": "ওসমানী আন্তর্জাতিক বিমানবন্দর",
  "lat": 24.9633,
  "lng": 91.8668,
  "kind": "transport",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "sust",
  "en": "Shahjalal University (SUST)",
  "bn": "শাহজালাল বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়",
  "lat": 24.9172,
  "lng": 91.832,
  "kind": "education",
  "upazila": "Sylhet Sadar",
  "upazilaBn": "সিলেট সদর"
 },
 {
  "id": "kadamtali",
  "en": "Kadamtali Bus Terminal",
  "bn": "কদমতলী বাস টার্মিনাল",
  "lat": 24.874,
  "lng": 91.8745,
  "kind": "transport",
  "upazila": "Dakkhin Surma",
  "upazilaBn": "দক্ষিণ সুরমা"
 },
 {
  "id": "jaflong",
  "en": "Jaflong",
  "bn": "জাফলং",
  "lat": 25.1634,
  "lng": 92.0175,
  "kind": "tourism",
  "upazila": "Gowainghat",
  "upazilaBn": "গোয়াইনঘাট"
 },
 {
  "id": "bichanakandi",
  "en": "Bichanakandi",
  "bn": "বিছানাকান্দি",
  "lat": 25.167,
  "lng": 91.888,
  "kind": "tourism",
  "upazila": "Gowainghat",
  "upazilaBn": "গোয়াইনঘাট"
 },
 {
  "id": "ratargul",
  "en": "Ratargul Swamp Forest",
  "bn": "রাতারগুল জলাবন",
  "lat": 25.0,
  "lng": 91.97,
  "kind": "tourism",
  "upazila": "Gowainghat",
  "upazilaBn": "গোয়াইনঘাট"
 },
 {
  "id": "lalakhal",
  "en": "Lalakhal",
  "bn": "লালাখাল",
  "lat": 25.1068,
  "lng": 92.179,
  "kind": "tourism",
  "upazila": "Jaintapur",
  "upazilaBn": "জৈন্তাপুর"
 }
];

/** 13 upazilas + union parishads of Sylhet District. */
export const SYLHET_AREAS: GazetteerPlace[] = [{"id":"upz-272","en":"Balaganj","bn":"বালাগঞ্জ","lat":24.688651,"lng":91.829921,"kind":"upazila"},
{"id":"upz-273","en":"Beanibazar","bn":"বিয়ানীবাজার","lat":24.849348,"lng":92.159571,"kind":"upazila"},
{"id":"upz-274","en":"Bishwanath","bn":"বিশ্বনাথ","lat":24.834708,"lng":91.728141,"kind":"upazila"},
{"id":"upz-275","en":"Companiganj","bn":"কোম্পানীগঞ্জ","lat":25.079918,"lng":91.773099,"kind":"upazila"},
{"id":"upz-276","en":"Fenchuganj","bn":"ফেঞ্চুগঞ্জ","lat":24.693582,"lng":91.96304,"kind":"upazila"},
{"id":"upz-277","en":"Golapganj","bn":"গোলাপগঞ্জ","lat":24.810475,"lng":92.018385,"kind":"upazila"},
{"id":"upz-278","en":"Gowainghat","bn":"গোয়াইনঘাট","lat":25.081455,"lng":91.958958,"kind":"upazila"},
{"id":"upz-279","en":"Jaintapur","bn":"জৈন্তাপুর","lat":25.057995,"lng":92.104514,"kind":"upazila"},
{"id":"upz-280","en":"Kanaighat","bn":"কানাইঘাট","lat":24.993222,"lng":92.219115,"kind":"upazila"},
{"id":"upz-281","en":"Sylhet Sadar","bn":"সিলেট সদর","lat":24.94434,"lng":91.845862,"kind":"upazila"},
{"id":"upz-282","en":"Zakiganj","bn":"জকিগঞ্জ","lat":24.925317,"lng":92.36786,"kind":"upazila"},
{"id":"upz-283","en":"Dakkhin Surma","bn":"দক্ষিণ সুরমা","lat":24.81712,"lng":91.877129,"kind":"upazila"},
{"id":"upz-284","en":"Osmaninagar","bn":"ওসমানী নগর","lat":24.703362,"lng":91.731946,"kind":"upazila"},
{"id":"un-2436","en":"Tazpur","bn":"তাজপুর","lat":24.731389,"lng":91.753213,"kind":"union","upazila":"Osmaninagar","upazilaBn":"ওসমানী নগর"},
{"id":"un-2438","en":"West Poilanpur","bn":"পশ্চিম পৈলনপুর","lat":24.63521,"lng":91.712464,"kind":"union","upazila":"Osmaninagar","upazilaBn":"ওসমানী নগর"},
{"id":"un-2439","en":"East Poilanpur","bn":"পূর্ব পৈলনপুর","lat":24.620027,"lng":91.758879,"kind":"union","upazila":"Balaganj","upazilaBn":"বালাগঞ্জ"},
{"id":"un-2442","en":"Goalabazar","bn":"গোয়ালাবাজার","lat":24.693335,"lng":91.725945,"kind":"union","upazila":"Osmaninagar","upazilaBn":"ওসমানী নগর"},
{"id":"un-2443","en":"Doyamir","bn":"দয়ামীর","lat":24.76883,"lng":91.779728,"kind":"union","upazila":"Osmaninagar","upazilaBn":"ওসমানী নগর"},
{"id":"un-2445","en":"Dewanbazar","bn":"দেওয়ান বাজার","lat":24.732821,"lng":91.866514,"kind":"union","upazila":"Balaganj","upazilaBn":"বালাগঞ্জ"},
{"id":"un-2446","en":"West Gouripur","bn":"পশ্চিম গৌরীপুর","lat":24.693135,"lng":91.860191,"kind":"union","upazila":"Balaganj","upazilaBn":"বালাগঞ্জ"},
{"id":"un-2447","en":"East Gouripur","bn":"পূর্ব গৌরীপুর","lat":24.676506,"lng":91.894939,"kind":"union","upazila":"Balaganj","upazilaBn":"বালাগঞ্জ"},
{"id":"un-2448","en":"Balaganj","bn":"বালাগঞ্জ","lat":24.675418,"lng":91.82503,"kind":"union","upazila":"Balaganj","upazilaBn":"বালাগঞ্জ"},
{"id":"un-2449","en":"Sadipur","bn":"সাদিরপুর","lat":24.658222,"lng":91.678622,"kind":"union","upazila":"Osmaninagar","upazilaBn":"ওসমানী নগর"},
{"id":"un-2450","en":"Tilpara","bn":"তিলপাড়া","lat":24.781908,"lng":92.102766,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2451","en":"Alinagar","bn":"আলীনগর","lat":24.886429,"lng":92.098352,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2452","en":"Charkhai","bn":"চরখাই","lat":24.911408,"lng":92.175252,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2453","en":"Dubag","bn":"দুবাগ","lat":24.886291,"lng":92.223082,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2454","en":"Sheola","bn":"শেওলা","lat":24.875859,"lng":92.167823,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2455","en":"Kurarbazar","bn":"কুড়ারবাজার","lat":24.855439,"lng":92.113702,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2456","en":"Mathiura","bn":"মাথিউরা","lat":24.822713,"lng":92.109743,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2457","en":"Mullapur","bn":"মোল্লাপুর","lat":24.803967,"lng":92.145256,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2458","en":"Muria","bn":"মুড়িয়া","lat":24.831648,"lng":92.202637,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2459","en":"Lauta","bn":"লাউতা","lat":24.782871,"lng":92.170547,"kind":"union","upazila":"Beanibazar","upazilaBn":"বিয়ানীবাজার"},
{"id":"un-2460","en":"Rampasha","bn":"রামপাশা","lat":24.846096,"lng":91.722721,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2461","en":"Lamakazi","bn":"লামাকাজী","lat":24.896947,"lng":91.709572,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2462","en":"Khajanchi","bn":"খাজাঞ্চী","lat":24.881008,"lng":91.754953,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2463","en":"Alankari","bn":"অলংকারী","lat":24.848001,"lng":91.775932,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2464","en":"Dewkalash","bn":"দেওকলস","lat":24.774087,"lng":91.718166,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2465","en":"Bishwanath","bn":"বিশ্বনাথ","lat":24.804362,"lng":91.763857,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2466","en":"Doshghar","bn":"দশঘর","lat":24.7807,"lng":91.676411,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2467","en":"Daulatpur","bn":"দৌলতপুর","lat":24.831036,"lng":91.6909,"kind":"union","upazila":"Bishwanath","upazilaBn":"বিশ্বনাথ"},
{"id":"un-2468","en":"Telikhal","bn":"তেলিখাল","lat":25.046019,"lng":91.738654,"kind":"union","upazila":"Companiganj","upazilaBn":"কোম্পানীগঞ্জ"},
{"id":"un-2469","en":"Islampur Paschim","bn":"ইসলামপুর পশ্চিম","lat":25.114684,"lng":91.746092,"kind":"union","upazila":"Companiganj","upazilaBn":"কোম্পানীগঞ্জ"},
{"id":"un-2470","en":"Islampur Purba","bn":"ইসলামপুর পূর্ব","lat":25.126492,"lng":91.778539,"kind":"union","upazila":"Companiganj","upazilaBn":"কোম্পানীগঞ্জ"},
{"id":"un-2471","en":"Isakalas","bn":"ইসাকলস","lat":25.010767,"lng":91.717592,"kind":"union","upazila":"Companiganj","upazilaBn":"কোম্পানীগঞ্জ"},
{"id":"un-2472","en":"Uttor Ronikhai","bn":"উত্তর রনিখাই","lat":25.130149,"lng":91.828393,"kind":"union","upazila":"Companiganj","upazilaBn":"কোম্পানীগঞ্জ"},
{"id":"un-2473","en":"Dakkin Ronikhai","bn":"দক্ষিন রনিখাই","lat":25.060484,"lng":91.81335,"kind":"union","upazila":"Companiganj","upazilaBn":"কোম্পানীগঞ্জ"},
{"id":"un-2474","en":"Ghilachora","bn":"ঘিলাছড়া","lat":24.686588,"lng":92.004102,"kind":"union","upazila":"Fenchuganj","upazilaBn":"ফেঞ্চুগঞ্জ"},
{"id":"un-2475","en":"Fenchuganj","bn":"ফেঞ্চুগঞ্জ","lat":24.721956,"lng":91.940772,"kind":"union","upazila":"Fenchuganj","upazilaBn":"ফেঞ্চুগঞ্জ"},
{"id":"un-2478","en":"Maijgaon","bn":"মাইজগাঁও","lat":24.683429,"lng":91.945461,"kind":"union","upazila":"Fenchuganj","upazilaBn":"ফেঞ্চুগঞ্জ"},
{"id":"un-2479","en":"Golapganj","bn":"গোলাপগঞ্জ","lat":24.875494,"lng":92.051273,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2480","en":"Fulbari","bn":"ফুলবাড়ী","lat":24.838679,"lng":91.932988,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2481","en":"Lakshmipasha","bn":"লক্ষ্মীপাশা","lat":24.821822,"lng":91.970337,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2482","en":"Budhbaribazar","bn":"বুধবারীবাজার","lat":24.822257,"lng":92.082877,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2483","en":"Dhakadakshin","bn":"ঢাকাদক্ষিন","lat":24.811782,"lng":92.034503,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2484","en":"Sharifganj","bn":"শরিফগঞ্জ","lat":24.717831,"lng":92.023385,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2485","en":"Uttar Badepasha","bn":"উত্তর বাদেপাশা","lat":24.761993,"lng":92.065691,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2486","en":"Lakshanaband","bn":"লক্ষনাবন্দ","lat":24.772623,"lng":91.987504,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2487","en":"Bhadeshwar","bn":"ভাদেশ্বর","lat":24.756971,"lng":92.014026,"kind":"union","upazila":"Golapganj","upazilaBn":"গোলাপগঞ্জ"},
{"id":"un-2489","en":"Fothepur","bn":"ফতেপুর","lat":24.988664,"lng":91.965125,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2490","en":"Rustampur","bn":"রুস্তমপুর","lat":25.128052,"lng":91.888928,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2491","en":"Paschim Jaflong","bn":"পশ্চিম জাফলং","lat":25.13367,"lng":91.954871,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2492","en":"Purba Jaflong","bn":"পূর্ব জাফলং","lat":25.150833,"lng":92.020674,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2493","en":"Lengura","bn":"লেঙ্গুড়া","lat":25.059199,"lng":91.971326,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2494","en":"Alirgaon","bn":"আলীরগাঁও","lat":25.078138,"lng":92.042712,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2495","en":"Nandirgaon","bn":"নন্দিরগাঁও","lat":25.014477,"lng":91.861015,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2496","en":"Towakul","bn":"তোয়াকুল","lat":25.064904,"lng":91.883537,"kind":"union","upazila":"Gowainghat","upazilaBn":"গোয়াইনঘাট"},
{"id":"un-2498","en":"Nijpat","bn":"নিজপাট","lat":25.110294,"lng":92.131793,"kind":"union","upazila":"Jaintapur","upazilaBn":"জৈন্তাপুর"},
{"id":"un-2499","en":"Jaintapur","bn":"জৈন্তাপুর","lat":25.137588,"lng":92.086131,"kind":"union","upazila":"Jaintapur","upazilaBn":"জৈন্তাপুর"},
{"id":"un-2500","en":"Charikatha","bn":"চারিকাটা","lat":25.09101,"lng":92.179474,"kind":"union","upazila":"Jaintapur","upazilaBn":"জৈন্তাপুর"},
{"id":"un-2501","en":"Darbast","bn":"দরবস্ত","lat":25.035596,"lng":92.12344,"kind":"union","upazila":"Jaintapur","upazilaBn":"জৈন্তাপুর"},
{"id":"un-2502","en":"Fatehpur","bn":"ফতেপুর","lat":24.992957,"lng":92.02756,"kind":"union","upazila":"Jaintapur","upazilaBn":"জৈন্তাপুর"},
{"id":"un-2503","en":"Chiknagul","bn":"চিকনাগুল","lat":24.952858,"lng":92.005106,"kind":"union","upazila":"Jaintapur","upazilaBn":"জৈন্তাপুর"},
{"id":"un-2504","en":"Rajagonj","bn":"রাজাগঞ্জ","lat":24.927643,"lng":92.051242,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2505","en":"Lakshiprashad Purbo","bn":"লক্ষীপ্রাসাদ পূর্ব","lat":25.033955,"lng":92.347263,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2507","en":"Digirpar Purbo","bn":"দিঘিরপার পূর্ব","lat":24.986498,"lng":92.338957,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2509","en":"Barachotul","bn":"বড়চতুল","lat":25.021959,"lng":92.190458,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2510","en":"Kanaighat","bn":"কানাইঘাট","lat":24.98132,"lng":92.232506,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2511","en":"Dakhin Banigram","bn":"দক্ষিন বানিগ্রাম","lat":24.966599,"lng":92.183715,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2512","en":"Jinghabari","bn":"ঝিঙ্গাবাড়ী","lat":24.954376,"lng":92.113935,"kind":"union","upazila":"Kanaighat","upazilaBn":"কানাইঘাট"},
{"id":"un-2513","en":"Jalalabad","bn":"জালালাবাদ","lat":24.980619,"lng":91.744941,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2514","en":"Hatkhula","bn":"হাটখোলা","lat":24.978242,"lng":91.79782,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2515","en":"Khadimnagar","bn":"খাদিমনগর","lat":24.959567,"lng":91.890052,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2516","en":"Khadimpara","bn":"খাদিমপাড়া","lat":24.908507,"lng":91.957051,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2517","en":"Tultikor","bn":"টুলটিকর","lat":24.899364,"lng":91.9142,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2518","en":"Tukerbazar","bn":"টুকেরবাজার","lat":24.929467,"lng":91.865363,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2519","en":"Mugolgaon","bn":"মোগলগাও","lat":24.920687,"lng":91.748823,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2520","en":"Kandigaon","bn":"কান্দিগাও","lat":24.927956,"lng":91.80907,"kind":"union","upazila":"Sylhet Sadar","upazilaBn":"সিলেট সদর"},
{"id":"un-2521","en":"Manikpur","bn":"মানিকপুর","lat":24.950257,"lng":92.424141,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2522","en":"Sultanpur","bn":"সুলতানপুর","lat":24.899248,"lng":92.419892,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2523","en":"Barohal","bn":"বারহাল","lat":24.949099,"lng":92.256653,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2524","en":"Birorsri","bn":"বিরশ্রী","lat":24.928182,"lng":92.313367,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2525","en":"Kajalshah","bn":"কাজলশার","lat":24.964519,"lng":92.368052,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2526","en":"Kolachora","bn":"কলাছড়া","lat":24.905716,"lng":92.367429,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2527","en":"Zakiganj","bn":"জকিগঞ্জ","lat":24.86989,"lng":92.432351,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2528","en":"Barothakuri","bn":"বারঠাকুরী","lat":24.893138,"lng":92.476432,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2529","en":"Kaskanakpur","bn":"কসকনকপুর","lat":24.926812,"lng":92.456018,"kind":"union","upazila":"Zakiganj","upazilaBn":"জকিগঞ্জ"},
{"id":"un-2530","en":"Lalabazar","bn":"লালাবাজার","lat":24.80756,"lng":91.808376,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2531","en":"Moglabazar","bn":"মোগলাবাজার","lat":24.786284,"lng":91.909061,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2532","en":"Boroikandi","bn":"বড়ইকান্দি","lat":24.871766,"lng":91.864094,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2533","en":"Silam","bn":"সিলাম","lat":24.832519,"lng":91.864539,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2534","en":"Daudpur","bn":"দাউদপুর","lat":24.801467,"lng":91.947963,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2535","en":"Mollargaon","bn":"মোল্লারগাঁও","lat":24.881246,"lng":91.820405,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2536","en":"Kuchai","bn":"কুচাই","lat":24.857406,"lng":91.901722,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2538","en":"Jalalpur","bn":"জালালপুর","lat":24.788852,"lng":91.861867,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"},
{"id":"un-2539","en":"Tetli","bn":"তেতলী","lat":24.855942,"lng":91.834534,"kind":"union","upazila":"Dakkhin Surma","upazilaBn":"দক্ষিণ সুরমা"}];

export const SYLHET_GAZETTEER: GazetteerPlace[] = [...SYLHET_LANDMARKS, ...SYLHET_AREAS];

const norm = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Simple local search over the gazetteer (English or Bangla), best matches first. */
export function searchGazetteer(query: string, limit = 8): GazetteerPlace[] {
  const q = norm(query);
  if (!q) return [];
  const scored: { p: GazetteerPlace; s: number }[] = [];
  for (const p of SYLHET_GAZETTEER) {
    const names = [norm(p.en), norm(p.bn)];
    let s = 0;
    for (const n of names) {
      if (n === q) s = Math.max(s, 100);
      else if (n.startsWith(q)) s = Math.max(s, 80);
      else if (n.split(" ").some((w) => w.startsWith(q))) s = Math.max(s, 60);
      else if (n.includes(q)) s = Math.max(s, 40);
    }
    if (!s && p.upazila && norm(p.upazila).startsWith(q)) s = 20; // unions of a matching upazila
    if (s) scored.push({ p, s: s + (p.kind === "upazila" ? 5 : 0) + (p.kind === "tourism" || p.kind === "transport" ? 3 : 0) });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.p);
}
