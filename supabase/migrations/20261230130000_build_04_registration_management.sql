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
  source_file_deleted_at timestamptz,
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


create or replace function private.guard_import_batch_row_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $build04$
declare
  existing_rows integer;
begin
  if pg_catalog.pg_column_size(new.raw_data) > 32768
    or (new.mapped_data is not null and pg_catalog.pg_column_size(new.mapped_data) > 32768) then
    raise exception 'An import row exceeds the 32 KiB row limit' using errcode = '22001';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(0, pg_catalog.hashtext(new.batch_id::text));
  select pg_catalog.count(*) into existing_rows
  from public.import_batch_rows r where r.batch_id = new.batch_id;
  if existing_rows >= 25000 then
    raise exception 'An import batch cannot exceed 25,000 rows' using errcode = '22023';
  end if;
  return new;
end;
$build04$;
revoke all on function private.guard_import_batch_row_insert() from public, anon, authenticated;
create trigger import_batch_rows_bound_size
before insert on public.import_batch_rows
for each row execute function private.guard_import_batch_row_insert();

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
  and total_rows = 0 and valid_rows = 0 and invalid_rows = 0 and duplicate_rows = 0
  and created_rows = 0 and updated_rows = 0 and skipped_rows = 0 and rejected_rows = 0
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


create unique index import_batches_checksum_scope_unique
  on public.import_batches(institution_id, department_id, import_type, source_sha256)
  where status <> 'failed';

create or replace function private.validate_course_registration()
returns trigger
language plpgsql
set search_path = ''
as $build04$
declare
  student_state text;
  course_state text;
  batch_type text;
  batch_state text;
begin
  select s.student_status into student_state
  from public.students s
  where s.id = new.student_id
    and s.institution_id = new.institution_id
    and s.department_id = new.department_id;
  if not found or student_state <> 'active' then
    raise exception 'Course registration requires an active student in the selected department'
      using errcode = '23514';
  end if;

  select c.status into course_state
  from public.courses c
  where c.id = new.course_id
    and c.institution_id = new.institution_id
    and c.department_id = new.department_id;
  if not found or course_state <> 'active' then
    raise exception 'Course registration requires an active course in the selected department'
      using errcode = '23514';
  end if;

  if new.import_batch_id is not null then
    select b.import_type, b.status into batch_type, batch_state
    from public.import_batches b
    where b.id = new.import_batch_id
      and b.institution_id = new.institution_id
      and b.department_id = new.department_id;
    if not found or batch_type <> 'course_registrations' or batch_state <> 'processing' then
      raise exception 'Course registration import batch is not approved for processing'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$build04$;
revoke all on function private.validate_course_registration() from public, anon, authenticated;
create trigger course_registrations_validate_references
before insert on public.course_registrations
for each row execute function private.validate_course_registration();

-- No deletes: imported and manually managed registrations remain auditable.
revoke all on table public.import_batches, public.import_batch_rows, public.import_approvals,
  public.import_mapping_templates, public.course_registrations from anon, authenticated;
grant select on public.import_batches, public.import_batch_rows, public.import_approvals,
  public.import_mapping_templates, public.course_registrations to authenticated;
grant insert on public.import_batches, public.import_mapping_templates, public.course_registrations to authenticated;
grant update (template_name, column_mapping) on public.import_mapping_templates to authenticated;
grant update (status, status_reason, updated_by) on public.course_registrations to authenticated;

-- Batch lifecycle and approvals are changed only through narrowly scoped RPCs.
revoke insert on public.import_approvals from authenticated;

create or replace function private.guard_build04_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $build04$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$build04$;
revoke all on function private.guard_build04_updated_at() from public, anon, authenticated;

create trigger import_batches_set_updated_at
before update on public.import_batches
for each row execute function private.guard_build04_updated_at();
create trigger import_batch_rows_set_updated_at
before update on public.import_batch_rows
for each row execute function private.guard_build04_updated_at();
create trigger import_mapping_templates_set_updated_at
before update on public.import_mapping_templates
for each row execute function private.guard_build04_updated_at();
create trigger course_registrations_set_updated_at
before update on public.course_registrations
for each row execute function private.guard_build04_updated_at();

create or replace function private.guard_course_registration_immutable()
returns trigger
language plpgsql
set search_path = ''
as $build04$
begin
  if new.id is distinct from old.id
    or new.institution_id is distinct from old.institution_id
    or new.department_id is distinct from old.department_id
    or new.student_id is distinct from old.student_id
    or new.course_id is distinct from old.course_id
    or new.academic_session_id is distinct from old.academic_session_id
    or new.semester_id is distinct from old.semester_id
    or new.import_batch_id is distinct from old.import_batch_id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Course registration identity and scope are immutable'
      using errcode = '23514';
  end if;
  return new;
end;
$build04$;
revoke all on function private.guard_course_registration_immutable() from public, anon, authenticated;
create trigger course_registrations_immutable_scope
before update on public.course_registrations
for each row execute function private.guard_course_registration_immutable();

