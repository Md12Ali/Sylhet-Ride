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

## Phase 2 — Complete the customer and driver journeys (web)

- [ ] Ride tracking page `/rides/[id]` — live driver marker, status timeline, cancel, share, pay with bKash, receipt, rating
- [ ] Customer dashboard: profile, trip and payment history, saved places, notifications, complaints, emergency contacts
- [ ] Customer fare-change approval flow (endpoint + UI) — fields already in the schema
- [ ] Driver registration wizard with consent screen and document upload to private storage (signed upload URLs, type/size checks, SHA-256)
- [ ] Driver web dashboard (useful before the app ships): online toggle, offers with countdown, active ride, earnings, document expiry alerts
- [ ] Address search (geocoding) through a server proxy
- [ ] SOS: confirm dialog → notify saved emergency contacts + support, share live link; shows 999
- [ ] Terms / Privacy / Cancellation pages (placeholders until counsel provides text)

## Phase 3 — Admin dashboard

- [ ] `/admin` in the Next.js app: overview KPIs, driver review queue with document viewer (signed URLs, every view audited), bookings, disputes, complaints, fare config editor with version history, commission balances & settlement, settings, audit log viewer
- [ ] Two-person approval for activating live fares (optional)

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
