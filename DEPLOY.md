# Deploying Wasel واصل (deployed 24 Dec 2026)

Same pattern as Souqly/ToyMarket: web on Vercel, API on Render.
**Live (private test):** web https://wasel-sage.vercel.app · API https://wasel-api-9ozs.onrender.com · repo https://github.com/Eliasabulail/wasel (public, demo passwords visible — do not share the live URL publicly).

## API on Render

1. Push this folder to a GitHub repo.
2. Render Dashboard → New → Blueprint → connect the repo (`render.yaml` is ready).
3. Set `WEB_ORIGIN` to the Vercel web origin (no trailing slash) after step below,
   then redeploy.

Free tier notes: the service sleeps after ~15 min idle (~1 min wake), and
in-memory demo data resets on every restart/sleep. Fine for a private test,
not for a pilot with a real delivery company — wire Supabase first (README).

## Web on Vercel

1. Import the same repo in Vercel, root directory `apps/web`.
2. Set env `NEXT_PUBLIC_API_URL` to the Render API URL (e.g.
   `https://wasel-api.onrender.com`).
3. Deploy, then set `WEB_ORIGIN` on Render to the Vercel URL and redeploy the API.

## Before any public launch

- Replace demo auth (`demo1234` accounts are public knowledge in this repo)
  with Supabase Auth; remove the demo role switcher.
- Move the repository to Supabase Postgres with row-level security and a
  restricted API role (requirements §11).
- Rotate/issue real merchant API keys and webhook secrets.
- Lahza merchant approval for subscription billing (pilot can invoice manually).
