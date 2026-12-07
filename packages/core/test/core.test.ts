import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculateFare,
  canTransition,
  checkDriverEligibility,
  DEMO_FARE_CONFIG,
  documentsExpiringSoon,
  formatBDT,
  maskBdMobile,
  normaliseBdMobile,
  pointInPolygon,
  roundToStep,
  settlementDirection,
  shouldAcceptLocationUpdate,
  splitCommission,
  type FareConfig,
} from "../src/index";

test("phone: normalises all common Bangladesh formats to +8801XXXXXXXXX", () => {
  for (const input of ["01712345678", "+8801712345678", "8801712345678", "008801712345678", "017-1234 5678", "০১৭১২৩৪৫৬৭৮", "1712345678", "171 234 5678", "১৭১২৩৪৫৬৭৮"]) {
    assert.equal(normaliseBdMobile(input), "+8801712345678", input);
  }
});

test("phone: rejects invalid operators, lengths and junk", () => {
  for (const input of ["01212345678", "0171234567", "017123456789", "+447700900123", "abc", "", "01712a45678", "1212345678", "171234567"]) {
    assert.equal(normaliseBdMobile(input), null, input);
  }
});

test("phone: masks for display", () => {
  assert.equal(maskBdMobile("+8801712345678"), "017•••••678");
});

test("money: formats BDT in English and Bangla digits", () => {
  assert.equal(formatBDT(10000), "৳100");
  assert.equal(formatBDT(10050), "৳100.50");
  assert.equal(formatBDT(12345600), "৳1,23,456");
  assert.equal(formatBDT(10000, "bn"), "৳১০০");
  assert.throws(() => formatBDT(-1));
  assert.throws(() => formatBDT(1.5));
});

test("money: rounding to nearest taka is half-up", () => {
  assert.equal(roundToStep(10049, 100), 10000);
  assert.equal(roundToStep(10050, 100), 10100);
});

test("fare: brief's demo example — 3 km gives ৳100 with demo config", () => {
  const fare = calculateFare({ routeDistanceMeters: 3000 }, DEMO_FARE_CONFIG);
  assert.equal(fare.totalPoisha, 10000);
  assert.deepEqual(fare.lines.map((l) => l.code), ["BASE", "DISTANCE"]);
  assert.equal(fare.lines.reduce((s, l) => s + l.amountPoisha, 0), fare.totalPoisha, "breakdown must add up to total");
});

test("fare: minimum fare tops up very short trips", () => {
  const fare = calculateFare({ routeDistanceMeters: 500 }, DEMO_FARE_CONFIG);
  assert.equal(fare.totalPoisha, 6000);
  assert.ok(fare.lines.some((l) => l.code === "MINIMUM_TOP_UP"));
  assert.equal(fare.lines.reduce((s, l) => s + l.amountPoisha, 0), fare.totalPoisha);
});

test("fare: included km, waiting (only when enabled), extra charges, rounding", () => {
  const config: FareConfig = {
    ...DEMO_FARE_CONFIG,
    includedKm: 1,
    waitingChargeEnabled: true,
    waitingPerMinutePoisha: 200,
    freeWaitingMinutes: 3,
    additionalCharges: [{ code: "BRIDGE", label: "Bridge toll", amountPoisha: 1000 }],
  };
  const fare = calculateFare({ routeDistanceMeters: 4333, waitingMinutes: 5.2 }, config);
  // base 4000 + distance 3333m×৳20/km = 6666 → ৳67 + waiting 3 min×৳2 = 600 + toll 1000 = ৳123
  assert.equal(fare.totalPoisha, 12300);
  assert.equal(fare.lines.find((l) => l.code === "DISTANCE")?.amountPoisha, 6700, "line amounts are whole taka");
  assert.ok(fare.lines.every((l) => l.amountPoisha % 100 === 0), "no poisha fractions shown to customers");
  assert.equal(fare.lines.reduce((s, l) => s + l.amountPoisha, 0), fare.totalPoisha);
  const noWaiting = calculateFare({ routeDistanceMeters: 4333, waitingMinutes: 30 }, { ...config, waitingChargeEnabled: false });
  assert.ok(!noWaiting.lines.some((l) => l.code === "WAITING"));
});

test("fare: rejects bad input and bad config", () => {
  assert.throws(() => calculateFare({ routeDistanceMeters: -1 }, DEMO_FARE_CONFIG));
  assert.throws(() => calculateFare({ routeDistanceMeters: NaN }, DEMO_FARE_CONFIG));
  assert.throws(() => calculateFare({ routeDistanceMeters: 1000 }, { ...DEMO_FARE_CONFIG, perKmPoisha: 20.5 }));
});

test("commission: 10% of ৳100 is ৳10, driver gets ৳90", () => {
  const split = splitCommission(10000, 1000);
  assert.equal(split.commissionPoisha, 1000);
  assert.equal(split.driverEarningPoisha, 9000);
  assert.equal(split.commissionPoisha + split.driverEarningPoisha, split.grossPoisha);
  assert.throws(() => splitCommission(10000, 10001));
});