create or replace function private.transition_import_batch(
  target_batch_id uuid,
  target_status text,
  target_total integer default null,
  target_valid integer default null,
  target_invalid integer default null,
  target_duplicates integer default null
)
returns public.import_batches
language plpgsql
security definer
set search_path = ''
as $build04$
declare
  batch public.import_batches%rowtype;
  allowed boolean := false;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into batch
  from public.import_batches
  where id = target_batch_id
  for update;

  if not found then
    raise exception 'Import batch not found' using errcode = 'P0002';
  end if;

  if not (
    (batch.import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', batch.institution_id))
      or (select private.has_permission('department.student_import.manage', batch.institution_id, batch.department_id))
    ))
    or (batch.import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', batch.institution_id))
      or (select private.has_permission('department.registration_import.manage', batch.institution_id, batch.department_id))
    ))
  ) then
    raise exception 'Not authorised for this import batch' using errcode = '42501';
  end if;

  -- Public callers may only start validation and submit a completed preview.
  -- Processing and terminal states are reserved for the atomic commit function.
  allowed := (batch.status = 'uploaded' and target_status in ('validating', 'failed') and batch.uploaded_by = (select auth.uid()))
    or (batch.status = 'validating' and target_status in ('awaiting_approval', 'failed') and batch.uploaded_by = (select auth.uid()));

  if not allowed then
    raise exception 'Invalid import batch state transition' using errcode = '23514';
  end if;

  if target_status = 'awaiting_approval' then
    if target_total is null or target_valid is null or target_invalid is null or target_duplicates is null
      or target_total < 1 or target_valid < 1 or target_invalid < 0 or target_duplicates < 0
      or target_valid + target_invalid + target_duplicates <> target_total
      or exists (select 1 from public.import_batch_rows r where r.batch_id = target_batch_id and r.row_status = 'pending')
      or target_total <> (select count(*) from public.import_batch_rows r where r.batch_id = target_batch_id)
      or target_total <> (batch.import_options->>'expected_rows')::integer
      or target_valid <> (select count(*) from public.import_batch_rows r where r.batch_id = target_batch_id and r.row_status = 'valid')
      or target_invalid <> (select count(*) from public.import_batch_rows r where r.batch_id = target_batch_id and r.row_status = 'invalid')
      or target_duplicates <> (select count(*) from public.import_batch_rows r where r.batch_id = target_batch_id and r.row_status = 'duplicate') then
      raise exception 'Import validation rows and totals do not match' using errcode = '22023';
    end if;
    update public.import_batches set status = target_status,
      valid_rows = target_valid, invalid_rows = target_invalid, duplicate_rows = target_duplicates
    where id = target_batch_id returning * into batch;
  else
    update public.import_batches set status = target_status
    where id = target_batch_id returning * into batch;
  end if;

  return batch;
end;
$build04$;
revoke all on function private.transition_import_batch(uuid, text, integer, integer, integer, integer) from public, anon;
grant execute on function private.transition_import_batch(uuid, text, integer, integer, integer, integer) to authenticated;

create or replace function public.transition_import_batch(
  target_batch_id uuid,
  target_status text,
  target_total integer default null,
  target_valid integer default null,
  target_invalid integer default null,
  target_duplicates integer default null
)
returns public.import_batches
language sql
security invoker
set search_path = ''
as $build04$
  select private.transition_import_batch(
    target_batch_id, target_status, target_total, target_valid, target_invalid, target_duplicates
  );
$build04$;
revoke all on function public.transition_import_batch(uuid, text, integer, integer, integer, integer) from public, anon;
grant execute on function public.transition_import_batch(uuid, text, integer, integer, integer, integer) to authenticated;

create or replace function private.decide_import_batch(
  target_batch_id uuid,
  target_decision text,
  target_reason text default null
)
returns public.import_batches
language plpgsql
security definer
set search_path = ''
as $build04$
declare
  batch public.import_batches%rowtype;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if target_decision not in ('approved', 'rejected')
    or (target_reason is not null and char_length(target_reason) > 1000) then
    raise exception 'Invalid approval decision' using errcode = '22023';
  end if;

  select * into batch
  from public.import_batches
  where id = target_batch_id
  for update;
  if not found or batch.status <> 'awaiting_approval' then
    raise exception 'Import batch is not awaiting approval' using errcode = '23514';
  end if;

  if not (
    (batch.import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', batch.institution_id))
      or (select private.has_permission('department.student_import.manage', batch.institution_id, batch.department_id))
    ))
    or (batch.import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', batch.institution_id))
      or (select private.has_permission('department.registration_import.manage', batch.institution_id, batch.department_id))
    ))
  ) then
    raise exception 'Not authorised to approve this import batch' using errcode = '42501';
  end if;

  insert into public.import_approvals(batch_id, approved_by, decision, decision_reason)
  values (target_batch_id, (select auth.uid()), target_decision, target_reason);

  update public.import_batches
  set status = case when target_decision = 'approved' then 'approved' else 'rejected' end,
      approved_by = (select auth.uid()),
      approved_at = pg_catalog.now()
  where id = target_batch_id
  returning * into batch;

  return batch;
end;
$build04$;
revoke all on function private.decide_import_batch(uuid, text, text) from public, anon;
grant execute on function private.decide_import_batch(uuid, text, text) to authenticated;

create or replace function public.decide_import_batch(
  target_batch_id uuid,
  target_decision text,
  target_reason text default null
)
returns public.import_batches
language sql
security invoker
set search_path = ''
as $build04$
  select private.decide_import_batch(target_batch_id, target_decision, target_reason);
$build04$;
revoke all on function public.decide_import_batch(uuid, text, text) from public, anon;
grant execute on function public.decide_import_batch(uuid, text, text) to authenticated;

comment on table public.import_batches is 'Scoped, checksummed student and registration import batch metadata. Source files are never public.';
comment on table public.import_batch_rows is 'Validated staging rows; raw import data is visible only through the parent batch scope.';
comment on table public.import_approvals is 'Append-only decisions recorded for explicitly approved import batches.';
comment on table public.import_mapping_templates is 'Institution- and department-scoped import column mapping templates.';
comment on table public.course_registrations is 'Department-scoped course registrations; no examination eligibility logic is implemented.';


create or replace function private.guard_course_registration_reason()
returns trigger
language plpgsql
set search_path = ''
as $build04$
begin
  if tg_op = 'INSERT' then
    if new.import_batch_id is null and nullif(pg_catalog.btrim(new.status_reason), '') is null then
      raise exception 'A reason is required for manual course registration'
        using errcode = '23514';
    end if;
  elsif new.status is distinct from old.status
    and nullif(pg_catalog.btrim(new.status_reason), '') is null then
    raise exception 'A reason is required when changing registration status'
      using errcode = '23514';
  end if;
  return new;
