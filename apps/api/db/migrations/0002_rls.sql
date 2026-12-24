-- Row-level security + restricted app role (requirements section 11).
--
-- The API connects with DATABASE_URL (on Supabase that is the postgres role
-- through the pooler, which owns the tables and would bypass RLS). To make
-- RLS real, PostgresRepository runs every operation in a transaction that
-- does SET LOCAL ROLE wasel_app and sets app.tenant_id / app.platform_admin
-- with set_config(..., true) (transaction-local, safe with the Supabase
-- pooler in transaction mode). If SET ROLE is not permitted for the
-- connecting role, the API logs a warning at boot and falls back to
-- service-layer tenant filtering only; it never fails to start over this.
--
-- Migrations and seeding run as the connecting (owner) role, before any
-- SET ROLE, so they are not blocked by these policies.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'wasel_app') then
    create role wasel_app nologin;
  end if;
end $$;

-- Let the connecting role switch into wasel_app. On Postgres 16+ the role
-- creator already has this; on older versions this grant is needed. If the
-- connecting role cannot grant it, continue (API probes and falls back).
do $$
begin
  execute format('grant wasel_app to %I', current_user);
exception when others then
  raise notice 'could not grant wasel_app to %: %', current_user, sqlerrm;
end $$;

grant usage on schema public to wasel_app;
grant select, insert, update, delete on all tables in schema public to wasel_app;
grant usage, select on all sequences in schema public to wasel_app;
alter default privileges in schema public
  grant select, insert, update, delete on tables to wasel_app;
alter default privileges in schema public
  grant usage, select on sequences to wasel_app;

-- Supabase exposes tables through its Data API roles; keep them out entirely.
-- The API only ever connects directly with DATABASE_URL.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on all tables in schema public from authenticated';
    execute 'revoke all on all sequences in schema public from authenticated';
  end if;
end $$;

-- Tenant isolation policy for every business table. A row is visible and
-- writable only when the transaction set app.tenant_id to its tenant, or
-- app.platform_admin = 'true' (platform admin, auth and public-tracking
-- lookups, which the service layer scopes itself).
do $$
declare
  t text;
  business_tables text[] := array[
    'branches','users','memberships','merchants','api_keys','webhooks',
    'webhook_deliveries','zones','price_rules','shipments','shipment_events',
    'proofs','cash_collections','driver_handovers','settlements',
    'settlement_items','subscriptions','invoices','payments','notifications',
    'audit_log','client_events','sync_conflicts','change_time_requests',
    'auth_sessions','knowledge_chunks'
  ];
begin
  foreach t in array business_tables loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists tenant_isolation on %I', t);
    execute format(
      'create policy tenant_isolation on %I for all '
      || 'using (current_setting(''app.platform_admin'', true) = ''true'' '
      || '  or tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')) '
      || 'with check (current_setting(''app.platform_admin'', true) = ''true'' '
      || '  or tenant_id = nullif(current_setting(''app.tenant_id'', true), ''''))',
      t);
  end loop;
end $$;

-- Tenants itself: a tenant row is visible only to itself or platform admin.
alter table tenants enable row level security;
drop policy if exists tenant_isolation on tenants;
create policy tenant_isolation on tenants for all
  using (current_setting('app.platform_admin', true) = 'true'
    or id = nullif(current_setting('app.tenant_id', true), ''))
  with check (current_setting('app.platform_admin', true) = 'true'
    or id = nullif(current_setting('app.tenant_id', true), ''));