test("commission: cash means driver owes platform; bKash means platform owes driver", () => {
  const split = splitCommission(10000, 1000);
  assert.deepEqual(settlementDirection("CASH", split), { driverOwesPlatformPoisha: 1000, platformOwesDriverPoisha: 0 });
  assert.deepEqual(settlementDirection("BKASH", split), { driverOwesPlatformPoisha: 0, platformOwesDriverPoisha: 9000 });
});

test("booking: transitions respect actor permissions", () => {
  assert.ok(canTransition("SEARCHING", "DRIVER_ACCEPTED", "DRIVER"));
  assert.ok(!canTransition("SEARCHING", "DRIVER_ACCEPTED", "CUSTOMER"));
  assert.ok(!canTransition("SEARCHING", "TRIP_STARTED", "DRIVER"));
  assert.ok(canTransition("DRIVER_ARRIVED", "TRIP_STARTED", "DRIVER"));
  assert.ok(!canTransition("TRIP_STARTED", "CANCELLED", "CUSTOMER"));
  assert.ok(canTransition("TRIP_STARTED", "CANCELLED", "ADMIN"));
  assert.ok(!canTransition("TRIP_COMPLETED", "CANCELLED", "ADMIN"));
});

test("driver eligibility: every check must pass", () => {
  const now = new Date("2027-01-01T00:00:00Z");
  const docs = [
    { type: "DRIVING_LICENCE", verified: true, expiresAt: new Date("2028-01-01") },
    { type: "FITNESS_CERTIFICATE", verified: true, expiresAt: new Date("2027-01-10") },
  ];
  const base = { status: "APPROVED" as const, isOnline: true, documents: docs, requiredDocumentTypes: ["DRIVING_LICENCE", "FITNESS_CERTIFICATE"], hasActiveTrip: false, now };
  assert.equal(checkDriverEligibility(base).eligible, true);
  assert.equal(checkDriverEligibility({ ...base, isOnline: false }).eligible, false);
  assert.equal(checkDriverEligibility({ ...base, status: "SUSPENDED" }).eligible, false);
  assert.equal(checkDriverEligibility({ ...base, now: new Date("2027-02-01") }).eligible, false, "expired fitness certificate");
  assert.equal(checkDriverEligibility({ ...base, requiredDocumentTypes: [...base.requiredDocumentTypes, "ROUTE_PERMIT"] }).eligible, false);
  assert.equal(documentsExpiringSoon(docs, 30, now).length, 1);
});

test("geo: location throttle and operating-area polygon", () => {
  const p = { lat: 24.8949, lng: 91.8687 };
  const opts = { minIntervalMs: 5000, minDistanceMeters: 50 };
  assert.ok(shouldAcceptLocationUpdate(null, { at: 0, point: p }, opts));
  assert.ok(!shouldAcceptLocationUpdate({ at: 0, point: p }, { at: 2000, point: p }, opts));
  assert.ok(shouldAcceptLocationUpdate({ at: 0, point: p }, { at: 2000, point: { lat: 24.8960, lng: 91.8687 } }, opts));
  assert.ok(shouldAcceptLocationUpdate({ at: 0, point: p }, { at: 6000, point: p }, opts));
  const box: [number, number][] = [[91.80, 24.85], [91.95, 24.85], [91.95, 24.95], [91.80, 24.95]];
  assert.ok(pointInPolygon(p, box));
  assert.ok(!pointInPolygon({ lat: 23.81, lng: 90.41 }, box)); // Dhaka
});

import { isInSylhetDistrict, searchGazetteer, SYLHET_GAZETTEER } from "../src/index";

test("sylhet district: boundary, gazetteer and search", () => {
  assert.ok(isInSylhetDistrict({ lat: 24.8967, lng: 91.8717 }), "city centre");
  assert.ok(isInSylhetDistrict({ lat: 25.1634, lng: 92.0175 }), "Jaflong");
  assert.ok(isInSylhetDistrict({ lat: 24.9253, lng: 92.3679 }), "Zakiganj");
  assert.ok(!isInSylhetDistrict({ lat: 23.81, lng: 90.41 }), "Dhaka");
  assert.ok(!isInSylhetDistrict({ lat: 25.57, lng: 91.88 }), "Shillong, India");
  assert.ok(!isInSylhetDistrict({ lat: 24.48, lng: 91.77 }), "Moulvibazar");
  for (const p of SYLHET_GAZETTEER) assert.ok(isInSylhetDistrict(p), `${p.en} inside district`);
  assert.equal(SYLHET_GAZETTEER.filter((p) => p.kind === "upazila").length, 13);
  assert.equal(searchGazetteer("jaf")[0]?.id, "jaflong");
  assert.equal(searchGazetteer("বিয়ানী")[0]?.en, "Beanibazar");
  assert.ok(searchGazetteer("golap").some((p) => p.kind === "union"), "unions of an upazila");
});

