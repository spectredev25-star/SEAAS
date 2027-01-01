# SEAAS — Security baseline (Build 03)

## Implemented safeguards

- Supabase Auth email/password only; no public sign-up UI.
- New invitation links use a `TokenHash` in the URL fragment and require an explicit recipient button press before `verifyOtp()` runs. GET requests and email link scanners do not consume the token. A compatibility path remains for older default implicit-flow links; PKCE exchange remains isolated to `/auth/callback`.
- Cookie sessions managed by `@supabase/ssr`; Next.js 16 Proxy refreshes via `getClaims()`.
- Protected server operations validate identity with `getUser()`, confirmed email, active profile and active membership.
- Generic sign-in and recovery responses reduce account enumeration.
- Password input is preserved verbatim; only email addresses are trimmed and normalized.
- No credentials or tokens are logged.
- No privileged Supabase credential is tracked in Git or exposed in browser bundles. The invitation Route Handler reads `SUPABASE_SECRET_KEY` only from the server environment for the protected Admin API call; the student-photo Edge Function reads its own privileged credential only from Supabase-managed function secrets. Neither credential is returned to clients or logged. The server key must never use a `NEXT_PUBLIC_` prefix.
- Role, permission and membership changes have no authenticated write grants. The one-time first department administrator bootstrap is a trusted psql-only transaction, not a public endpoint. Subsequent membership activation remains operator-only until a scoped administrator workflow is implemented.
- Profiles are readable by their owner; users can update only display name and avatar URL. The lecturer-directory RPC exposes only verified active lecturer/coordinator identity fields to administrators with matching assignment permissions.
- All public application tables have RLS enabled, including all five Build 03 academic tables. Shared academic sessions and semesters are writable only by institution administrators; department administrators have read-only calendar access.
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

All public application tables (including the five Build 03 academic tables) have RLS enabled. Authenticated table grants are read-only except profile updates to `full_name` and `avatar_url`. No anonymous table grants are issued. RLS policies use `TO authenticated` and explicit ownership or scope predicates.

The `private` schema must not be added to PostgREST's exposed schemas. Lecturer assignment read policies re-check the caller's active, verified lecturer/coordinator membership at query time, so a stale assignment does not preserve direct Data API access after membership suspension or revocation. Semester date validation locks its parent academic session while checking date bounds to serialize concurrent parent/child date changes. Its SECURITY DEFINER functions run with an empty search path and fully qualified object names. Do not move them into `public` or grant execution to `anon`.

supabase/tests/rls_authz.sql exercises separate transaction-scoped identities for department administrators, lecturers, institution administrators and platform administrators. It checks cross-tenant academic reads/writes, composite foreign keys, date constraints, duplicate course/matriculation identifiers, lecturer assignment eligibility, restricted lecturer directory RPC, student photo Storage policies, audit actor/field capture, assignment revocation and platform-admin academic denial. The script ends with ROLLBACK and is run both against the connected project and by the PostgreSQL 17 GitHub Actions service.

## Security issue found during project inspection

Supabase's initial project contained a `public.rls_auto_enable()` SECURITY DEFINER event-trigger function named `ensure_rls`. It is owned by `postgres`, uses the fixed `pg_catalog, pg_temp` search path, and automatically enables RLS on newly created public tables. The Security Advisor initially flagged its default EXECUTE ACL. Build 02 revoked EXECUTE from `PUBLIC`, `anon` and `authenticated`. A transaction-scoped probe confirmed the event trigger still automatically enabled RLS after the revoke. The Security Advisor no longer reports the two SECURITY DEFINER execution warnings. Do not re-grant client EXECUTE or expose this event-trigger function as an application RPC.

## Build 03 data protection

- Student photos are stored in a private student-photos bucket, limited to JPEG/PNG/WebP and 5 MB. Storage object policies independently enforce the student institution/department scope; table RLS does not grant file access by itself.
- The student-photo-upload Edge Function is deployed as version 3 with JWT verification enabled. It requires a valid user JWT, checks student access under the caller's RLS policy, validates actual JPEG/PNG/WebP signatures and size through a shared validation module (covered by Deno regression tests for spoofed MIME, invalid signatures and 5 MiB boundaries), uses a random object name and disables overwrite. The service-role key is read only from the Supabase Edge Function runtime and is not stored in GitHub or the Next.js bundle. A restrictive Storage policy blocks direct client INSERT. The UI never uses a public URL; signed URLs expire after 60 seconds.
- Student create/update actions whitelist editable fields and derive update scope from the existing database row. Institution and department IDs are not editable through ordinary student/course/department forms.
- Course and matriculation identifiers use case-insensitive unique indexes. Composite foreign keys prevent a course or student from being attached to a department in another institution.
- Lecturer assignment records are immutable in scope and may transition only from active to revoked. The database trigger validates assignee membership, active profile, confirmed email, course/session scope and the acting administrator's permission.
- The academic audit log is in the non-exposed private schema, has RLS enabled with a deny-all client policy, and has no client table grants. It stores changed field names and status transitions rather than student PII values.

## Build 02.1 authentication findings

- Supabase Auth logs for the observed production invite recorded successful invitation issuance and a successful signup using the implicit flow. A later request to `/verify` returned `403 One-time token not found`, consistent with a consumed/replayed one-time link; it is not evidence that invitation issuance failed. Users must be directed to password recovery when the Auth identity already exists and the original one-time link has been consumed.
- Auth logs showed the requesting application origin as `https://seaas-evergreen26.vercel.app`, while the repository previously documented `https://seaas.vercel.app`. The exact production Vercel domain, Supabase Site URL, redirect allow-list and Vercel `APP_URL` must be reconciled by an operator against Vercel → Settings → Domains. No production hostname is assumed by `.env.example`.
- Supabase Security Advisor reports `auth_leaked_password_protection` as a warning. Enable it in Supabase Dashboard → Authentication → Settings → Password Security and verify the finding clears. Supabase documents this control as Pro-plan-and-above; the connected project tool does not expose the plan tier, so the operator must confirm eligibility or upgrade. This setting was not changed by the repository or database tools.

## Required before production

- Verify Supabase Auth has public sign-ups disabled and email confirmation enabled.
- Configure production SMTP (or another supported email delivery path), the explicit invitation template in `supabase/templates/invite.html`, recovery templates, URL allow-list, rate limits and CAPTCHA/abuse controls.
- Configure HTTPS/HSTS at the deployment edge.
- Add secret scanning and dependency update automation.
- Review and pin third-party GitHub Actions to immutable SHAs.
- Add a Content Security Policy after confirming all required origins.
- Configure and test private Storage retention, backup and restore for student photographs. Run the PostgreSQL 17 RLS integration suite in CI before release.
- Add authenticated Playwright CRUD workflows for institutions, departments, sessions, semesters, courses, students and lecturer assignments using an isolated non-production Supabase test project. Current Playwright coverage verifies unauthenticated protection for every academic route; database/RLS CRUD and tenant-boundary scenarios are exercised separately by the PostgreSQL integration suite.
- Define audit logging, retention, backup, recovery and incident response before real examination data is loaded.

## Current limitations

No CSV/Excel imports, course registrations, examinations, attendance, grading, OCR, hardware integration or student portal are implemented. Account invitation and membership provisioning remain trusted-operator workflows. Real student records and photos have not been seeded.
