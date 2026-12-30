# SEAAS — Database architecture (Build 03)

## Existing Build 02 tables reused

Build 03 does not recreate the institutional or identity foundation.

- institutions: institution directory and status.
- departments: department records with the existing composite (id, institution_id) key.
- profiles, roles, permissions, role_permissions and user_memberships: existing identity and RBAC foundation.

## New academic tables

| Table | Scope | Important integrity rules |
|---|---|---|
| academic_sessions | Institution | Unique name per institution; date order; at most one current session per institution; current implies active. |
| semesters | Academic session | Composite session/institution FK; unique name per session; optional unique semester number; dates fit parent session. |
| courses | Department + institution | Composite department/institution FK; case-insensitive course code uniqueness per department; credit units 1–30; flexible level string. |
| students | Department + institution | Composite department/institution FK; case-insensitive matriculation uniqueness per institution; constrained statuses and validated fields. |
| lecturer_assignments | Course + session + lecturer | Composite FKs to course, department, session and semester; active duplicate prevention; scope immutable; revoke instead of delete. |

All new tables use UUID primary keys, created_at/updated_at timestamps, explicit deletion restrictions, indexes and RLS.

## RBAC extension

New permission codes are seeded with ON CONFLICT DO NOTHING; existing role mappings are not replaced.

- Institution administrator: institution.students.manage, institution.courses.manage, institution.academic_sessions.manage, institution.lecturers.assign.
- Department administrator: department.students.manage, department.courses.manage, department.lecturers.assign, department.academic_records.read. Department administrators can read the shared institution academic calendar but cannot create, edit, activate or archive sessions or semesters.
- Lecturer and course coordinator: no new administrative permission. Their existing course permission codes are usable only after an active lecturer_assignments row exists.
- Platform administrator: no implicit academic/student access.

The server permission catalogue is src/lib/auth/permissions.ts. Course-specific server authorization is assignment-aware.

## RLS model

- Institutions: platform administrators may create and manage institution status; institution administrators may edit their own institution details only.
- Departments: institution administrators manage departments inside their institution. Department institutional ownership and record ID are immutable through ordinary updates.
- Academic sessions and semesters: institution administrators manage the shared institution calendar; department administrators and lecturers may read only within their authorised institution/assignment scope. **Authorization decision:** sessions and semesters are shared institution-level records. Only institution administrators can create or modify them; department administrators retain read access through `department.academic_records.read`.
- Courses: institution and department administrators manage in their scope; lecturers/coordinators may read only actively assigned courses.
- Students: only institution/department academic administrators may read or write; lecturers and students have no student-directory access in Build 03.
- Lecturer assignments: scoped administrators manage assignments; assignees may read their own assignment rows.
- Platform administrators retain platform-directory powers but do not gain academic or student records by virtue of their platform role.

All policies use TO authenticated and explicit permission checks. The private schema is not exposed through PostgREST.

## Student photo storage

- Bucket: student-photos (private).
- Maximum size: 5 MiB.
- Allowed content types: image/jpeg, image/png, image/webp.
- Object path: institution_uuid/department_uuid/student_uuid/random_uuid.ext.
- Uploads are routed through the authenticated student-photo-upload Supabase Edge Function (JWT verification enabled). The function checks the actual JPEG/PNG/WebP file signature and 5 MiB limit, uses a server-only service-role client for Storage, and updates the student row through the caller JWT. Direct authenticated Storage INSERT is blocked by a restrictive RLS policy. File extensions and browser MIME declarations are not trusted.
- Storage object policies separately enforce the corresponding student record's institution/department permissions.
- Read URLs are signed for 60 seconds. No public bucket or public URL is used.

## Audit

private.academic_audit_log is an append-only trigger target. It records actor, action, entity, record ID, institution/department scope, changed field names, status transitions and timestamp. It excludes student field values and photo paths. The private table has RLS enabled with a deny-all client policy and no client table grants.

## Migrations

