# Sylhet Ride — Architecture

## Overview

```
                 ┌─────────────────────┐   ┌──────────────────────┐   ┌──────────────────────┐
                 │ Customer website    │   │ Customer app (Expo)  │   │ Driver app (Expo)    │
                 │ Next.js  (apps/web) │   │ apps/customer-app    │   │ apps/driver-app      │
                 └─────────┬───────────┘   └──────────┬───────────┘   └──────────┬───────────┘
                           │  HTTPS REST + Socket.IO (same API for every client)  │
                 ┌─────────▼──────────────────────────▼──────────────────────────▼───────────┐
                 │                         API  (apps/api)  Node.js + Express + TypeScript    │
                 │  auth · fares · bookings · drivers · payments · admin · public · realtime  │
                 └───┬───────────────┬───────────────┬────────────────┬──────────────┬───────┘
                     │               │               │                │              │
              PostgreSQL 16     Private object    Routing          bKash         SMS gateway
              (Prisma ORM)      storage (docs)    OSRM / Google    Tokenized     (BD provider)
                                                                    Checkout
```

All business rules that must be identical everywhere (fares, commission, phone numbers, booking states,
driver eligibility) live in **`packages/core`** — pure TypeScript with unit tests, used by the API,
the website and the mobile apps.

## Repository layout

| Path | What |
|---|---|
| `packages/core` | Money (integer poisha), BD phone normalisation, fare engine, commission split, booking state machine, driver eligibility, geo helpers. 14 unit tests. |
| `apps/api` | REST API, Socket.IO, Prisma schema, SQL constraints, seed. |
| `apps/web` | Customer website (Next.js 15, Tailwind v4, EN/বাংলা). Admin dashboard will live under `/admin` here. |
| `docs/` | This file, legal compliance gate, roadmap. |

## Key design decisions

**Money as integers.** Every amount is integer poisha (৳1 = 100). No floating-point money anywhere. Fare
lines are rounded to the configured step (normally whole taka) so a breakdown always sums to the total.

**Server-side route distance.** The fare is calculated on the server from the routing provider's road
distance. The client never sends a distance. Each estimate is stored (`fare_estimates`) with a 10-minute
expiry and can be used for one booking only; if an admin changes fares in between, booking is refused
until the customer sees the new price.

**Race-safe acceptance.** Accepting a ride is a single conditional `UPDATE … WHERE status='SEARCHING' AND driverId IS NULL`.
Tested against PostgreSQL 16 with 20 simultaneous accepts: exactly one succeeds. Partial unique indexes
(`prisma/sql/constraints.sql`) also stop a customer having two active bookings and a driver holding two
active rides — enforced by the database, not just code.

**Idempotency.** Booking creation takes a client idempotency key (unique per customer). Retrying on a
bad mobile network returns the same booking. Payments are flipped to `PAID` with a conditional update,
and the ledger has a unique `(bookingId, type)` so a trip can never be booked into the ledger twice.

**Honest money flow.**
- *Cash*: trip completes → payment `AWAITING_CASH` → driver confirms → `CASH_CONFIRMED` → ledger records
  commission as **OUTSTANDING** (driver owes platform). Admin records settlements when cash is actually received.
- *bKash*: the browser callback is never trusted. The server queries bKash, checks status `Completed`,
  amount and payment ID, and only then marks `PAID` and credits the driver's earning. A reconciliation
  job re-queries stuck payments. Without merchant credentials the endpoint returns "not available".

**Privacy.**
- NID and licence numbers are encrypted at rest (AES-256-GCM); only the last 4 digits are kept for display.
- Document files go to *private* object storage, referenced by key — never public URLs.
- Customers see driver name, rating and CNG number only. Drivers see the customer's first name only.
- Logs redact phone numbers, OTPs, tokens and IDs.
- Driver location is cleared when they go offline; trip-room sockets are closed when a ride ends.
- Audit log table is append-only (database trigger).

**Auth.** Phone OTP (HMAC-hashed, 5-minute expiry, 5 attempts, 60 s resend cooldown, 5/hour cap, single-use
via atomic consume). 15-minute JWT access tokens; rotating refresh tokens stored as hashes with reuse
detection (reusing an old token revokes the whole session family). Web keeps the refresh token in an
httpOnly SameSite=strict cookie; mobile apps keep it in secure storage. Admin permissions are re-read from
the database on every request.

**Real-time.** Socket.IO pushes offers, status changes and driver location. All state changes go through
REST, so a dropped connection loses nothing — clients re-fetch on reconnect. Driver location updates are
throttled (≥5 s or ≥30 m) to control server and database load.

## API surface (v0.1)

| Method | Path | Who |
|---|---|---|
| POST | `/api/auth/otp/request`, `/api/auth/otp/verify`, `/api/auth/refresh`, `/api/auth/logout`; GET `/api/auth/me` | anyone / signed in |
| GET | `/api/public/config`, `/api/public/share/:token` | public |
| POST | `/api/fares/estimate` | public (rate-limited) |
| POST/GET | `/api/bookings`, `/api/bookings/active`, `/api/bookings/:id`, `…/:id/cancel`, `…/:id/share`, `…/:id/review` | customer |
| GET/POST | `/api/driver/me`, `/me/availability`, `/me/location`, `/me/rides`, `/me/earnings`, `/rides/:id/accept`, `/rides/:id/status`, `/rides/:id/cash-received` | driver |
| POST/GET | `/api/payments/bkash/create`, `/api/payments/bkash/callback` | customer / bKash redirect |
| * | `/api/admin/dashboard`, `/fare-configs`, `/drivers`, `/drivers/:id/status`, `/documents/:kind/:id/review`, `/bookings`, `/driver-balances`, `/drivers/:id/commission-settlement`, `/reports/commission.csv`, `/settings/:key` | admin (permission-based) |

## Hosting (cost-effective, portable)

| Part | Development | Launch suggestion |
|---|---|---|
| API | local / Render | Render or Railway web service (Singapore region, closest to BD), or a VPS (e.g. Hetzner/DigitalOcean Singapore) with Docker |
| Database | Docker Postgres | Managed Postgres (Neon / Render / Supabase), daily backups + point-in-time recovery |
| Website | `next dev` | Vercel, Netlify or Render |
| Documents | — | S3-compatible private bucket (Cloudflare R2 / Backblaze B2) with short-lived signed URLs for admins only |
| Routing | public OSRM demo server (dev only) | **Self-hosted OSRM** with the Bangladesh OpenStreetMap extract on a small VPS, or Google Routes API (billed per request) |
| Map tiles | OpenStreetMap | Commercial tile provider (MapTiler, Stadia, etc.) — OSM's own tile servers are not for production apps |

Nothing is tied to one host: the API is a plain Node process, the database is standard PostgreSQL.