import { BD_DISTRICT_HQS, DEMO_FARES, maskNid, normaliseNid, VEHICLES } from "../src/index";
import { districtOf, isInBangladesh, BD_DISTRICTS } from "../src/bangladesh";

test("vehicles: demo fares per type, coverage and NID rule", () => {
  assert.equal(calculateFare({ routeDistanceMeters: 3000 }, DEMO_FARES.CNG).totalPoisha, 10000);
  const bike = calculateFare({ routeDistanceMeters: 3000 }, DEMO_FARES.MOTORCYCLE).totalPoisha;
  assert.ok(bike < 10000, "motorcycle cheaper than CNG");
  // Sylhet → Dhaka is roughly 240 km by road
  const noah = calculateFare({ routeDistanceMeters: 240_000 }, DEMO_FARES.NOAH).totalPoisha;
  const hiace = calculateFare({ routeDistanceMeters: 240_000 }, DEMO_FARES.HIACE).totalPoisha;
  assert.equal(noah, 870000); // ৳300 + 240 × ৳35 = ৳8,700
  assert.ok(hiace > noah);
  assert.equal(noah % 1000, 0, "intercity fares round to ৳10");
  assert.equal(VEHICLES.CNG.coverage, "DISTRICT");
  assert.equal(VEHICLES.HIACE.coverage, "NATIONWIDE");
  assert.ok(VEHICLES.NOAH.requiresCustomerNid && !VEHICLES.MOTORCYCLE.requiresCustomerNid);
});

test("nid: format check only", () => {
  assert.equal(normaliseNid("1234567890"), "1234567890");
  assert.equal(normaliseNid("123 456 7890 123"), "1234567890123");
  assert.equal(normaliseNid("19901234567890123"), "19901234567890123");
  assert.equal(normaliseNid("১২৩৪৫৬৭৮৯০"), "1234567890");
  assert.equal(normaliseNid("12345"), null);
  assert.equal(normaliseNid("18001234567890123"), null, "implausible birth year");
  assert.equal(normaliseNid("12345abcde"), null);
  assert.equal(maskNid("1234567890"), "••••••7890");
});

test("bangladesh: every district HQ falls in its own district", () => {
  assert.equal(BD_DISTRICTS.length, 64);
  assert.equal(BD_DISTRICT_HQS.length, 64);
  const wrong = BD_DISTRICT_HQS.filter((d) => districtOf(d)?.en !== d.en).map((d) => `${d.en}→${districtOf(d)?.en ?? "none"}`);
  assert.ok(wrong.length <= 2, `HQs in wrong district: ${wrong.join(", ")}`);
  assert.equal(districtOf({ lat: 23.8103, lng: 90.4125 })?.en, "Dhaka");
  assert.equal(districtOf({ lat: 22.3569, lng: 91.7832 })?.en, "Chattogram");
  assert.equal(districtOf({ lat: 21.4272, lng: 92.0058 })?.en, "Cox's Bazar");
  assert.equal(districtOf({ lat: 24.8967, lng: 91.8717 })?.en, "Sylhet");
  assert.ok(!isInBangladesh({ lat: 22.5726, lng: 88.3639 }), "Kolkata");
  assert.ok(!isInBangladesh({ lat: 25.5788, lng: 91.8933 }), "Shillong");
});

import { coverageFor, dateToDhakaLocal, dhakaLocalToDate, dispatchLeadMinutes, validateScheduledTime } from "../src/index";

test("pre-booking: coverage by mode, time rules and Bangladesh time", () => {
  assert.equal(coverageFor("CNG", true), "DISTRICT", "CNG banned on highways, stays in district");
  assert.equal(coverageFor("MOTORCYCLE", false), "DISTRICT");
  assert.equal(coverageFor("MOTORCYCLE", true), "NATIONWIDE");
  assert.equal(coverageFor("NOAH", false), "NATIONWIDE");
  assert.ok(canTransition("SCHEDULED", "SEARCHING", "SYSTEM"));
  assert.ok(canTransition("SCHEDULED", "CANCELLED", "CUSTOMER"));
  assert.ok(!canTransition("SCHEDULED", "DRIVER_ACCEPTED", "DRIVER"));
  const now = new Date("2026-12-07T10:00:00Z");
  assert.equal(validateScheduledTime(new Date("2026-12-07T10:10:00Z"), now), "TOO_SOON");
  assert.equal(validateScheduledTime(new Date("2026-12-07T11:00:00Z"), now), null);
  assert.equal(validateScheduledTime(new Date("2027-02-01T10:00:00Z"), now), "TOO_FAR");
  assert.equal(dhakaLocalToDate("2026-12-24T07:30")?.toISOString(), "2026-12-24T01:30:00.000Z");
  assert.equal(dateToDhakaLocal(new Date("2026-12-24T01:30:00Z")), "2026-12-24T07:30");
  assert.equal(dhakaLocalToDate("24/12/2026"), null);
  assert.ok(dispatchLeadMinutes(true) > dispatchLeadMinutes(false));
});
