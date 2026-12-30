# SEAAS — Architecture (Build 01)

## Product identity

**SEAAS** means **Smart Examination Access and Assessment System**. The initial product boundary is a department-first examination workflow platform. The architecture must not assume a single department forever: institution and department scope must be explicit when domain data is introduced.

## Build 01 boundary

This build establishes the Next.js App Router shell, design system, Supabase client boundaries, typed database placeholder, automated checks, and engineering documentation.

It intentionally does **not** implement authentication, users, roles, academic records, courses, examinations, OCR, camera access, attendance, script tracking, grading, analytics, or database tables.

## Runtime architecture

- Next.js App Router with React Server Components by default.
- Client Components are reserved for browser interaction.
- TypeScript strict mode is enabled.
- Tailwind CSS v4 supplies the utility styling layer.
- The PWA manifest establishes installability metadata; offline caching and service-worker behavior are not enabled in this foundation build.

## Supabase boundaries

- `src/lib/supabase/client.ts`: browser-only client using the public publishable key.
- `src/lib/supabase/server.ts`: server-only client using request cookies.
- `src/lib/supabase/database.types.ts`: intentionally empty schema type until migrations exist.
- `src/lib/supabase/env.ts`: validates public connection settings at client creation time.

No service-role key or Supabase secret key is accepted or required. Do not prefix privileged secrets with `NEXT_PUBLIC_`. Any future privileged database operation must be isolated in a server-only module and justified by an explicit authorization design.

## Future domain design constraints

1. Model institution and department scope explicitly; do not hardcode one university into the schema.
2. Define ownership and role authorization in trusted server-side logic and PostgreSQL Row Level Security, not merely in UI visibility or client-side route guards.
3. Enable RLS on every exposed table and write narrowly scoped policies for each operation.
4. Treat imported registration files, OCR output, manual overrides, and lecturer changes as untrusted input.
5. Preserve immutable or append-only audit events for sensitive workflow transitions.
6. Use database constraints and transactions for invariants; never rely solely on frontend validation.
7. Apply least privilege to storage buckets, signed URLs, API routes, and background processing.
8. Do not use user-editable metadata as an authorization source.
9. Ensure institutional data isolation is tested for cross-department and cross-institution access.

## Request and UI structure

- `src/app`: route segments, root layout, metadata, loading/error/not-found boundaries.
- `src/components/layout`: application chrome and responsive navigation foundation.
- `src/components/ui`: small reusable accessible UI primitives.
- `src/lib/supabase`: typed Supabase integration boundary.
- `src/lib/utils`: shared pure helpers.
- `e2e`: browser-level shell tests.
- `docs`: architecture and security notes.

## Caching and session handling

The server client is request-scoped and reads/writes the Next.js cookie store. The current UI does not invoke authentication. A request proxy/session refresh flow should be introduced alongside the first authentication build, following the then-current Supabase SSR guidance. Do not cache authenticated user-specific responses publicly.

## Deployment

The CI workflow generates and commits the initial pnpm lockfile on the first push, then installs with frozen lockfile and runs validation. Production deployment should use Node.js 22 or a supported newer LTS runtime, install with pnpm, and supply the two public Supabase environment variables only when a Supabase-backed feature is enabled.

Build 01 can render without Supabase credentials because no page calls the Supabase clients.
