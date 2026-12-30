# SEAAS — Security baseline (Build 02)

## Implemented safeguards

- Supabase Auth email/password only; no public sign-up UI.
- Server-side PKCE callback exchange and same-origin redirect validation.
- Cookie sessions managed by `@supabase/ssr`; Next.js 16 Proxy refreshes via `getClaims()`.
- Protected server operations validate identity with `getUser()`, confirmed email, active profile and active membership.
- Generic sign-in and recovery responses reduce account enumeration.
- No credentials or tokens are logged.
- No service-role or secret key is referenced or exposed.
- Role, permission and membership changes have no authenticated write grants.
- Profiles are readable by their owner; users can update only display name and avatar URL.
- All seven public application tables have RLS enabled.
- SECURITY DEFINER helpers use an empty search path, qualified references, restricted execution and a non-exposed schema.
- Membership foreign keys and a trigger enforce institution/department consistency and role scope.
- SQL uses static statements and parameterised Supabase query builder calls; no untrusted SQL concatenation or dynamic SQL is present.

## Authorization invariants

- Lecturer permissions do not include department administration.
- Department-scoped permissions require the exact department and institution.
- Institution administrators are institution-scoped.
- Platform administrators receive platform permissions only; platform directory read does not grant academic-record access.
- Users can read only their own membership rows.
- Users cannot write their own role, membership, institution scope, department scope or account status.
- An unverified, pending, suspended, disabled or unprovisioned account fails closed.

## Database security

All seven application tables in `public` have RLS enabled. Authenticated table grants are read-only except profile updates to `full_name` and `avatar_url`. No anonymous table grants are issued. RLS policies use `TO authenticated` and explicit ownership or scope predicates.

The `private` schema must not be added to PostgREST's exposed schemas. Its SECURITY DEFINER functions run with an empty search path and fully qualified object names. Do not move them into `public` or grant execution to `anon`.

## Security issue found during project inspection

Supabase's initial project contained a `public.rls_auto_enable()` SECURITY DEFINER event-trigger function named `ensure_rls`. The function is owned by `postgres`, has a fixed `pg_catalog, pg_temp` search path, and automatically enables RLS on newly created public tables. Supabase's Security Advisor flags its default EXECUTE ACL for anon/authenticated. It is an event-trigger handler (not an application RPC) and was not modified because it is platform-provisioned and changing its privileges could interfere with automatic RLS enforcement. Recheck this advisory after migration deployment; do not treat it as an app authorization helper.

## Required before production

- Verify Supabase Auth has public sign-ups disabled and email confirmation enabled.
- Configure production SMTP, email templates, URL allow-list, rate limits and CAPTCHA/abuse controls.
- Configure HTTPS/HSTS at the deployment edge.
- Add secret scanning and dependency update automation.
- Review and pin third-party GitHub Actions to immutable SHAs.
- Add a Content Security Policy after confirming all required origins.
- Add database-backed RLS tests using separate authenticated identities in an isolated test database before storing real academic data.
- Add route/action authorization tests for every new resource and operation.
- Define audit logging, retention, backup, recovery and incident response before real examination data is loaded.

## Current limitations

No admin invitation UI or Admin API client is provided. Account invitations and membership provisioning use a documented trusted-operator procedure. Course-specific assignments are deferred until course tables exist. There are no academic records or student-facing features in this build.
