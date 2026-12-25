# Wasel واصل — Delivery Tracking SaaS (MVP)

Multi-tenant last-mile delivery for Palestine: dispatcher board, driver PWA with
offline queue, recipient tracking, COD cash handovers and merchant settlements.
English + Arabic (RTL). Currencies ILS / JOD / USD (integer minor units, JOD has
3 decimals, never summed across currencies).

Built from "Delivery Tracking SaaS Requirements" draft v0.1 (24 Dec 2026).

## Run locally

```bash
pnpm install
pnpm dev          # API on :4000, web on :3000
```

There is **no demo data and no seeded account**. A fresh install starts
empty; the only login is the platform admin bootstrapped from environment
variables at API boot:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='<choose-a-strong-one>' pnpm dev
```

- If `ADMIN_EMAIL`/`ADMIN_PASSWORD` are unset and no users exist, login
  fails closed (a warning is logged; no default credentials work).
- Bootstrap is idempotent: restarts/redeploys never duplicate the admin or
  reset a password changed in-app (Settings → Change password). Passwords
  are stored as salted scrypt hashes.
- The admin creates companies (More → Create company, with an owner
  account + starter price rules), adds merchants and staff accounts with
  initial passwords they set; everyone can change their own password.
- Without `DATABASE_URL` the API runs in-memory: everything resets on
  restart (the admin re-bootstraps from env, so a changed password reverts
  to the env value). With `DATABASE_URL` set it uses Postgres (Supabase)
  through Drizzle: on boot it applies pending SQL migrations from
  `apps/api/db/migrations/` (idempotent, tracked in `schema_migrations`)
  and seeds nothing. `GET /health` reports which storage is active
  (`in-memory` or `postgres (Supabase)`). See DEPLOY.md for provisioning.

API docs (OpenAPI/Swagger): http://localhost:4000/docs

## Verify

```bash
pnpm test         # state machine, tenant isolation, COD/settlement math, offline sync
pnpm typecheck
pnpm build
```

## What's real in this MVP

- Roles + tenant isolation enforced in the API (cross-tenant = 404), merchant
  sees only own shipments, driver only assigned stops.
- Shipment lifecycle exactly per requirements §4, server-side transitions,
  immutable event history, failed-attempt reasons, max 3 attempts, proof of
  delivery (one-time code / signature canvas / photo placeholder) + COD amount
  required to deliver.
- Create by form, CSV import, or merchant API key (`x-api-key`, hashed at rest,
  shown once) with idempotency keys. Printable label with QR code.
- Delivery fee from zone + service + weight price rules.
- Dispatcher board with "Needs you now" exceptions, filters, bulk assign.
- Driver management (Drivers tab for admin/owner/dispatcher; accountant
  read-only; the Driver stops tab exists only for driver accounts): list with
  search + status/zone/company filters, create/edit (phone, zone, vehicle,
  plate), activate/deactivate (blocks login + assignment, returns assigned
  parcels to the pool), admin password reset, driver detail with today's
  stops, assign/unassign, performance, failure reasons, cash held per
  currency and handovers.
- Driver PWA: ordered stops, call/navigate, scan-or-type tracking code,
  offline queue (localStorage + online/offline toggle + `navigator.onLine`)
  syncing via `POST /v1/driver/sync` with client event IDs, dedupe and
  conflict flagging for the dispatcher instead of overwriting.
- Public tracking by secret token: minimal data (no recipient phone/address),
  timeline, COD amount to have ready, call driver, change-time request.
- COD collections with differences, driver end-of-day handover
  (expected vs received) with accountant approval, merchant settlement
  statements (COD minus fees, per currency).
- Signed status webhooks (`x-wasel-signature: sha256=…`) with a visible
  delivery log; failures are logged, not hidden.
- Reports: success rate, failure reasons, driver performance, COD ageing.
- In-app notification log on status changes.

## What's stubbed (honest list — next layers)

- **Database**: Postgres layer built (Drizzle schema in
  `apps/api/src/db/schema.ts`, versioned SQL migrations + row-level security
  in `apps/api/db/migrations/`, `PostgresRepository` env-gated by
  `DATABASE_URL`; in-memory stays the default when unset). Every
  business table carries `tenant_id`; each repository call runs in a
  transaction that sets `app.tenant_id` and, when permitted,
  `SET LOCAL ROLE wasel_app` so the RLS policies actually apply (the API
  logs at boot whether RLS is active or bypassed by the owner connection).
  Auth is email + salted-scrypt password with hashed session tokens and
  in-app change-password; Supabase Auth and Storage for proof photos are
  later layers.
- **Email/push/SMS**: logged as `email_stub` / `push_stub` notification
  entries, not sent. iPhone web push needs home-screen install.
- **Billing**: `POST /v1/billing/webhook` returns a stub response; Lahza
  subscription billing is not wired. Pilot = manual invoices / bank transfer.
- **Live GPS**: driver screen shows a stylized route map; location is not
  tracked (a PWA cannot track reliably in the background — see requirements §5).
- **Photo proof**: file name is recorded; upload to Supabase Storage comes
  with the database layer.
- **AI assistant** (requirements §8): not in this MVP.

## Layout

```
apps/web        Next.js + React + TypeScript + Tailwind PWA
apps/api        NestJS REST API (/v1, Swagger at /docs); db/migrations = SQL migrations
packages/shared Types, money, lifecycle transition table
screenshots/    Mobile (390px) screenshots of the signature screens
```

State: TanStack Query for server data, Zustand for UI state (language, auth,
offline queue) only.
