# Deploying Wasel واصل (deployed 24 Dec 2026)

Same pattern as Souqly/ToyMarket: web on Vercel, API on Render.
**Live (private test):** web https://wasel-sage.vercel.app · API https://wasel-api-9ozs.onrender.com · repo https://github.com/Eliasabulail/wasel (public — no credentials in the repo; admin login comes from Render env vars only).

## API on Render

1. Push this folder to a GitHub repo.
2. Render Dashboard → New → Blueprint → connect the repo (`render.yaml` is ready).
3. Set `WEB_ORIGIN` to the Vercel web origin (no trailing slash) after step below,
   then redeploy.

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` on the `wasel-api` service (declared
in `render.yaml`, values only in Render — never in the repo or chat). On
boot the API creates/promotes that platform admin; an existing account's
password is never reset by a redeploy. Without these vars and with no
users, login fails closed. Change the initial password in-app
(Settings → Change password) right after first login.

Free tier notes: the service sleeps after ~15 min idle (~1 min wake). With
`DATABASE_URL` set (below) data persists across restarts; without it the
API runs in-memory and resets on every restart/sleep (the admin
re-bootstraps from env, so a changed password reverts to the env value
until the database is wired).

## Database on Supabase (Postgres)

1. Create a new Supabase project (free tier is fine for the pilot test).
2. In the Supabase dashboard open **Connect** and copy the **transaction
   pooler** connection string (port 6543). It looks like
   `postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres`.
   Use the pooler, not the direct connection: Render has no IPv6 route to
   the direct host on free tiers, and the pooler is what the API is tuned
   for (small pool, transaction-local tenant settings).
3. On Render, set env vars on the `wasel-api` service (already declared in
   `render.yaml`, values only in Render — never in the repo or chat):
   - `DATABASE_URL` = the pooler connection string from step 2
   - `SUPABASE_URL` = `https://<project-ref>.supabase.co`
   - `SUPABASE_ANON_KEY` = the project's anon/publishable key (not used by
     the API yet; reserved for Supabase Auth/Storage later). Never put the
     service-role key in the web app.
4. Redeploy the API. On first boot it applies the SQL migrations in
   `apps/api/db/migrations/` (tracked in `schema_migrations`, safe to
   re-run), seeds nothing, bootstraps the platform admin from
   `ADMIN_EMAIL`/`ADMIN_PASSWORD`, and logs whether row-level security is
   active. Check `GET /health` — `storage` should read
   `postgres (Supabase)`.
5. Log in as the admin, change the password, then create the first
   company (More → Create company) with its owner account.

Security notes:

- Every business table has `tenant_id` and RLS enabled with a
  tenant-isolation policy keyed on `app.tenant_id` /
  `app.platform_admin` transaction settings. The API connects as the
  Supabase `postgres` role (table owner, bypasses RLS by itself), so each
  repository transaction does `SET LOCAL ROLE wasel_app` (a restricted,
  no-login role created by migration 0002) to make the policies apply.
  Transaction-local settings are safe with the pooler in transaction mode.
  If `SET ROLE` is ever not permitted, the API logs a warning and relies on
  service-layer tenant filtering instead of failing to start.
- Migration 0002 also revokes table access from Supabase's `anon` and
  `authenticated` Data API roles; the API only connects directly.
- Free Supabase projects pause after about a week idle (the API then fails
  to connect until the project is restored from the dashboard) and have no
  automatic backups on the free plan — upgrade or export regularly before
  relying on it for a real delivery company.

## Web on Vercel

1. Import the same repo in Vercel, root directory `apps/web`.
2. Set env `NEXT_PUBLIC_API_URL` to the Render API URL (e.g.
   `https://wasel-api.onrender.com`).
3. Deploy, then set `WEB_ORIGIN` on Render to the Vercel URL and redeploy the API.

## Before any public launch

- Provision Supabase and set `DATABASE_URL` (above) so data and password
  changes persist across restarts; consider Supabase Auth later.
- Change the admin initial password in-app and rotate `ADMIN_PASSWORD`
  in Render afterwards (it is only a bootstrap value).
- Rotate/issue real merchant API keys and webhook secrets.
- Lahza merchant approval for subscription billing (pilot can invoice manually).
