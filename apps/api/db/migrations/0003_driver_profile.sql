-- Driver profile fields on users (phone/zone/vehicle/plate, active flag,
-- last activity). Idempotent: safe to re-run.
alter table users add column if not exists phone text;
alter table users add column if not exists zone text;
alter table users add column if not exists vehicle text;
alter table users add column if not exists plate text;
alter table users add column if not exists active boolean not null default true;
alter table users add column if not exists last_activity_at timestamptz;
