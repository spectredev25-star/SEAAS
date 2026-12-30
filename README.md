# SEAAS

**Smart Examination Access and Assessment System**

SEAAS is a security-conscious examination access and assessment platform foundation for higher education. The first implementation is department-first while preserving an architecture that can later support multiple departments and institutions.

> **Current milestone: Build 01 — Project Foundation & Architecture.** This release contains the application shell and engineering foundations only. It does not process real student or examination data.

## Stack

- Next.js App Router
- React
- TypeScript (strict)
- Tailwind CSS v4
- Supabase SSR clients and PostgreSQL type foundation
- pnpm 12.31.0
- Vitest and Playwright
- GitHub Actions

## Requirements

- Node.js 22 or newer
- pnpm 12.31.0 (the repository pins this in `package.json`)

## Local setup

1. Clone this repository.
2. Install/enable pnpm 12.31.0.
3. Install dependencies with `pnpm install --frozen-lockfile`.
4. Copy `.env.example` to `.env.local` if/when a Supabase project is connected.
5. Run `pnpm dev`.

The initial page does not require Supabase credentials. Supabase environment values are required only when a client factory is called.

## Quality checks

- `pnpm typecheck`
- `pnpm lint`
- `pnpm test`
- `pnpm build`
- `pnpm test:e2e` (requires Playwright Chromium)

GitHub Actions configures each runner's temporary Git checkout for the repository's SHA-256 object format. It regenerates the lockfile with the pinned pnpm version, synchronizes changed lockfiles through the GitHub API on `main`, and requires pull requests to include an up-to-date lockfile. All validation installs use `--frozen-lockfile`; the runner does not use `git commit` or `git push`.

## Environment

See `.env.example`. Only public Supabase connection values are defined. Never expose a service-role or secret key through a `NEXT_PUBLIC_*` variable.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security baseline](docs/SECURITY.md)

## Scope

Authentication, roles, institution/department management, student/course data, examination eligibility, OCR, attendance, script tracking, grading, analytics, and database tables are intentionally deferred to later approved builds.