end;
$build04$;
revoke all on function private.guard_course_registration_reason() from public, anon, authenticated;
create trigger course_registrations_reason_required
before insert or update on public.course_registrations
for each row execute function private.guard_course_registration_reason();

-- Import source files live in a private bucket. The path binds each object to
-- the institution, department and already-created batch; no public URLs.
do $build04$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'academic-imports', 'academic-imports', false, 10485760,
      array['text/csv', 'application/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
    )
    on conflict (id) do update set
      public = false,
      file_size_limit = 10485760,
      allowed_mime_types = excluded.allowed_mime_types;

    execute 'create policy academic_imports_select_scoped on storage.objects
      for select to authenticated using (
        bucket_id = ''academic-imports''
        and exists (
          select 1 from public.import_batches b
          where b.id::text = (storage.foldername(name))[3]
            and b.institution_id::text = (storage.foldername(name))[1]
            and b.department_id::text = (storage.foldername(name))[2]
            and (
              b.uploaded_by = (select auth.uid())
              or (select private.has_permission(''department.import_history.read'', b.institution_id, b.department_id))
              or (b.import_type = ''students'' and (
                (select private.has_permission(''institution.student_import.manage'', b.institution_id))
                or (select private.has_permission(''department.student_import.manage'', b.institution_id, b.department_id))
              ))
              or (b.import_type = ''course_registrations'' and (
                (select private.has_permission(''institution.registration_import.manage'', b.institution_id))
                or (select private.has_permission(''department.registration_import.manage'', b.institution_id, b.department_id))
              ))
            )
        )
      )';
    execute 'create policy academic_imports_insert_scoped on storage.objects
      for insert to authenticated with check (
        bucket_id = ''academic-imports''
        and exists (
          select 1 from public.import_batches b
          where b.id::text = (storage.foldername(name))[3]
            and b.institution_id::text = (storage.foldername(name))[1]
            and b.department_id::text = (storage.foldername(name))[2]
            and b.uploaded_by = (select auth.uid())
            and b.status = ''uploaded''
            and (
              (b.import_type = ''students'' and (
                (select private.has_permission(''institution.student_import.manage'', b.institution_id))
                or (select private.has_permission(''department.student_import.manage'', b.institution_id, b.department_id))
              ))
              or (b.import_type = ''course_registrations'' and (
                (select private.has_permission(''institution.registration_import.manage'', b.institution_id))
                or (select private.has_permission(''department.registration_import.manage'', b.institution_id, b.department_id))
              ))
            )
        )
      )';
  end if;
end;
$build04$;

-- Append-only metadata audit. No student field values, source-file contents,
-- or registration reason text are copied into this log.
create table private.import_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null check (entity in ('import_batches', 'import_approvals', 'course_registrations')),
  record_id uuid not null,
  institution_id uuid not null,
  department_id uuid not null,
  changed_fields text[] not null default '{}',
  status_change text,
  created_at timestamptz not null default now()
);
alter table private.import_audit_log enable row level security;
create policy import_audit_log_deny_client_access
on private.import_audit_log for all to anon, authenticated
using (false) with check (false);
revoke all on table private.import_audit_log from public, anon, authenticated;

create or replace function private.audit_build04_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $build04$
declare
  entity_name text := tg_table_name;
  record_uuid uuid;
  institution_uuid uuid;
  department_uuid uuid;
  changed text[] := '{}';
  status_value text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Build 04 records cannot be deleted' using errcode = '23514';
  end if;

  if tg_table_name = 'import_batches' then
    record_uuid := new.id;
    institution_uuid := new.institution_id;
    department_uuid := new.department_id;
    if tg_op = 'INSERT' then changed := array['created']; else
      if new.status is distinct from old.status then
        changed := array_append(changed, 'status');
        status_value := old.status || ' -> ' || new.status;
      end if;
      if new.total_rows is distinct from old.total_rows then changed := array_append(changed, 'total_rows'); end if;
      if new.valid_rows is distinct from old.valid_rows then changed := array_append(changed, 'valid_rows'); end if;
      if new.invalid_rows is distinct from old.invalid_rows then changed := array_append(changed, 'invalid_rows'); end if;
      if new.duplicate_rows is distinct from old.duplicate_rows then changed := array_append(changed, 'duplicate_rows'); end if;
      if new.source_file_deleted_at is distinct from old.source_file_deleted_at then
        changed := array_append(changed, 'source_file_deleted_at');
      end if;
    end if;
  elsif tg_table_name = 'import_approvals' then
    select b.id, b.institution_id, b.department_id
      into record_uuid, institution_uuid, department_uuid
      from public.import_batches b where b.id = new.batch_id;
    changed := array['decision', 'decision_reason'];
    status_value := new.decision;
  else
    record_uuid := new.id;
    institution_uuid := new.institution_id;
    department_uuid := new.department_id;
    if tg_op = 'INSERT' then changed := array['created', 'status']; status_value := new.status;
    elsif new.status is distinct from old.status then
      changed := array['status'];
      status_value := old.status || ' -> ' || new.status;
    else
      changed := array['updated'];
    end if;
  end if;

  insert into private.import_audit_log(
    actor_id, action, entity, record_id, institution_id, department_id, changed_fields, status_change
  ) values (
    (select auth.uid()), lower(tg_op), entity_name, record_uuid, institution_uuid, department_uuid, changed, status_value
  );
  return new;
end;
$build04$;
revoke all on function private.audit_build04_change() from public, anon, authenticated;