1. 20261230114030_build_03_academic_management.sql — new tables, constraints, indexes, RLS, permissions, audit triggers and private photo bucket.
2. 20261230114055_build_03_academic_fk_indexes.sql — covering indexes for composite foreign keys.
3. 20261230114247_build_03_academic_access_hardening.sql — lecturer assignment validation, restricted lecturer directory and Storage delete policy.
4. 20261230114552_build_03_rpc_and_audit_hardening.sql — invoker RPC wrapper and deny-all audit policy.
5. 20261230114617_build_03_assignment_revocation_guard.sql — authorised revocation without requiring the original assigner.
6. 20261230114913_build_03_academic_search_rpc.sql — parameterised, SECURITY INVOKER search and pagination under RLS.
7. 20261230115149_build_03_audit_photo_changes.sql — include photo field names in audit metadata, never photo paths.
8. 20261230115238_build_03_server_only_photo_upload.sql — validate student-bound photo paths and remove direct Storage INSERT.
9. 20261230115410_build_03_restrict_photo_upload.sql — restrictive Storage INSERT denial for anon/authenticated clients.
10. 20261230115846_build_03_audit_status_precision.sql — audit only actual status transitions.
11. 20261230120053_build_03_immutable_record_fields.sql — immutable record IDs and creation timestamps.
12. 20261230122824_build_03_active_lecturer_membership_guard.sql — require active verified lecturer membership for assignment-scoped RLS reads and lock parent sessions during semester date validation.\n13. 20261230124714_build_03_institution_calendar_admin_only.sql — restrict shared academic session and semester writes to institution administrators.

All fourteen Build 03 migrations are applied to the connected SEAAS Supabase project. The student-photo-upload Edge Function is deployed and ACTIVE with JWT verification enabled. No student, course, semester, session or assignment sample rows were retained.

## Build 04 registration and import foundation (in progress)

The additive migration `20261230130000_build_04_registration_management.sql` extends the existing Build 03 schema; it does not recreate students, courses, sessions, semesters, departments or institutions.

New tables:

- `course_registrations`: department/institution-scoped registrations with composite foreign keys to the existing student, course, academic session and semester records. The student/course/session/semester tuple is unique. Registration scope and identity fields are immutable after insert; manual creation and status changes require a reason.
- `import_batches`: checksum-protected batch metadata, workflow state, scope, uploader, approval metadata, processing totals and nullable `source_file_deleted_at` marker. Repeated identical files are rejected within the same institution/department/import type.
- `import_batch_rows`: bounded staging rows with raw/mapped JSON, server-derived validation errors and row state. A batch is limited to 25,000 rows and each staged JSON payload to 32 KiB.
- `import_approvals`: approval/rejection decisions; inserts are performed through a permission-checked RPC.
- `import_mapping_templates`: reusable mapping templates scoped to institution and department.
- `private.import_audit_log`: append-only metadata audit for batch lifecycle, approvals and registration changes. It excludes imported student field values and source-file contents.

New permission codes are seeded without replacing existing role mappings. Institution administrators receive institution-level import permissions; department administrators receive only their assigned department import, registration and history permissions.

The migration defines RLS policies, composite tenant foreign keys, a private import-file bucket, guarded lifecycle/approval/validation/commit RPCs and database-level uniqueness checks. Import validation resolves matriculation numbers and course codes against the selected department and checks that the semester belongs to the selected session. Approved commit runs in one PostgreSQL transaction; database uniqueness constraints remain authoritative for concurrent imports.

**Implementation status:** the migration and TypeScript schema declarations are committed on `build-04/registration-management`, but the migration has not been applied to the connected production Supabase project. CSV/XLSX parsing, file bounds, upload/staging, mapping, validation, preview, approval/rejection, history, error export and registration management code are present on the branch. The current database commit path is insert-only. Update-existing and insert+update modes with exact field-level previews, automated private-file retention/deletion, concurrent-import and forced-rollback tests, and authenticated Playwright workflows against an isolated real Supabase Auth environment remain outstanding. CI's PostgreSQL compatibility bootstrap is not equivalent to real Supabase Auth. Do not treat Build 04 as complete.

## Testing

supabase/tests/rls_authz.sql runs transaction-scoped synthetic identities and finishes with ROLLBACK. It covers institutional/departmental isolation, academic constraints, assignment eligibility/revocation, lecturer RPC scope, Storage policy scope and audit capture. CI runs it against PostgreSQL 17 after applying every migration.
