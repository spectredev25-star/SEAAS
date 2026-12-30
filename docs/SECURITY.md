# SEAAS — Security baseline (Build 02)

## Implemented safeguards

- Supabase Auth email/password only; no public sign-up UI.
- Server-side token-hash verification for invite, email confirmation and recovery; PKCE callback exchange remains available with canonical-origin redirect validation.
- Cookie sessions managed by `@supabase/ssr`; Next.js 16 Proxy refreshes via `getClaims()`.
- Protected server operations validate identity with `getUser()`, confirmed email, active profile and active membership.
- Generic sign-in and recovery responses reduce account enumeration.
- Password input is preserved verbatim; only email addresses are trimmed and normalized.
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
- Department-scoped permissions require both the exact department and institution.
- Institution administrators are institution-scoped.
- Platform administrators receive platform permissions only; platform directory read does not grant academic-record access.
- Users can read only their own membership rows.
- Users cannot write their own role, membership, institution scope, department scope or account status.
- An unverified, pending, suspended, disabled or unprovisioned account fails closed.

## Database security and tests

All seven application tables in `public` have RLS enabled. Authenticated table grants are read-only except profile updates to `full_name` and `avatar_url`. No anonymous table grants are issued. RLS policies use `TO authenticated` and explicit ownership or scope predicates.

The `private` schema must not be added to PostgREST's exposed schemas. Its SECURITY DEFINER functions run with an empty search path and fully qualified object names. Do not move them into `public` or grant execution to `anon`.

`supabase/tests/rls_authz.sql` exercises separate transaction-scoped test identities for department administrators, lecturers, institution administrators and platform administrators. It checks profile and membership isolation, cross-department and cross-institution denial, role-scope constraints, duplicate membership prevention, write-grant denial, and the requirement to pair department IDs with institution IDs. The script ends with `ROLLBACK`; it was executed against the empty SEAAS project and the fixture counts were verified to be zero afterward. The SQL test is currently a manual database test, not part of GitHub Actions.

## Security issue found during project inspection

Supabase's initial project contained a `public.rls_auto_enable()` SECURITY DEFINER event-trigger function named `ensure_rls`. It is owned by `postgres`, uses the fixed `pg_catalog, pg_temp` search path, and automatically enables RLS on newly created public tables. The Security Advisor initially flagged its default EXECUTE ACL. Build 02 revoked EXECUTE from `PUBLIC`, `anon` and `authenticated`. A transaction-scoped probe confirmed the event trigger still automatically enabled RLS after the revoke. The Security Advisor no longer reports the two SECURITY DEFINER execution warnings. Do not re-grant client EXECUTE or expose this event-trigger function as an application RPC.

## Required before production

- Verify Supabase Auth has public sign-ups disabled and email confirmation enabled.
- Configure production SMTP, email templates, URL allow-list, rate limits and CAPTCHA/abuse controls.
- Configure HTTPS/HSTS at the deployment edge.
- Add secret scanning and dependency update automation.
- Review and pin third-party GitHub Actions to immutable SHAs.
- Add a Content Security Policy after confirming all required origins.
- Run the RLS SQL integration test against a dedicated isolated test database in the release pipeline before real academic data is stored.
- Add route/action authorization tests for every new resource and operation.
- Define audit logging, retention, backup, recovery and incident response before real examination data is loaded.

## Current limitations

No admin invitation UI or Admin API client is provided. Account invitations and membership provisioning use a documented trusted-operator procedure. Course-specific assignments are deferred until course tables exist. There are no academic records or student-facing features in this build.
