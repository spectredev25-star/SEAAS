# SEAAS engineering guidance

- Preserve the Build 01 scope documented in README.md and docs/ARCHITECTURE.md.
- Do not invent product requirements, academic data, users, or database tables.
- Keep TypeScript strict and prefer server components unless browser interaction is required.
- Treat all external input and imported academic data as untrusted.
- Never expose Supabase service-role or secret keys in browser code or NEXT_PUBLIC variables.
- Enforce authorization in trusted server-side code and PostgreSQL RLS, not UI-only guards.
- Add tests for behavior and security invariants when introducing features.
- Consult current official Next.js and Supabase documentation before changing framework or SSR integration patterns.