create trigger import_batches_audit
after insert or update or delete on public.import_batches
for each row execute function private.audit_build04_change();
create trigger import_approvals_audit
after insert or update or delete on public.import_approvals
for each row execute function private.audit_build04_change();
create trigger course_registrations_audit
after insert or update or delete on public.course_registrations
for each row execute function private.audit_build04_change();

comment on table private.import_audit_log is 'Append-only Build 04 audit metadata; excludes imported student values and file contents.';


-- Server-side validation derives reference IDs from scoped database records.
-- Clients cannot mark a row valid by supplying their own status or error list.
create or replace function private.validate_import_batch_row(
  target_batch_id uuid,
  target_row_id uuid,
  target_mapped_data jsonb
)
returns public.import_batch_rows
language plpgsql
security definer
set search_path = ''
as $build04$
declare
  batch public.import_batches%rowtype;
  staged public.import_batch_rows%rowtype;
  mapped jsonb := target_mapped_data;
  errors jsonb := '[]'::jsonb;
  duplicate_found boolean := false;
  department_name text;
  department_slug text;
  student_matches integer := 0;
  course_matches integer := 0;
  student_uuid uuid;
  course_uuid uuid;
  session_uuid uuid;
  semester_uuid uuid;
  year_value integer;
  student_status_value text;
  registration_status_value text;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if mapped is null or pg_catalog.jsonb_typeof(mapped) <> 'object' then
    raise exception 'Mapped row must be a JSON object' using errcode = '22023';
  end if;

  select * into batch from public.import_batches where id = target_batch_id for share;
  if not found or batch.status <> 'validating' or batch.uploaded_by <> (select auth.uid()) then
    raise exception 'Import batch is not available for validation' using errcode = '42501';
  end if;
  if not (
    (batch.import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', batch.institution_id))
      or (select private.has_permission('department.student_import.manage', batch.institution_id, batch.department_id))
    ))
    or (batch.import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', batch.institution_id))
      or (select private.has_permission('department.registration_import.manage', batch.institution_id, batch.department_id))
    ))
  ) then
    raise exception 'Not authorised for this import batch' using errcode = '42501';
  end if;

  select * into staged from public.import_batch_rows
  where id = target_row_id and batch_id = target_batch_id
  for update;
  if not found or staged.row_status <> 'pending' then
    raise exception 'Import row is missing or already validated' using errcode = '23514';
  end if;

  if coalesce(batch.import_options->>'mode', 'insert_only') <> 'insert_only' then
    raise exception 'Only insert-only imports are enabled until update preview is implemented' using errcode = '22023';
  end if;

  if batch.import_type = 'students' then
    if nullif(pg_catalog.btrim(mapped->>'matric_number'), '') is null
      or (mapped->>'matric_number') !~ ('^[A-Za-z0-9][A-Za-z0-9./_-]{1,39}' || pg_catalog.chr(36)) then
      errors := errors || pg_catalog.jsonb_build_array('Invalid or missing matriculation number.');
    end if;
    if nullif(pg_catalog.btrim(mapped->>'first_name'), '') is null
      or pg_catalog.char_length(pg_catalog.btrim(mapped->>'first_name')) > 100 then
      errors := errors || pg_catalog.jsonb_build_array('First name is required and must be at most 100 characters.');
    end if;
    if nullif(pg_catalog.btrim(mapped->>'last_name'), '') is null
      or pg_catalog.char_length(pg_catalog.btrim(mapped->>'last_name')) > 100 then
      errors := errors || pg_catalog.jsonb_build_array('Last name is required and must be at most 100 characters.');
    end if;
    if nullif(pg_catalog.btrim(mapped->>'programme'), '') is null
      or pg_catalog.char_length(pg_catalog.btrim(mapped->>'programme')) > 160 then
      errors := errors || pg_catalog.jsonb_build_array('Programme is required and must be at most 160 characters.');
    end if;
    if nullif(pg_catalog.btrim(mapped->>'current_level'), '') is null
      or pg_catalog.char_length(pg_catalog.btrim(mapped->>'current_level')) > 24
      or (mapped->>'current_level') !~ ('^[A-Za-z0-9][A-Za-z0-9 /-]*' || pg_catalog.chr(36)) then
      errors := errors || pg_catalog.jsonb_build_array('Current level is required and has an invalid format.');
    end if;
    if coalesce(mapped->>'admission_year', '') !~ ('^[0-9]{4}' || pg_catalog.chr(36)) then
      errors := errors || pg_catalog.jsonb_build_array('Admission year must be a four-digit year.');
    else
      year_value := (mapped->>'admission_year')::integer;
      if year_value < 1900 or year_value > 2200 then
        errors := errors || pg_catalog.jsonb_build_array('Admission year must be between 1900 and 2200.');
      end if;
    end if;
    student_status_value := coalesce(nullif(mapped->>'student_status', ''), 'active');
    if student_status_value not in ('active', 'graduated', 'withdrawn', 'suspended', 'deferred') then
      errors := errors || pg_catalog.jsonb_build_array('Student status is not supported.');
    end if;
    if pg_catalog.char_length(coalesce(mapped->>'middle_name', '')) > 100
      or pg_catalog.char_length(coalesce(mapped->>'gender', '')) > 40 then
      errors := errors || pg_catalog.jsonb_build_array('Middle name or gender exceeds the allowed length.');
    end if;

    select d.name, d.slug into department_name, department_slug
    from public.departments d
    where d.id = batch.department_id and d.institution_id = batch.institution_id;
    if mapped ? 'department' and nullif(pg_catalog.btrim(mapped->>'department'), '') is not null
      and pg_catalog.lower(pg_catalog.btrim(mapped->>'department')) not in
        (pg_catalog.lower(department_name), pg_catalog.lower(department_slug)) then
      errors := errors || pg_catalog.jsonb_build_array('Department does not match the selected import scope.');
    end if;

    select pg_catalog.count(*) into student_matches
    from public.students s
    where s.institution_id = batch.institution_id
      and pg_catalog.lower(s.matric_number) = pg_catalog.lower(pg_catalog.btrim(mapped->>'matric_number'));
    if student_matches > 0 then duplicate_found := true; end if;

    if exists (
      select 1 from public.import_batch_rows other
      where other.batch_id = target_batch_id and other.id <> target_row_id
        and other.mapped_data is not null
        and pg_catalog.lower(pg_catalog.btrim(other.mapped_data->>'matric_number')) =
            pg_catalog.lower(pg_catalog.btrim(mapped->>'matric_number'))
    ) then duplicate_found := true; end if;

  else
    if nullif(pg_catalog.btrim(mapped->>'matric_number'), '') is null then
      errors := errors || pg_catalog.jsonb_build_array('Matriculation number is required.');
    end if;
    if nullif(pg_catalog.btrim(mapped->>'course_code'), '') is null then
      errors := errors || pg_catalog.jsonb_build_array('Course code is required.');
    end if;
    registration_status_value := coalesce(nullif(mapped->>'status', ''), 'registered');
    if registration_status_value not in ('registered', 'dropped', 'withdrawn', 'cancelled') then
      errors := errors || pg_catalog.jsonb_build_array('Registration status is not supported.');
    end if;

    if coalesce(batch.import_options->>'academic_session_id', '') !~* ('^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}' || pg_catalog.chr(36))

      or coalesce(batch.import_options->>'semester_id', '') !~* ('^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}' || pg_catalog.chr(36)) then
      errors := errors || pg_catalog.jsonb_build_array('A valid academic session and semester are required.');
    else
      session_uuid := (batch.import_options->>'academic_session_id')::uuid;
      semester_uuid := (batch.import_options->>'semester_id')::uuid;
      if not exists (
        select 1 from public.academic_sessions s
        where s.id = session_uuid and s.institution_id = batch.institution_id
      ) then
        errors := errors || pg_catalog.jsonb_build_array('Academic session does not belong to the selected institution.');
      end if;
      if not exists (
        select 1 from public.semesters sm
        where sm.id = semester_uuid and sm.academic_session_id = session_uuid
          and sm.institution_id = batch.institution_id
      ) then
        errors := errors || pg_catalog.jsonb_build_array('Semester does not belong to the selected academic session.');
      end if;
    end if;

    select pg_catalog.count(*), (pg_catalog.array_agg(s.id))[1] into student_matches, student_uuid
    from public.students s
    where s.institution_id = batch.institution_id
      and s.department_id = batch.department_id
      and pg_catalog.lower(s.matric_number) = pg_catalog.lower(pg_catalog.btrim(mapped->>'matric_number'));
    if student_matches <> 1 then
      errors := errors || pg_catalog.jsonb_build_array('Matriculation number must resolve to exactly one student in this department.');
    end if;

    select pg_catalog.count(*), (pg_catalog.array_agg(c.id))[1] into course_matches, course_uuid
    from public.courses c
    where c.institution_id = batch.institution_id
      and c.department_id = batch.department_id
      and pg_catalog.lower(c.course_code) = pg_catalog.lower(pg_catalog.btrim(mapped->>'course_code'))
      and c.status = 'active';
    if course_matches <> 1 then
      errors := errors || pg_catalog.jsonb_build_array('Course code must resolve to exactly one active course in this department.');
    end if;

    if student_matches = 1 and course_matches = 1 and session_uuid is not null and semester_uuid is not null then
      if exists (
        select 1 from public.course_registrations cr
        where cr.student_id = student_uuid and cr.course_id = course_uuid
          and cr.academic_session_id = session_uuid and cr.semester_id = semester_uuid
      ) then duplicate_found := true; end if;
      if exists (
        select 1 from public.import_batch_rows other
        where other.batch_id = target_batch_id and other.id <> target_row_id
          and other.mapped_data is not null
          and pg_catalog.lower(pg_catalog.btrim(other.mapped_data->>'matric_number')) =
              pg_catalog.lower(pg_catalog.btrim(mapped->>'matric_number'))
          and pg_catalog.lower(pg_catalog.btrim(other.mapped_data->>'course_code')) =
              pg_catalog.lower(pg_catalog.btrim(mapped->>'course_code'))
      ) then duplicate_found := true; end if;
      mapped := mapped || pg_catalog.jsonb_build_object(
        'student_id', student_uuid, 'course_id', course_uuid,
        'academic_session_id', session_uuid, 'semester_id', semester_uuid,
        'status', registration_status_value
      );
    end if;
  end if;

  if duplicate_found then
    errors := errors || pg_catalog.jsonb_build_array('Duplicate row or existing record detected; no record will be overwritten.');
  end if;

  update public.import_batch_rows
  set mapped_data = mapped,
      validation_errors = errors,
      row_status = case when duplicate_found then 'duplicate'
        when pg_catalog.jsonb_array_length(errors) > 0 then 'invalid' else 'valid' end
  where id = target_row_id
  returning * into staged;

  return staged;
