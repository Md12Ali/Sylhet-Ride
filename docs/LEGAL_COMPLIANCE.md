# Sylhet Ride — Legal Compliance Gate

> **Status: DEMO MODE.** Real public bookings must stay switched off until every item marked **Blocking** below is confirmed **in writing** by the relevant authority or by qualified Bangladesh legal counsel.
>
> This document is a working checklist prepared by the development team. It is **not legal advice**. Reported facts below come from news coverage of the regulations, not from the official gazette text, and must be checked against the official documents.

## 1. What we found (to be confirmed against official texts)

| Topic | What public reporting says | Why it matters for Sylhet Ride |
|---|---|---|
| Ride-sharing policy | The *Ride-sharing Service Policy/Guidelines 2017* was approved by the cabinet in January 2018. Companies **and** each vehicle need a BRTA "Ride Sharing Enlistment Certificate". | We cannot dispatch real rides without both certificates. |
| Company enlistment fee | Reported at Tk 1,00,000 for the company, with annual renewal (figures vary between reports: Tk 10,000 renewal). | Budget item. Confirm current fee. |
| Minimum fleet size | Reports from 2017–18 say **100 vehicles for Dhaka, 50 for Chattogram, 20 for other cities**. BRTA later reportedly withheld certificates until companies submitted documents for at least 100 vehicles. | **The project brief mentions a 200-vehicle threshold — this conflicts with these reports.** We must get the actual figure for Sylhet in writing. Do not assume a small pilot qualifies. |
| Fare ceiling | Reports say ride-sharing fares may not exceed the fares set under the *Taxicab Service Guideline 2010*. | Our fare engine must be configured with rates that comply. No fare can go live without a `legalReference` (enforced in the admin API). |
| CNG meter fares | Government sets CNG auto-rickshaw meter fares (Dhaka figures reported in 2025: Tk 40 for the first 2 km, Tk 12/km after, Tk 2/min waiting). BRTA has threatened fines up to Tk 50,000 or jail for overcharging. | **We do not know the approved fare for Sylhet.** The demo fares in the code are examples only. |
| Area restrictions | Reports state vehicles registered in one area cannot be used commercially in another city-corporation area, and BRTA fixes the coverage area of each ride-sharing service. | Driver eligibility must check the vehicle is registered for Sylhet. Service area is admin-configurable. |
| Precedent | A ride-sharing company (Obhai) reportedly requested registration of 8,000 CNG auto-rickshaws across Dhaka, Chattogram and Sylhet. | Shows CNGs can be brought under the ride-sharing framework — ask BRTA how that application was handled. |

## 2. Blocking items before real bookings

- [ ] **Company formation** — RJSC registration (private limited company recommended), TIN, VAT/BIN registration, trade licence from Sylhet City Corporation. *(Blocking)*
- [ ] **BRTA ride-sharing company enlistment certificate** for the Sylhet service area. *(Blocking)*
- [ ] **Per-vehicle enlistment** for every CNG on the platform. *(Blocking)*
- [ ] **Written confirmation of the minimum fleet size** for Sylhet and whether CNG auto-rickshaws (registered for hire, with route permits) are eligible. *(Blocking)*
- [ ] **Approved fare basis** for CNGs in Sylhet, with the official reference document. *(Blocking)*
- [ ] **Commission model** — confirm a percentage commission on CNG fares is allowed and whether it must be included within, or added on top of, the approved fare. *(Blocking)*
- [ ] **bKash merchant account** — approved business merchant onboarding for the Tokenized Checkout gateway; never a personal bKash number. *(Blocking for bKash only; cash can run without it)*
- [ ] **Driver document checks** — confirm which documents are legally required (driving licence, CNG registration, fitness certificate, tax token, route permit, insurance) and whether BRTA offers a verification channel.
- [ ] **NID verification** — whether Sylhet Ride may use an authorised NID verification service (e.g. through Election Commission partner channels). Until then, we only *review* uploaded documents and must not claim identity is "verified by NID".
- [ ] **Insurance** — passenger and third-party cover requirements for app-based CNG rides.
- [ ] **Office in service area** — reports say ride-sharing companies must have an office in their service area.

## 2a. New vehicle types (Dec 2026) — extra questions

The platform now offers **Motorcycle**, **Noah** and **Hiace** as well as CNG. Each needs its own confirmation:

- [ ] **Motorcycle ride-sharing** — enlistment under the ride-sharing policy (other platforms operate motorcycles under it); helmet rules for rider and passenger; whether a pillion passenger service is allowed in Sylhet. *(Blocking for motorcycles)*
- [ ] **Noah / Hiace intercity trips** — whether app-booked microbus hire between districts falls under the ride-sharing policy, rent-a-car rules, or contract-carriage permits; which permits each microbus needs for travel outside Sylhet; whether a vehicle registered in Sylhet may carry passengers to Dhaka, Chattogram etc. *(Blocking for Noah / Hiace)*
- [ ] **Intercity fares** — whether there is a regulated fare or ceiling for hired microbuses; how tolls (e.g. bridge and highway tolls) and return-trip costs should be shown. The demo intercity fares (Noah ৳300 + ৳35/km, Hiace ৳500 + ৳45/km) are examples only.
- [ ] **Driver hours** — rest rules for long-distance drivers (Sylhet–Dhaka is about 5–6 hours).

### Pre-booking and long-distance motorcycles

