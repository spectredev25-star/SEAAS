# Build 04 — Student and Course Registration Management

**Branch:** \`build-04/registration-management\`  
**Status:** Implementation in progress. This document distinguishes implemented functionality from remaining acceptance work.

## Scope

Build 04 adds controlled student imports, course-registration imports, import review and approval, registration history, and authorized manual registration management.

It does not add exam creation or scheduling, OCR, camera identification, attendance scanning, eligibility decisions, script tracking, grading, results approval, hardware detection, or a student portal.

## Implemented

### Student and course-registration imports

- CSV and \`.xlsx\` uploads.
- Flexible source-column mapping with header aliases and reusable templates scoped to institution, department, and import type.
- Student full-name splitting only when the name is unambiguous.
- Server-side validation and row-level errors before any academic records are written.
- Preview totals and batch metadata.
- Explicit approval before commit.
- Import history with filters and pagination.
- Downloadable row-level CSV error reports. Exported cells are quoted and spreadsheet formula prefixes are neutralized.
- Failed batches remain in audit history. A failed batch does not reserve its file checksum, so an authorized user can upload the same source again after correcting the issue.
- A scheduled Edge Function deletes private source files for terminal batches after a configurable retention period (default 30 days). It records `source_file_deleted_at`; batch metadata and audit history remain available.

### Registration management

- Search by matriculation number, student name, course code, or course title.
- Filters for department, academic session, semester, and registration status.
- Paginated registration history.
- Authorized manual registration and status changes.
- A reason is required for manual registration and status changes. Actor and timestamp information is recorded.

### Database and security

- Additive migration reuses the existing Build 03 institution, department, student, course, academic-session, and semester records.
- Course registrations use scoped foreign keys and a unique student/course/session/semester tuple.
- Import batches, staged rows, approval records, mapping templates, and protected audit records are stored separately.
- Batch staging and validation are limited to 500 rows per RPC request. The approved commit runs in one PostgreSQL transaction; a commit failure rolls back the whole commit.
- Database constraints remain authoritative for tenant scope, duplicate prevention, and referential integrity.
- Server actions use the authenticated Supabase SSR client. No service-role key is sent to the browser.
- Raw staged rows and private source files are not exposed to users who have only import-history read permission.
- Search uses typed RPC parameters and static SQL; no user-controlled SQL fragments are concatenated.
- Import state changes, approvals, and registration changes are audited. The audit-history view exposes actor, time, action, and changed-field metadata, not raw imported values.

## File handling limits

| Control | Limit or behaviour |
|---|---|
| Upload size | 10 MiB |
| Rows | 25,000 |
| Columns | 100 |
| CSV encoding | UTF-8 |
| XLSX entries | Maximum 200 |
| XLSX expanded content | Maximum 25 MiB |
| XLSX expansion ratio | Maximum 100:1 |
| XLSX entry size | Maximum 16 MiB |
| XLSX formulas/macros/external relationships | Rejected |
| Storage | Private `academic-imports` bucket with scoped access policies |
| Source-file retention | Default 30 days after batch creation for terminal batches; configurable from 1 to 3,650 days |

The XLSX reader does not execute formulas or macros. Unsupported or malformed workbook structures are rejected rather than evaluated.

## Import lifecycle

1. Upload a CSV or XLSX file and select the institution, department, import type, and registration session/semester where applicable.
2. The server parses the file and records its SHA-256 checksum.
3. The uploader maps source columns, optionally loading or saving a scoped mapping template.
4. Rows are staged in bounded chunks and validated server-side.
5. The uploader reviews the preview and validation errors.
6. An authorized user explicitly approves or rejects the batch.
7. Approved rows are committed transactionally.
8. Batch counts, approval decisions, audit events, and row errors remain available in import history.

Student imports and registration imports are **insert-only** in this implementation. Existing records are never silently overwritten. The requested \`update-existing\` and \`insert+update\` modes are not implemented yet.

If staging or validation fails, the batch is marked failed and no academic records are committed. The failed batch is retained for audit; the source file may be uploaded again as a new batch. A database commit failure rolls back the entire commit and leaves the approved batch available for investigation/retry.

## Required permissions

Build 04 extends the existing RBAC model with:

- \`institution.student_import.manage\`
- \`department.student_import.manage\`
- \`institution.registration_import.manage\`
- \`department.registration_import.manage\`
- \`department.course_registrations.read\`
- \`department.course_registrations.manage\`
- \`department.import_history.read\`

Server-side permission checks and PostgreSQL RLS both enforce institution/department scope. Import approval and commit cannot be performed outside the batch's authorized scope. Client-side role checks are not treated as a security boundary.

## Verification

The latest GitHub Actions run on this branch passed:

- pnpm lockfile verification
- TypeScript
- ESLint
- unit tests, including CSV/XLSX parsing and formula-safe error-report export
- production build
- PostgreSQL/RLS integration tests, including batch staging, validation, approval-scope isolation, duplicate file handling, registration search SQL-injection input, audit-history scope, and direct staged-row DML denial
- existing Playwright authentication and academic-route-protection tests
- Deno unit tests for retention cut-off calculation, path validation and cron-secret comparison (passed in GitHub Actions run 398)

The existing Playwright suite does **not** yet exercise authenticated Build 04 import/approval workflows in a real Supabase Auth test environment.

## Remaining acceptance work

Build 04 must not be marked complete until these items are addressed:

1. Implement and test explicitly authorized \`update-existing\` and \`insert+update\` modes, including field-level preview and audit behaviour.
2. Add authenticated Playwright workflows for student CSV/XLSX imports, registration CSV/XLSX imports, approval, rejection, duplicate handling, and registration management using isolated test identities/data.
3. Configure a dedicated Supabase Auth test environment and private test credentials; do not use production student data or add auth bypasses.
4. Configure `IMPORT_RETENTION_CRON_SECRET` in Supabase Edge Function secrets and GitHub Actions secrets, deploy `cleanup-academic-imports`, and verify the scheduled deletion job. The code and daily workflow are present; the schedule is not active until those secrets and deployment are configured.
5. Add concurrent-import integration coverage. A forced-rollback regression test has been added to `supabase/tests/rls_authz.sql`; it verifies that a failed multi-row commit leaves no partial student records and keeps the batch approved for retry. The new forced-rollback test passed in GitHub Actions run 398.
6. Complete final deployment/migration verification against an isolated Supabase environment before applying the additive migration to production.

The migration has been committed to this feature branch only. It has **not** been applied to the connected production Supabase project.