end;
$build04$;
revoke all on function private.validate_import_batch_row(uuid, uuid, jsonb) from public, anon;
grant execute on function private.validate_import_batch_row(uuid, uuid, jsonb) to authenticated;

create or replace function public.validate_import_batch_row(
  target_batch_id uuid,
  target_row_id uuid,
  target_mapped_data jsonb
)
returns public.import_batch_rows
language sql
security invoker
set search_path = ''
as $build04$
  select private.validate_import_batch_row(target_batch_id, target_row_id, target_mapped_data);
$build04$;
revoke all on function public.validate_import_batch_row(uuid, uuid, jsonb) from public, anon;
grant execute on function public.validate_import_batch_row(uuid, uuid, jsonb) to authenticated;


create or replace function private.stage_import_batch_rows(
  target_batch_id uuid,
  target_rows jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $stage$
declare
  batch public.import_batches%rowtype;
  inserted_count integer;
  expected_rows integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if target_rows is null or pg_catalog.jsonb_typeof(target_rows) <> 'array'
    or pg_catalog.jsonb_array_length(target_rows) < 1
    or pg_catalog.jsonb_array_length(target_rows) > 500 then
    raise exception 'Each staging request must contain between 1 and 500 rows' using errcode = '22023';
  end if;

  select * into batch from public.import_batches where id = target_batch_id for share;
  if not found or batch.status <> 'validating' or batch.uploaded_by <> (select auth.uid()) then
    raise exception 'Import batch is not available for staging' using errcode = '42501';
  end if;
  if not (
    (batch.import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', batch.institution_id))
      or (select private.has_permission('department.student_import.manage', batch.institution_id, batch.department_id))
    ))
    or (batch.import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', batch.institution_id))
      or (select private.has_permission('department.registration_import.manage', batch.institution_id, batch.department_id))
    ))
  ) then
    raise exception 'Not authorised for this import batch' using errcode = '42501';
  end if;

  if coalesce(batch.import_options->>'expected_rows', '') !~ ('^[0-9]{1,5}' || pg_catalog.chr(36)) then
    raise exception 'Expected row count is missing or invalid' using errcode = '22023';
  end if;
  expected_rows := (batch.import_options->>'expected_rows')::integer;
  if expected_rows < 1 or expected_rows > 25000 then
    raise exception 'Expected row count is outside the allowed limit' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(target_rows) as item(value)
    where nullif(item.value->>'row_number', '') is null
      or pg_catalog.jsonb_typeof(item.value->'raw_data') <> 'object'
      or pg_catalog.pg_column_size(item.value->'raw_data') > 32768
      or case
        when (item.value->>'row_number') ~ ('^[0-9]{1,5}' || pg_catalog.chr(36))
          then (item.value->>'row_number')::integer < 1 or (item.value->>'row_number')::integer > expected_rows
        else true
      end
  ) then
    raise exception 'Every staged row requires a valid row number and JSON object no larger than 32 KiB' using errcode = '22023';
  end if;

  insert into public.import_batch_rows(batch_id, row_number, raw_data)
  select target_batch_id, (item.value->>'row_number')::integer, item.value->'raw_data'
  from pg_catalog.jsonb_array_elements(target_rows) as item(value)
  on conflict (batch_id, row_number) do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$stage$;
