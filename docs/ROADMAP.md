# Sylhet Ride — Roadmap

## ✅ Phase 1 — Foundation (this branch)

- Monorepo (pnpm workspaces), shared `@sylhet-ride/core` with 14 passing unit tests
- Full PostgreSQL schema: all 29 tables from the brief, plus `refresh_tokens` and `idempotency_records`
- Database-level safety rules (partial unique indexes, CHECK constraints, append-only audit log) — tested on PostgreSQL 16
- API: OTP login, fare estimates, booking lifecycle, race-safe driver acceptance, cash confirmation,
  commission ledger, bKash Tokenized Checkout (server-verified), admin fares / drivers / bookings /
  balances / CSV export / settings, Socket.IO live updates, trip sharing, reviews
- Customer website: homepage with booking card, map picker, fare breakdown, EN/বাংলা, login with OTP
- Legal compliance gate document; demo mode on by default

## ✅ Phase 1b — Coverage and vehicle types (Dec 2026)

- Whole of Sylhet District: 13 upazilas, 93 unions, landmarks; live OpenStreetMap search for villages
- Vehicle types: CNG, Motorcycle (Sylhet District) and Noah, Hiace (anywhere in Bangladesh, all 64 districts)
- One estimate shows the fare for every vehicle; drivers only receive rides for their vehicle type
- Customer voter ID (NID) + verified phone required for Noah / Hiace, stored encrypted
- Pre-booking (up to 30 days ahead, Bangladesh time) for airports, hospitals and sightseeing; dispatched to drivers before pickup
- Payment options: cash, bKash, and Nagad / Rocket / cards via SSLCOMMERZ (online methods switch on when merchant credentials are added)
- Live on Render (website + API) with a Neon PostgreSQL database

## ✅ Phase 2 — Customer and driver journeys on the website (Dec 2026)

- [x] Demo login: with no SMS gateway, demo mode shows the OTP on screen (admin codes go to the private server log only)
- [x] Ride tracking page `/rides/[id]` — live driver marker, status timeline, trip PIN, driver photo / rating / vehicle number, call driver, share trip, SOS, cancel with reason, bKash / SSLCOMMERZ payment, rating, report a problem
- [x] Trip PIN (like Pathao / Uber): driver can't start the trip without the passenger's 4-digit PIN
- [x] SOS: one-tap 999, safety ticket for staff, SMS with live trip link to up to 5 emergency contacts (honest sent count)
- [x] Customer account `/account`: active ride, pre-bookings, ride history, emergency contacts, saved places ("ride here"), complaints with replies, notifications, profile
- [x] Public trip-sharing page `/share/[token]`
- [x] Driver registration: details + vehicle (type, reg. no., model, year), document upload (private DB storage, type/size/magic-byte checks, SHA-256), consent, submit
- [x] Required documents per vehicle type (motorcycles: no fitness / route permit); optional BRTA ride-sharing enlistment + insurance
- [x] Driver dashboard `/driver`: online toggle with GPS + screen wake-lock, nearby offers with distance / fare / payment, accept, arriving → arrived → PIN → start → complete, cash received, cancel with reason, rate passenger, earnings & commission balance, document expiry
- [x] Two-way phone contact during a live ride; two-way ratings
- [x] Terms / Privacy / Cancellation pages (drafts — need a lawyer's review)

## ✅ Phase 3 — Admin dashboard (Dec 2026)

- [x] `/admin`: KPIs + work queues (SOS, drivers to review, documents, complaints), driver review file with audited document viewer, verify / reject documents, approve / more info / suspend, bookings with cancel, customers with suspend, complaints & SOS with replies and internal notes, fare versions (create / activate), commission balances & settlement, CSV export, settings (demo mode, pause bookings, timeouts, radius, support contact), audit log
- [ ] Two-person approval for activating live fares (optional)

## Next up

- [ ] SMS gateway (e.g. SSL Wireless, BulkSMSBD, Alpha SMS) — required before demo mode can be switched off
- [ ] bKash and SSLCOMMERZ merchant credentials (sandbox first)
- [ ] Promo codes / referral credit, scheduled-ride reminders, driver incentives
- [ ] Masked calling (hide real numbers) through a BD telecom VoIP provider
- [ ] Offline ride linking (like Pathao Connect) for street-hailed CNGs

## Phase 4 — Mobile apps (Expo, same API)

- [ ] `apps/customer-app` — booking, tracking, payments, push notifications
- [ ] `apps/driver-app` — background location while online/on a trip only, offer alerts, navigation hand-off, earnings
- [ ] Push notifications (Expo / FCM) wired into `notifications` with honest delivery status
- [ ] Offline-tolerant location queue for weak networks

## Phase 5 — Production hardening

- [ ] Automated API integration tests against a real Postgres (Testcontainers) — acceptance race, idempotency, payments
- [ ] Self-hosted OSRM with Bangladesh extract; commercial map tiles
- [ ] Redis for rate limits, Socket.IO adapter and background jobs when running more than one API instance
- [ ] Backups, monitoring, alerting, incident-response runbook
- [ ] Security review / penetration test before go-live
- [ ] Switch off demo mode **only** after `docs/LEGAL_COMPLIANCE.md` blocking items are signed off
