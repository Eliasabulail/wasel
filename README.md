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

Open http://localhost:3000 and pick a demo role (all passwords `demo1234`):

| Role | Email |
|---|---|
| Platform admin | admin@wasel.ps |
| Company owner | owner@wasel.ps |
| Dispatcher | dispatch@wasel.ps |
| Accountant | accounts@wasel.ps |
| Driver | yousef@wasel.ps (also ahmad@, sami@) |
| Merchant Souqly | merchant@souqly.ps |
| Merchant ToyMarket | merchant@toymarket.ps |
| Second tenant (Hebron Fast) | dispatch@hebronfast.ps |

Demo recipient tracking link: http://localhost:3000/track/demo-omar-tracking-token
(TRK-10481, Omar S., COD ₪85, delivery code 4815 — shown on the tracking page).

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

- **Database**: in-memory repository behind an interface
  (`apps/api/src/domain.ts` `Repository`, seed in `store.ts`). Data resets on
  API restart. Next layer: Supabase Postgres + Drizzle migrations + RLS,
  Supabase Auth replacing demo login, Storage for proof photos.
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
apps/api        NestJS REST API (/v1, Swagger at /docs)
packages/shared Types, money, lifecycle transition table
screenshots/    Mobile (390px) screenshots of the signature screens
```

State: TanStack Query for server data, Zustand for UI state (language, auth,
offline queue) only.