revoke all on function private.stage_import_batch_rows(uuid, jsonb) from public, anon;
grant execute on function private.stage_import_batch_rows(uuid, jsonb) to authenticated;

create or replace function public.stage_import_batch_rows(
  target_batch_id uuid,
  target_rows jsonb
)
returns integer
language sql
security invoker
set search_path = ''
as $stage$
  select private.stage_import_batch_rows(target_batch_id, target_rows);
$stage$;
revoke all on function public.stage_import_batch_rows(uuid, jsonb) from public, anon;
grant execute on function public.stage_import_batch_rows(uuid, jsonb) to authenticated;

create or replace function private.validate_import_batch_rows(
  target_batch_id uuid,
  target_rows jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $validate$
declare
  batch public.import_batches%rowtype;
  validation_item record;
  processed_count integer := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if target_rows is null or pg_catalog.jsonb_typeof(target_rows) <> 'array'
    or pg_catalog.jsonb_array_length(target_rows) < 1
    or pg_catalog.jsonb_array_length(target_rows) > 500 then
    raise exception 'Each validation request must contain between 1 and 500 rows' using errcode = '22023';
  end if;

  select * into batch from public.import_batches where id = target_batch_id for share;
  if not found or batch.status <> 'validating' or batch.uploaded_by <> (select auth.uid()) then
    raise exception 'Import batch is not available for validation' using errcode = '42501';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(target_rows) as input_row(value)
    where nullif(input_row.value->>'row_id', '') is null
      or pg_catalog.jsonb_typeof(input_row.value->'mapped_data') <> 'object'
  ) then
    raise exception 'Every mapped row requires a row ID and JSON object' using errcode = '22023';
  end if;

  for validation_item in
    select value as mapped_row from pg_catalog.jsonb_array_elements(target_rows)
  loop
    perform private.validate_import_batch_row(
      target_batch_id,
      (validation_item.mapped_row->>'row_id')::uuid,
      validation_item.mapped_row->'mapped_data'
    );
    processed_count := processed_count + 1;
  end loop;
  return processed_count;
end;
$validate$;
revoke all on function private.validate_import_batch_rows(uuid, jsonb) from public, anon;
grant execute on function private.validate_import_batch_rows(uuid, jsonb) to authenticated;

create or replace function public.validate_import_batch_rows(
  target_batch_id uuid,
  target_rows jsonb
)
returns integer
language sql
security invoker
set search_path = ''
as $validate$
  select private.validate_import_batch_rows(target_batch_id, target_rows);
$validate$;
revoke all on function public.validate_import_batch_rows(uuid, jsonb) from public, anon;
grant execute on function public.validate_import_batch_rows(uuid, jsonb) to authenticated;

