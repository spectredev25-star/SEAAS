# SEAAS — Architecture (Build 02)

## Product identity

**SEAAS** means **Smart Examination Access and Assessment System**. The initial deployment is department-first, with explicit institution and department boundaries for future multi-institution operation.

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
- No service-role key or secret key is used by Build 02.

## Authentication and authorization

- No public registration. Accounts are invited by trusted institution operators.
- Invitation, email confirmation and password recovery use server-side `verifyOtp()` token-hash verification; `/auth/callback` also supports PKCE code exchange.
- Protected application access requires a verified Auth user, active profile and active membership.
- Roles are separate from permissions. User memberships carry explicit institution and department scope.
- Permission checks are centralised in `src/lib/auth/server.ts`; permission identifiers are centralised in `src/lib/auth/permissions.ts`.
- PostgreSQL RLS is authoritative for Data API access. Server-side checks are additional defence, not a substitute for RLS.
- Role and membership changes are restricted to trusted operators until a scoped provisioning interface is designed.

## Database security

The public schema contains only the identity and authorization foundation: profiles, institutions, departments, roles, permissions, role_permissions and user_memberships. All seven tables have RLS enabled. The `private` schema is not exposed through PostgREST and contains narrowly scoped SECURITY DEFINER functions for verified-user and permission evaluation.

The `user_memberships` foreign key ties each department to its institution. A trigger enforces role scope: platform admins are platform-wide, institution admins are institution-wide, and all other current roles require a department scope. Active duplicate memberships are rejected by a unique index.

## Caching

The Proxy propagates Supabase SSR cache-control headers when refreshing cookies and explicitly sets `Cache-Control: private, no-store` for requests with verified claims. Authenticated pages and responses must not be publicly cached. Future Route Handlers should set `Cache-Control: private, no-store` for user-specific responses.

## Build 02 boundary

This build does not introduce students, courses, course registrations, examinations, OCR, camera access, attendance, script tracking, grading, analytics, or student-facing portal functionality. Course-specific assignment records will be introduced alongside the course domain.
