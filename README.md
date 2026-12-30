# SEAAS

**Smart Examination Access & Assessment System**

SEAAS is a security-conscious examination access and assessment platform for higher education. The initial deployment is department-first, with explicit institutional scope for future multi-department and multi-institution operation.

> **Current milestone: Build 04 — Student and Course Registration Management (in progress).**

## Stack

- Next.js App Router (Next.js 16)
- React 19 and strict TypeScript
- Tailwind CSS v4
- Supabase Auth, PostgreSQL, and Supabase SSR
- pnpm 12.31.0
- Vitest and Playwright
- GitHub Actions

## Requirements and local setup

- Node.js 22 or newer
- pnpm 12.31.0

1. Clone this repository.
2. Install/enable pnpm 12.31.0.
3. Install dependencies with `pnpm install --frozen-lockfile`.
4. Copy `.env.example` to `.env.local`.
5. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `APP_URL`.
6. Configure the Supabase Auth settings described in [account provisioning](docs/AUTHENTICATION.md).
7. Run `pnpm dev`.

## Quality checks

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `pnpm build`
- `pnpm test:e2e` (requires Playwright Chromium)

## Authentication and access

- Email/password sign-in; no public registration interface.
- Email verification and PKCE callback handling.
- Password recovery and password update.
- Server-side cookie sessions refreshed by the Next.js 16 Proxy.
- Central server-side permission checks plus PostgreSQL RLS.
- Active memberships are required before protected app access.
- Role assignment and institutional scope changes are restricted to trusted database operators.

See [Authentication and provisioning](docs/AUTHENTICATION.md), [Architecture](docs/ARCHITECTURE.md), and [Security](docs/SECURITY.md).

## Build 03 academic management

Build 03 reuses the Build 02 institution and department records and adds academic sessions, semesters, courses, institutional student records and lecturer/course assignments. Academic data is protected by institution- and department-scoped RLS policies. Department administrators can view the shared institution calendar, while institution administrators alone can modify sessions and semesters. Student photographs use a private Storage bucket and short-lived signed URLs.

The build does not include course registration, CSV/Excel imports, examination creation, OCR, camera scanning, attendance, script tracking, grading, results approval, hardware detection or a student portal.

See docs/DATABASE.md, docs/ARCHITECTURE.md and docs/SECURITY.md for the academic schema, permissions, RLS and storage model. Build 04 is being developed on `build-04/registration-management` and adds controlled student and course-registration CSV/XLSX imports, mapping templates, server-side validation, approval, audit history, error reports, registration search, and authorized manual registration management. It does not include examination or eligibility workflows. See [Build 04 implementation status and remaining acceptance work](docs/BUILD_04_REGISTRATION_MANAGEMENT.md).