-- Commit is one PostgreSQL transaction. Unique constraints remain authoritative
-- for races across independently validated batches; conflicts become skipped rows.
create or replace function private.commit_import_batch(target_batch_id uuid)
returns public.import_batches
language plpgsql
security definer
set search_path = ''
as $build04$
declare
  batch public.import_batches%rowtype;
  created_count integer := 0;
  skipped_count integer := 0;
  rejected_count integer := 0;
  final_status text;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into batch from public.import_batches where id = target_batch_id for update;
  if not found or batch.status <> 'approved' then
    raise exception 'Import batch is not approved for processing' using errcode = '23514';
  end if;
  if not (
    (batch.import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', batch.institution_id))
      or (select private.has_permission('department.student_import.manage', batch.institution_id, batch.department_id))
    ))
    or (batch.import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', batch.institution_id))
      or (select private.has_permission('department.registration_import.manage', batch.institution_id, batch.department_id))
    ))
  ) then
    raise exception 'Not authorised to process this import batch' using errcode = '42501';
  end if;

  if coalesce(batch.import_options->>'mode', 'insert_only') <> 'insert_only' then
    raise exception 'Only insert-only imports are enabled until update preview is implemented' using errcode = '22023';
  end if;
  if exists (select 1 from public.import_batch_rows r where r.batch_id = target_batch_id and r.row_status = 'pending') then
    raise exception 'Every row must be validated before processing' using errcode = '23514';
  end if;

  update public.import_batches set status = 'processing'
  where id = target_batch_id;

  if batch.import_type = 'students' then
    with inserted as (
      insert into public.students (
        institution_id, department_id, matric_number, first_name, middle_name, last_name,
        gender, programme, current_level, admission_year, student_status
      )
      select batch.institution_id, batch.department_id,
        pg_catalog.btrim(r.mapped_data->>'matric_number'),
        pg_catalog.btrim(r.mapped_data->>'first_name'),
        nullif(pg_catalog.btrim(r.mapped_data->>'middle_name'), ''),
        pg_catalog.btrim(r.mapped_data->>'last_name'),
        nullif(pg_catalog.btrim(r.mapped_data->>'gender'), ''),
        pg_catalog.btrim(r.mapped_data->>'programme'),
        pg_catalog.btrim(r.mapped_data->>'current_level'),
        (r.mapped_data->>'admission_year')::smallint,
        coalesce(nullif(r.mapped_data->>'student_status', ''), 'active')
      from public.import_batch_rows r
      where r.batch_id = target_batch_id and r.row_status = 'valid'
      order by r.row_number
      on conflict do nothing
      returning id, pg_catalog.lower(matric_number) as matric_key
    )
    update public.import_batch_rows r
    set row_status = 'created', target_record_id = i.id
    from inserted i
    where r.batch_id = target_batch_id and r.row_status = 'valid'
      and pg_catalog.lower(r.mapped_data->>'matric_number') = i.matric_key;

    update public.import_batch_rows r
    set row_status = 'skipped', target_record_id = s.id
    from public.students s
    where r.batch_id = target_batch_id and r.row_status = 'valid'
      and s.institution_id = batch.institution_id
      and pg_catalog.lower(s.matric_number) = pg_catalog.lower(r.mapped_data->>'matric_number');
  else
    with inserted as (
      insert into public.course_registrations (
        institution_id, department_id, student_id, course_id,
        academic_session_id, semester_id, status, import_batch_id, created_by, updated_by
      )
      select batch.institution_id, batch.department_id,
        (r.mapped_data->>'student_id')::uuid, (r.mapped_data->>'course_id')::uuid,
        (r.mapped_data->>'academic_session_id')::uuid, (r.mapped_data->>'semester_id')::uuid,
        coalesce(nullif(r.mapped_data->>'status', ''), 'registered'),
        target_batch_id, (select auth.uid()), (select auth.uid())
      from public.import_batch_rows r
      where r.batch_id = target_batch_id and r.row_status = 'valid'
      order by r.row_number
      on conflict do nothing
      returning id, student_id, course_id, academic_session_id, semester_id
    )
    update public.import_batch_rows r
    set row_status = 'created', target_record_id = i.id
    from inserted i
    where r.batch_id = target_batch_id and r.row_status = 'valid'
      and (r.mapped_data->>'student_id')::uuid = i.student_id
      and (r.mapped_data->>'course_id')::uuid = i.course_id
      and (r.mapped_data->>'academic_session_id')::uuid = i.academic_session_id
      and (r.mapped_data->>'semester_id')::uuid = i.semester_id;

    update public.import_batch_rows r
    set row_status = 'skipped', target_record_id = cr.id
    from public.course_registrations cr
    where r.batch_id = target_batch_id and r.row_status = 'valid'
      and cr.student_id = (r.mapped_data->>'student_id')::uuid
      and cr.course_id = (r.mapped_data->>'course_id')::uuid
      and cr.academic_session_id = (r.mapped_data->>'academic_session_id')::uuid
      and cr.semester_id = (r.mapped_data->>'semester_id')::uuid;
  end if;

  select pg_catalog.count(*) filter (where row_status = 'created'),
         pg_catalog.count(*) filter (where row_status = 'skipped'),
         pg_catalog.count(*) filter (where row_status in ('invalid', 'duplicate'))
  into created_count, skipped_count, rejected_count
  from public.import_batch_rows where batch_id = target_batch_id;

  final_status := case when skipped_count + rejected_count > 0
    then 'completed_with_errors' else 'completed' end;

  update public.import_batches
  set created_rows = created_count,
      updated_rows = 0,
      skipped_rows = skipped_count,
      rejected_rows = rejected_count
  where id = target_batch_id;

  update public.import_batches set status = final_status
  where id = target_batch_id;
  select * into batch from public.import_batches where id = target_batch_id;
  return batch;
end;
$build04$;
revoke all on function private.commit_import_batch(uuid) from public, anon;
grant execute on function private.commit_import_batch(uuid) to authenticated;

create or replace function public.commit_import_batch(target_batch_id uuid)
returns public.import_batches
language sql
security invoker
set search_path = ''
as $build04$
  select private.commit_import_batch(target_batch_id);
$build04$;
revoke all on function public.commit_import_batch(uuid) from public, anon;
grant execute on function public.commit_import_batch(uuid) to authenticated;


