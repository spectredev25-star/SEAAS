# SEAAS — Security baseline (Build 01)

## Implemented safeguards

- Strict TypeScript and ESLint checks.
- Separate browser and server Supabase client modules.
- Server Supabase module marked with `server-only`.
- Only the Supabase URL and publishable key are read by the client factories.
- No service-role or secret key is present in source, examples, or client bundles by design.
- No database tables, privileged operations, authentication, or user data are introduced.
- External links opened in a new tab use `rel="noopener noreferrer"`.
- Security response headers include MIME sniffing protection, clickjacking protection, a restrictive referrer policy, and disabled unused device permissions.
- React rendering is used; no unsafe HTML injection API is used.
- Environment files are ignored except the documented `.env.example`.

## Explicit attack-surface review

| Risk | Build 01 status | Required control when the feature is introduced |
| --- | --- | --- |
| SQL injection | No SQL statements or database endpoints exist yet. | Use Supabase's parameterized query builder or bound SQL parameters. Never concatenate untrusted values into SQL. Test malicious input against every query boundary. |
| XSS | No user-generated content is rendered. | Keep React's escaped rendering; do not use `dangerouslySetInnerHTML` for untrusted content. Sanitize only where a justified rich-text feature requires HTML. |
| CSRF | No mutation routes or authenticated sessions exist. | Use secure, same-site cookies and validate request origin/CSRF tokens for state-changing endpoints where appropriate. |
| IDOR / BOLA | No records or authorization routes exist. | Enforce ownership, institution, department, and role scope in server-side authorization and PostgreSQL RLS. Test cross-tenant access. |
| Secret exposure | Only public Supabase URL and publishable key are referenced. | Keep service-role/secret keys server-only; never use a `NEXT_PUBLIC_*` prefix for privileged credentials. |
| Unsafe file processing | No uploads or file parsers exist. | Enforce allowlisted types, size limits, content inspection, safe storage paths, malware scanning where appropriate, and isolated parsing. |
| SSRF | No server-side user-controlled URL fetches exist. | Avoid arbitrary URL fetches; validate destination hosts and block private/link-local address ranges if URL fetching becomes necessary. |

## Required before production features

- Add a secret scanning action and dependency update policy.
- Pin third-party GitHub Actions to reviewed immutable commit SHAs.
- Add a Content Security Policy after identifying required script, style, image, and connection origins; avoid shipping a broken or overly broad CSP.
- Add HTTPS/HSTS at the deployment edge.
- Design and test RLS policies for every exposed table and storage bucket before connecting real academic data.
- Add authorization tests for horizontal and vertical privilege escalation, IDOR/BOLA, tenant isolation, and privileged server actions.
- Add rate limits and abuse controls for authentication, uploads, OCR, and public endpoints as those features arrive.
- Validate and constrain all uploaded file types, sizes, content, and parsing paths; scan files where appropriate.
- Audit dependencies and review transitive package changes before upgrades.
- Never log credentials, session tokens, student identifiers, or sensitive examination data.

## Threat-model notes

The application will process sensitive academic and examination information in later builds. Treat matriculation identifiers, registration data, attendance records, scripts, marks, and audit trails as sensitive institutional data. Define retention, access, incident response, backup, and recovery policies before production use.

## Current limitations

This is a foundation, not a production-ready examination system. There is no authentication, authorization, database schema, RLS policy, storage configuration, audit log, or operational monitoring yet. Do not load real student or examination data into this build.
