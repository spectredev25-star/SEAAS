-- Build 04: registration management and controlled import foundation.
-- Additive only: reuses Build 02/03 institutions, departments, students, courses,
-- academic_sessions and semesters. No existing academic rows are rewritten.

begin;

insert into public.permissions (code, description) values
  ('institution.student_import.manage', 'Import student records within the institution.'),
  ('department.student_import.manage', 'Import student records within the assigned department.'),
  ('institution.registration_import.manage', 'Import course registrations within the institution.'),
  ('department.registration_import.manage', 'Import course registrations within the assigned department.'),
  ('department.course_registrations.read', 'Read course registrations within the assigned department.'),
  ('department.course_registrations.manage', 'Manage course registrations within the assigned department.'),
  ('department.import_history.read', 'Read import history within the assigned department.')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('institution_admin', 'institution.student_import.manage'),
  ('institution_admin', 'institution.registration_import.manage'),
  ('department_admin', 'department.student_import.manage'),
  ('department_admin', 'department.registration_import.manage'),
  ('department_admin', 'department.course_registrations.read'),
  ('department_admin', 'department.course_registrations.manage'),
  ('department_admin', 'department.import_history.read')
) as mapping(role_code, permission_code)
join public.roles r on r.code = mapping.role_code
join public.permissions p on p.code = mapping.permission_code
on conflict do nothing;

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete restrict,
  department_id uuid not null,
  import_type text not null check (import_type in ('students', 'course_registrations')),
  source_filename text not null check (char_length(btrim(source_filename)) between 1 and 255),
  source_sha256 text not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  status text not null default 'uploaded'
    check (status in ('uploaded', 'validating', 'awaiting_approval', 'approved',
      'processing', 'completed', 'completed_with_errors', 'rejected', 'failed')),
  uploaded_by uuid not null references auth.users(id) on delete restrict,
  approved_by uuid references auth.users(id) on delete restrict,
  approved_at timestamptz,
  import_options jsonb not null default '{}'::jsonb
    check (jsonb_typeof(import_options) = 'object'),
  total_rows integer not null default 0 check (total_rows >= 0),
  valid_rows integer not null default 0 check (valid_rows >= 0),
  invalid_rows integer not null default 0 check (invalid_rows >= 0),
  duplicate_rows integer not null default 0 check (duplicate_rows >= 0),
  created_rows integer not null default 0 check (created_rows >= 0),
  updated_rows integer not null default 0 check (updated_rows >= 0),
  skipped_rows integer not null default 0 check (skipped_rows >= 0),
  rejected_rows integer not null default 0 check (rejected_rows >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint import_batches_department_scope_fk
    foreign key (department_id, institution_id)
    references public.departments(id, institution_id) on delete restrict,
  constraint import_batches_approval_pair_check
    check ((approved_by is null) = (approved_at is null)),
  constraint import_batches_approved_status_check
    check (status not in ('approved', 'processing', 'completed', 'completed_with_errors')
      or (approved_by is not null and approved_at is not null)),
  constraint import_batches_id_scope_unique unique (id, institution_id, department_id)
);

create index import_batches_scope_created_idx
  on public.import_batches(institution_id, department_id, created_at desc);
create index import_batches_checksum_scope_idx
  on public.import_batches(institution_id, department_id, import_type, source_sha256);

create table public.import_batch_rows (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.import_batches(id) on delete restrict,
  row_number integer not null check (row_number > 0),
  raw_data jsonb not null check (jsonb_typeof(raw_data) = 'object'),
  mapped_data jsonb check (mapped_data is null or jsonb_typeof(mapped_data) = 'object'),
  validation_errors jsonb not null default '[]'::jsonb
    check (jsonb_typeof(validation_errors) = 'array'),
  row_status text not null default 'pending'
    check (row_status in ('pending', 'valid', 'invalid', 'duplicate', 'created', 'updated', 'skipped', 'rejected')),
  target_record_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint import_batch_rows_batch_row_unique unique (batch_id, row_number)
);
create index import_batch_rows_batch_status_idx
  on public.import_batch_rows(batch_id, row_status, row_number);

create table public.import_approvals (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.import_batches(id) on delete restrict,
  approved_by uuid not null references auth.users(id) on delete restrict,
  decision text not null check (decision in ('approved', 'rejected')),
  decision_reason text check (decision_reason is null or char_length(decision_reason) <= 1000),
  created_at timestamptz not null default now()
);
create index import_approvals_batch_created_idx on public.import_approvals(batch_id, created_at desc);

