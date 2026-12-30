-- Minimal Supabase Auth compatibility layer for isolated PostgreSQL CI.
-- This database is disposable and contains only synthetic test identities.
create role anon nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (
  id uuid primary key,
  aud text,
  role text,
  email text unique,
  encrypted_password text,
  email_confirmed_at timestamptz,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- Supabase provides this event-trigger function at project level. CI supplies a
-- no-op compatible function so the migration's ACL hardening is exercised.
create function public.rls_auto_enable()
returns event_trigger
language plpgsql
as $$
begin
  null;
end;
$$;

create event trigger seaas_ci_rls_auto_enable
  on ddl_command_end
  execute function public.rls_auto_enable();
