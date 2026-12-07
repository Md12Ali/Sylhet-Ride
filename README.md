# Sylhet Ride

**Your City. Your Ride. Your Fare.** — a CNG auto-rickshaw booking platform for Sylhet, Bangladesh.

> ⚠️ **Demo mode.** Fares in this repository are examples, not official rates. Real bookings must not be
> switched on until the items in [`docs/LEGAL_COMPLIANCE.md`](docs/LEGAL_COMPLIANCE.md) are confirmed.

## What's here

| Folder | Contents |
|---|---|
| `packages/core` | Shared business logic: fares, commission, BD phone numbers, booking states, driver eligibility (unit-tested) |
| `apps/api` | Node.js + Express + Prisma + PostgreSQL API with Socket.IO live updates |
| `apps/web` | Website — Next.js 15, Tailwind CSS v4, English / বাংলা: booking, ride tracking (`/rides/:id`), customer account (`/account`), driver dashboard (`/driver`), admin (`/admin`) |
| `docs` | [Architecture](docs/ARCHITECTURE.md) · [Legal compliance gate](docs/LEGAL_COMPLIANCE.md) · [Roadmap](docs/ROADMAP.md) |

## Run it locally

Requirements: Node.js 20+, pnpm 9, Docker (for PostgreSQL).

```bash
pnpm install

# 1. Database
pnpm db:up                                   # starts PostgreSQL in Docker
cp apps/api/.env.example apps/api/.env       # then fill in the secrets (see below)
cp apps/web/.env.example apps/web/.env.local

# 2. Schema, constraints and demo data
pnpm --filter @sylhet-ride/api prisma:generate
pnpm db:migrate                              # creates tables + applies prisma/sql/constraints.sql
SEED_ADMIN_PHONE=01XXXXXXXXX pnpm db:seed     # Sylhet City area, DEMO fares, admin roles

# 3. Start
pnpm dev:api                                 # http://localhost:4000
pnpm dev:web                                 # http://localhost:3000

# Tests
pnpm test
```

Generate the secrets in `apps/api/.env`:

```bash
openssl rand -base64 48   # JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, OTP_HMAC_SECRET (one each)
openssl rand -base64 32   # FIELD_ENCRYPTION_KEY
```

**Demo login on Render:** with `DEMO_MODE=true` and no SMS provider, the login page shows the 6-digit code on screen
so the site can be tested. Admin accounts never get an on-screen code — theirs is printed to the API service's log on Render.
Set `SEED_ADMIN_PHONE` on the API service to make your number the first super-admin.

**Logging in during development:** with no SMS provider configured, the API prints the OTP to its console
(development only) and tells the website that no SMS was sent.

**bKash:** leave the `BKASH_*` variables empty and bKash shows as unavailable. Fill in sandbox credentials
from bKash merchant onboarding to test the full checkout. Production needs an approved merchant account.

## Principles

- Money is integer poisha; fares come from server-side road distance; customers approve any fare change.
- The database enforces one active ride per customer and per driver; accepting a ride is atomic.
- Payments are only marked paid after the server verifies them with bKash; cash commission is recorded as owed, not received.
- NID/licence numbers are encrypted; documents are private; logs are redacted; admin actions are audited.
- Nothing claims an SMS, push or payment succeeded unless it did.