create table public.import_mapping_templates (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  department_id uuid not null,
  import_type text not null check (import_type in ('students', 'course_registrations')),
  template_name text not null check (char_length(btrim(template_name)) between 2 and 100),
  column_mapping jsonb not null check (jsonb_typeof(column_mapping) = 'object'),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint import_mapping_templates_department_scope_fk
    foreign key (department_id, institution_id)
    references public.departments(id, institution_id) on delete restrict,
  constraint import_mapping_templates_name_unique
    unique (institution_id, department_id, import_type, template_name)
);

create table public.course_registrations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  department_id uuid not null,
  student_id uuid not null,
  course_id uuid not null,
  academic_session_id uuid not null,
  semester_id uuid not null,
  status text not null default 'registered'
    check (status in ('registered', 'dropped', 'withdrawn', 'cancelled')),
  status_reason text check (status_reason is null or char_length(status_reason) <= 1000),
  import_batch_id uuid references public.import_batches(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_registrations_student_scope_fk
    foreign key (student_id, institution_id, department_id)
    references public.students(id, institution_id, department_id) on delete restrict,
  constraint course_registrations_course_scope_fk
    foreign key (course_id, institution_id, department_id)
    references public.courses(id, institution_id, department_id) on delete restrict,
  constraint course_registrations_session_scope_fk
    foreign key (academic_session_id, institution_id)
    references public.academic_sessions(id, institution_id) on delete restrict,
  constraint course_registrations_semester_scope_fk
    foreign key (semester_id, academic_session_id, institution_id)
    references public.semesters(id, academic_session_id, institution_id) on delete restrict,
  constraint course_registrations_batch_scope_fk
    foreign key (import_batch_id, institution_id, department_id)
    references public.import_batches(id, institution_id, department_id) on delete restrict,
  constraint course_registrations_student_course_term_unique
    unique (student_id, course_id, academic_session_id, semester_id)
);
create index course_registrations_scope_term_idx
  on public.course_registrations(institution_id, department_id, academic_session_id, semester_id, status);
create index course_registrations_student_history_idx
  on public.course_registrations(student_id, academic_session_id desc, semester_id);
create index course_registrations_course_history_idx
  on public.course_registrations(course_id, academic_session_id, semester_id);

-- RLS is enabled on every new public table. The existing private.has_permission()
-- helper checks verified active users and exact institution/department membership.
alter table public.import_batches enable row level security;
alter table public.import_batch_rows enable row level security;
alter table public.import_approvals enable row level security;
alter table public.import_mapping_templates enable row level security;
alter table public.course_registrations enable row level security;

create policy import_batches_select_scoped
on public.import_batches for select to authenticated
using (
  (select private.has_permission('institution.student_import.manage', institution_id))
  or (select private.has_permission('department.student_import.manage', institution_id, department_id))
  or (select private.has_permission('institution.registration_import.manage', institution_id))
  or (select private.has_permission('department.registration_import.manage', institution_id, department_id))
  or (select private.has_permission('department.import_history.read', institution_id, department_id))
);
create policy import_batches_insert_scoped
on public.import_batches for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and status = 'uploaded'
  and approved_by is null and approved_at is null
  and (
    (import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', institution_id))
      or (select private.has_permission('department.student_import.manage', institution_id, department_id))
    ))
    or (import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', institution_id))
      or (select private.has_permission('department.registration_import.manage', institution_id, department_id))
    ))
  )
);

create policy import_batch_rows_select_scoped
on public.import_batch_rows for select to authenticated
using (exists (
  select 1 from public.import_batches b
  where b.id = batch_id
));
create policy import_batch_rows_insert_scoped
on public.import_batch_rows for insert to authenticated
with check (exists (
  select 1 from public.import_batches b
  where b.id = batch_id and b.uploaded_by = (select auth.uid())
));

