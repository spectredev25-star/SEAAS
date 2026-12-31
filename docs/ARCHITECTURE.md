# SEAAS — Architecture (Build 03)

## Product identity

**SEAAS** means **Smart Examination Access & Assessment System**. The initial deployment is department-first, with explicit institution and department boundaries for future multi-institution operation.

## Runtime architecture

- Next.js 16 App Router with React Server Components by default.
- React 19 and strict TypeScript.
- Tailwind CSS v4.
- Supabase Auth and PostgreSQL.
- `@supabase/ssr` cookie-based PKCE sessions.
- Next.js 16 `src/proxy.ts` refreshes/verifies sessions with `auth.getClaims()`; server authorization uses `auth.getUser()`.
- Vitest and Playwright.

## Supabase client boundaries

- `src/lib/supabase/client.ts`: browser client with the publishable key.
- `src/lib/supabase/server.ts`: request-scoped server client using Next.js cookies.
- `src/lib/supabase/proxy.ts`: session refresh and cache-header propagation.
- `src/lib/supabase/database.types.ts`: generated public schema types.
- Build 02 browser/server clients use the publishable key only. Build 03 student-photo upload uses the service-role credential exclusively inside the Supabase Edge Function runtime for Storage operations; it is absent from the Next.js runtime, tracked source and browser bundle.

## Authentication and authorization

- No public registration. Accounts are invited by trusted institution operators.
- Invitation, email confirmation and password recovery use server-side `verifyOtp()` token-hash verification; `/auth/callback` also supports PKCE code exchange.
- Protected application access requires a verified Auth user, active profile and active membership.
- Roles are separate from permissions. User memberships carry explicit institution and department scope.
- Permission checks are centralised in `src/lib/auth/server.ts`; permission identifiers are centralised in `src/lib/auth/permissions.ts`.
- PostgreSQL RLS is authoritative for Data API access. Server-side checks are additional defence, not a substitute for RLS.
- Role and membership changes are restricted to trusted operators until a scoped provisioning interface is designed.

## Database security

The public schema reuses the Build 02 identity and authorization foundation (profiles, institutions, departments, roles, permissions, role_permissions, user_memberships) and adds academic_sessions, semesters, courses, students and lecturer_assignments. Every new public table has RLS enabled and explicit authenticated grants. The private schema is not exposed through PostgREST and contains narrowly scoped SECURITY DEFINER authorization, validation and audit functions.

The `user_memberships` foreign key ties each department to its institution. A trigger enforces role scope: platform admins are platform-wide, institution admins are institution-wide, and all other current roles require a department scope. Active duplicate memberships are rejected by a unique index.

## Academic domain

- Institutions and departments remain the Build 02 tables; no duplicate organisational hierarchy is introduced.
- Academic sessions and semesters are institution-scoped. A partial unique index allows one current session per institution; semester dates are constrained to the parent session. Institution administrators alone can write shared calendar records; department administrators have read-only access. Only institution administrators can create or modify shared calendar records; department administrators retain scoped read access.
- Courses and students are department-scoped with composite (department_id, institution_id) foreign keys. Matriculation numbers and course codes are case-insensitively unique in their institutional/departmental scopes.
- Student rows are institutional records and are not Supabase Auth identities.
- Lecturer assignments reference existing Auth users, active lecturer/coordinator memberships, courses and academic sessions. Assignment scope is immutable; revocation preserves history. Lecturer RLS reads revalidate active verified membership on every request, so a stale assignment cannot preserve direct Data API access after membership suspension.
- private.academic_audit_log records actor, action, entity, record ID, scope and changed field names. It does not store student field values.
- Student photographs live in the private student-photos Storage bucket. The authenticated Supabase Edge Function validates image signature and size before using its server-only Storage client; direct client uploads are blocked. Profile pages use 60-second signed URLs.

## Caching

The Proxy propagates Supabase SSR cache-control headers when refreshing cookies and explicitly sets `Cache-Control: private, no-store` for requests with verified claims. Authenticated pages and responses must not be publicly cached. Future Route Handlers should set `Cache-Control: private, no-store` for user-specific responses.

## Build 04 boundary (in progress)

Build 04 adds student and course-registration CSV/XLSX import workflows, mapping, server-side validation, preview, explicit approval/rejection, import history, error-report export, registration search and manual registration management. The additive database migration defines scoped permissions, RLS, composite tenant foreign keys, a private import-file bucket, guarded lifecycle RPCs and transactional insert-only commits.

The feature branch is not release-complete. Import modes are currently insert-only; update-existing and insert+update with field-level previews are not implemented. Automated source-file retention/deletion, concurrent-import and forced-rollback regression coverage, and authenticated end-to-end import/approval tests against an isolated Supabase Auth environment remain outstanding. GitHub CI currently uses a PostgreSQL/Auth compatibility bootstrap for RLS tests and placeholder Supabase settings for browser tests; it does not prove authenticated Build 04 workflows against real Supabase Auth. The migration is not applied to the connected production Supabase project.

No examination eligibility logic, examination creation, OCR, camera scanning, attendance, script tracking, grading, results approval, hardware detection or student portal is included.

## Build 03 boundary

No course registrations, CSV/Excel imports, examination creation, OCR, camera scanning, attendance, script tracking, grading, results approval, hardware detection or student portal are included.