- CNG auto-rickshaws are banned from national highways (2015 government order on 22 highways, including Sylhet's, and a later High Court order). The platform therefore keeps **all CNG trips — including pre-bookings — inside Sylhet District**. Confirm with BRTA which roads inside the district CNGs may use (e.g. the Sylhet–Tamabil highway to Jaflong) and restrict routes if needed. *(Blocking for CNG trips that use national highways)*
- **Pre-booked motorcycles can go anywhere in Bangladesh.** Confirm that commercial motorcycle trips between districts are allowed under the ride-sharing enlistment, and any rules on carrying a pillion passenger over long distances. *(Blocking for intercity motorcycles)*
- Pre-bookings are confirmed instantly but only offered to drivers 20 minutes (local) or 60 minutes (intercity) before pickup, so a pre-booking is **not a guarantee** that a driver will be found. The cancellation policy and customer messaging must say so.

### Online payments (Nagad, Rocket, cards)

- [ ] **SSLCOMMERZ merchant account** (store ID and password) — gives Nagad, Rocket, Upay, cards and internet banking through one checkout. *(Blocking for those methods)*
- [ ] Optional direct Nagad merchant API later if fees are lower.
- Payments are marked paid only after SSLCOMMERZ's Order Validation API confirms the transaction and the exact amount; transactions SSLCOMMERZ flags as risky are held.

### Customer voter ID (NID) for Noah / Hiace

The app asks customers for their NID number (plus a verified phone) before a Noah or Hiace booking.

- [ ] Counsel to confirm the **lawful basis** and that the consent wording shown in the app is adequate (EN/বাংলা text in `apps/web/src/i18n/dictionary.ts` → `nid.consent`).
- [ ] Decide the **retention period** for customer NID numbers and how a customer can ask for deletion.
- [ ] We only check the **format** (10, 13 or 17 digits). We must not say an NID is "verified" unless an authorised Election Commission verification service is used.
- Stored encrypted (AES-256-GCM); only the last 4 digits are visible; full number never returned by the API; a keyed hash flags one NID used on several accounts; every add/change is audit-logged.

## 3. Data protection and consumer protection

- [ ] Confirm current Bangladesh personal-data law status and obligations (a dedicated data protection law has been in draft/ordinance form — get counsel's view on what is in force).
- [ ] Digital Security / Cyber Security law obligations for platforms.
- [ ] Consumer Rights Protection Act 2009 — fare transparency, complaints handling, refunds.
- [ ] Retention periods for NID images, trip location history and payment records (the schema supports deletion; the periods need a legal decision).
- [ ] Privacy policy, terms, cancellation policy in **English and বাংলা**, reviewed by counsel.
- [ ] GDPR: **do not assume it applies** just because the founder is in the UK. Counsel to assess whether any EU/UK targeting or processing occurs.

## 4. Questions to send to BRTA Sylhet (in writing)

1. Can a newly registered company enlist as a ride-sharing service provider for **CNG auto-rickshaws only** within Sylhet City Corporation?
2. What is the minimum number of enlisted vehicles required for Sylhet, and can enlistment start with a smaller pilot?
3. Which documents must each CNG and driver provide for vehicle enlistment, and is a valid route permit for hire sufficient?
4. What fare applies to app-booked CNG trips in Sylhet, and is there an official fare chart we can reference?
5. May the platform charge the driver a commission, and is there any cap?
6. Are there reporting, GPS-tracking or data-sharing obligations to BRTA or police?
7. What are the enlistment and renewal fees currently in force?

## 5. Questions for Bangladesh legal counsel

1. Best company structure for a UK-based founder operating in Bangladesh (foreign shareholding, BIDA registration, bank account, repatriation).
2. Contract between Sylhet Ride and CNG drivers/owners (independent contractor terms, commission collection for cash trips, deactivation rules).
3. Liability for incidents during trips, and required insurance.
4. Lawful basis and consent wording for collecting NID and licence images; retention and deletion periods.
5. Whether in-app SOS may be advertised and how it should be worded (currently: contacts saved contacts and support only, **not** emergency services; we display 999 for emergencies).
6. bKash settlement model: platform collects online fares then pays drivers — any payment-service or escrow licensing implications?

## 6. How the software enforces this gate

| Control | Where |
|---|---|
| `DEMO_MODE=true` by default; demo banner on the website | `apps/api/.env.example`, `system_settings.demo_mode`, `HomePage.tsx` |
| Fare configs default to `isDemo=true`; a live (non-demo) fare **requires** a `legalReference` | `POST /api/admin/fare-configs` |
| Service area is a polygon per operating area; bookings outside are rejected | `operating_areas`, `fares/service.ts` |
| Drivers can only go online / accept when `APPROVED` with all required documents verified and unexpired | `core/driver-eligibility.ts`, `bookings/service.ts` |
| Approval impossible until every document is reviewed and consent recorded | `POST /api/admin/drivers/:id/status` |
| Required document list is configurable | `defaults.requiredDriverDocuments` (move to system settings when legal list is confirmed) |
| bKash refuses to run without merchant credentials — never fakes success | `payments/bkash.ts` |
| SMS never reported as sent when no provider is configured | `sms/sms.ts`, `notifications` status `NOT_CONFIGURED` |

## Sources consulted (news reports — verify against official documents)

- The Financial Express — "Ride sharing service policy soon" (2017)
- The Daily Star — "Ride-sharing services get cabinet nod" (2018); "Six companies get BRTA registration" (2019); "Ride-Hailing Services: BRTA allows registered cars to run"
- bdnews24 — "Cabinet approves policy requiring Uber, Pathao to register with BRTA"
- TBS News — "Overcharging: Punishment for CNG auto-rickshaw drivers set to be reinforced" (2025)
- Dhaka Tribune — "BRTA laws and policies remain effective despite…" (Feb 2025)
- Bonik Barta — "Initiative underway to increase CNG autorickshaws in Dhaka"
- Prothom Alo / Dhaka Tribune — National Emergency Service 999