create policy import_approvals_select_scoped
on public.import_approvals for select to authenticated
using (exists (select 1 from public.import_batches b where b.id = batch_id));
create policy import_approvals_insert_scoped
on public.import_approvals for insert to authenticated
with check (
  approved_by = (select auth.uid())
  and exists (
    select 1 from public.import_batches b
    where b.id = batch_id
      and b.status = 'awaiting_approval'
      and (
        (b.import_type = 'students' and (
          (select private.has_permission('institution.student_import.manage', b.institution_id))
          or (select private.has_permission('department.student_import.manage', b.institution_id, b.department_id))
        ))
        or (b.import_type = 'course_registrations' and (
          (select private.has_permission('institution.registration_import.manage', b.institution_id))
          or (select private.has_permission('department.registration_import.manage', b.institution_id, b.department_id))
        ))
      )
  )
);

create policy import_mapping_templates_select_scoped
on public.import_mapping_templates for select to authenticated
using (
  (select private.has_permission('institution.student_import.manage', institution_id))
  or (select private.has_permission('department.student_import.manage', institution_id, department_id))
  or (select private.has_permission('institution.registration_import.manage', institution_id))
  or (select private.has_permission('department.registration_import.manage', institution_id, department_id))
);
create policy import_mapping_templates_insert_scoped
on public.import_mapping_templates for insert to authenticated
with check (
  created_by = (select auth.uid())
  and (
    (select private.has_permission('institution.student_import.manage', institution_id))
    or (select private.has_permission('department.student_import.manage', institution_id, department_id))
    or (select private.has_permission('institution.registration_import.manage', institution_id))
    or (select private.has_permission('department.registration_import.manage', institution_id, department_id))
  )
);
create policy import_mapping_templates_update_scoped
on public.import_mapping_templates for update to authenticated
using (
  (select private.has_permission('institution.student_import.manage', institution_id))
  or (select private.has_permission('department.student_import.manage', institution_id, department_id))
  or (select private.has_permission('institution.registration_import.manage', institution_id))
  or (select private.has_permission('department.registration_import.manage', institution_id, department_id))
)
with check (
  (select private.has_permission('institution.student_import.manage', institution_id))
  or (select private.has_permission('department.student_import.manage', institution_id, department_id))
  or (select private.has_permission('institution.registration_import.manage', institution_id))
  or (select private.has_permission('department.registration_import.manage', institution_id, department_id))
);

create policy course_registrations_select_scoped
on public.course_registrations for select to authenticated
using (
  (select private.has_permission('institution.registration_import.manage', institution_id))
  or (select private.has_permission('department.course_registrations.read', institution_id, department_id))
  or (select private.has_permission('department.course_registrations.manage', institution_id, department_id))
);
create policy course_registrations_insert_scoped
on public.course_registrations for insert to authenticated
with check (
  created_by = (select auth.uid()) and updated_by = (select auth.uid())
  and (
    (select private.has_permission('institution.registration_import.manage', institution_id))
    or (select private.has_permission('department.course_registrations.manage', institution_id, department_id))
  )
);
create policy course_registrations_update_scoped
on public.course_registrations for update to authenticated
using (
  (select private.has_permission('institution.registration_import.manage', institution_id))
  or (select private.has_permission('department.course_registrations.manage', institution_id, department_id))
)
with check (
  updated_by = (select auth.uid())
  and (
    (select private.has_permission('institution.registration_import.manage', institution_id))
    or (select private.has_permission('department.course_registrations.manage', institution_id, department_id))
  )
);

-- No deletes: imported and manually managed registrations remain auditable.
revoke all on table public.import_batches, public.import_batch_rows, public.import_approvals,
  public.import_mapping_templates, public.course_registrations from anon, authenticated;
grant select on public.import_batches, public.import_batch_rows, public.import_approvals,
  public.import_mapping_templates, public.course_registrations to authenticated;
grant insert on public.import_batches, public.import_batch_rows, public.import_approvals,
  public.import_mapping_templates, public.course_registrations to authenticated;
grant update on public.import_mapping_templates, public.course_registrations to authenticated;

comment on table public.import_batches is 'Scoped, checksummed student and registration import batch metadata. Source files are never public.';
comment on table public.import_batch_rows is 'Validated staging rows; raw import data is visible only through the parent batch scope.';
comment on table public.import_approvals is 'Append-only decisions recorded for explicitly approved import batches.';
comment on table public.import_mapping_templates is 'Institution- and department-scoped import column mapping templates.';
comment on table public.course_registrations is 'Department-scoped course registrations; no examination eligibility logic is implemented.';

commit;