create or replace function public.search_course_registrations(
  target_institution_id uuid,
  target_department_id uuid,
  target_search text default null,
  target_session_id uuid default null,
  target_semester_id uuid default null,
  target_status text default null,
  target_limit integer default 50,
  target_offset integer default 0
)
returns table (
  registration_id uuid,
  student_id uuid,
  matric_number text,
  student_name text,
  course_id uuid,
  course_code text,
  course_title text,
  academic_session_id uuid,
  academic_session_name text,
  semester_id uuid,
  semester_name text,
  status text,
  status_reason text,
  updated_at timestamptz
)
language plpgsql
security invoker
set search_path = ''
as $search$
begin
  if not (
    (select private.has_permission('department.course_registrations.read', target_institution_id, target_department_id))
    or (select private.has_permission('department.course_registrations.manage', target_institution_id, target_department_id))
    or (select private.has_permission('institution.registration_import.manage', target_institution_id))
  ) then
    raise exception 'Not authorised to read registrations in this scope' using errcode = '42501';
  end if;
  if target_search is not null and pg_catalog.char_length(target_search) > 100 then
    raise exception 'Search term is too long' using errcode = '22023';
  end if;
  if target_status is not null and target_status not in ('registered', 'dropped', 'withdrawn', 'cancelled') then
    raise exception 'Unsupported registration status filter' using errcode = '22023';
  end if;

  return query
  select
    cr.id, s.id, s.matric_number,
    pg_catalog.concat_ws(' ', s.first_name, nullif(s.middle_name, ''), s.last_name),
    c.id, c.course_code, c.course_title,
    ac.id, ac.name, sm.id, sm.name,
    cr.status, cr.status_reason, cr.updated_at
  from public.course_registrations cr
  join public.students s on s.id = cr.student_id
    and s.institution_id = cr.institution_id and s.department_id = cr.department_id
  join public.courses c on c.id = cr.course_id
    and c.institution_id = cr.institution_id and c.department_id = cr.department_id
  join public.academic_sessions ac on ac.id = cr.academic_session_id
    and ac.institution_id = cr.institution_id
  join public.semesters sm on sm.id = cr.semester_id
    and sm.academic_session_id = cr.academic_session_id and sm.institution_id = cr.institution_id
  where cr.institution_id = target_institution_id
    and cr.department_id = target_department_id
    and (target_session_id is null or cr.academic_session_id = target_session_id)
    and (target_semester_id is null or cr.semester_id = target_semester_id)
    and (target_status is null or cr.status = target_status)
    and (
      nullif(pg_catalog.btrim(target_search), '') is null
      or s.matric_number ilike '%' || target_search || '%'
      or s.first_name ilike '%' || target_search || '%'
      or s.middle_name ilike '%' || target_search || '%'
      or s.last_name ilike '%' || target_search || '%'
      or c.course_code ilike '%' || target_search || '%'
      or c.course_title ilike '%' || target_search || '%'
    )
  order by ac.start_date desc, sm.semester_number desc, c.course_code asc, cr.created_at desc
  limit greatest(1, least(coalesce(target_limit, 50), 100))
  offset greatest(0, least(coalesce(target_offset, 0), 100000));
end;
$search$;
revoke all on function public.search_course_registrations(uuid, uuid, text, uuid, uuid, text, integer, integer) from public, anon;
grant execute on function public.search_course_registrations(uuid, uuid, text, uuid, uuid, text, integer, integer) to authenticated;


create or replace function public.get_import_audit_history(
  target_batch_id uuid,
  target_limit integer default 50,
  target_offset integer default 0
)
returns table (
  audit_id uuid,
  action text,
  entity text,
  record_id uuid,
  actor_id uuid,
  actor_name text,
  created_at timestamptz,
  changed_fields text[],
  status_change text
)
language plpgsql
security definer
set search_path = ''
as $audit$
declare
  batch public.import_batches%rowtype;
begin
  select * into batch from public.import_batches where id = target_batch_id;
  if not found then
    raise exception 'Import batch not found' using errcode = 'P0002';
  end if;

  if not (
    (batch.import_type = 'students' and (
      (select private.has_permission('institution.student_import.manage', batch.institution_id))
      or (select private.has_permission('department.student_import.manage', batch.institution_id, batch.department_id))
    ))
    or (batch.import_type = 'course_registrations' and (
      (select private.has_permission('institution.registration_import.manage', batch.institution_id))
      or (select private.has_permission('department.registration_import.manage', batch.institution_id, batch.department_id))
    ))
    or (select private.has_permission('department.import_history.read', batch.institution_id, batch.department_id))
  ) then
    raise exception 'Not authorised to read this import history' using errcode = '42501';
  end if;

  return query
  select
    audit.id,
    audit.action,
    audit.entity,
    audit.record_id,
    audit.actor_id,
    coalesce(profile.full_name, 'Unknown'),
    audit.created_at,
    audit.changed_fields,
    audit.status_change
  from private.import_audit_log audit
  left join public.profiles profile on profile.id = audit.actor_id
  where audit.institution_id = batch.institution_id
    and audit.department_id = batch.department_id
    and (
      (audit.entity in ('import_batches', 'import_approvals') and audit.record_id = batch.id)
      or (
        audit.entity = 'course_registrations'
        and exists (
          select 1 from public.course_registrations registration
          where registration.id = audit.record_id and registration.import_batch_id = batch.id
        )
      )
    )
  order by audit.created_at desc
  limit greatest(1, least(coalesce(target_limit, 50), 100))
  offset greatest(0, least(coalesce(target_offset, 0), 100000));
end;
$audit$;
revoke all on function public.get_import_audit_history(uuid, integer, integer) from public, anon;
grant execute on function public.get_import_audit_history(uuid, integer, integer) to authenticated;

commit;
