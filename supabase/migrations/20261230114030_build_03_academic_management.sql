-- SEAAS Build 03: academic management foundation.
-- Reuses Build 02 institutions, departments, profiles, roles, permissions and memberships.
-- No production/sample academic records are inserted.

begin;

-- Extend the existing permission catalogue without replacing any existing mapping.
insert into public.permissions (code, description) values
  ('institution.students.manage', 'Manage student records within the assigned institution.'),
  ('institution.courses.manage', 'Manage courses within the assigned institution.'),
  ('institution.academic_sessions.manage', 'Manage academic sessions and semesters within the assigned institution.'),
  ('institution.lecturers.assign', 'Assign lecturers to courses within the assigned institution.'),
  ('department.students.manage', 'Manage student records within the assigned department.'),
  ('department.courses.manage', 'Manage courses within the assigned department.'),
  ('department.academic_sessions.manage', 'Manage academic sessions and semesters for the assigned department institution.'),
  ('department.lecturers.assign', 'Assign lecturers to courses within the assigned department.'),
  ('department.academic_records.read', 'Read academic records within the assigned department.')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('institution_admin', 'institution.students.manage'),
  ('institution_admin', 'institution.courses.manage'),
  ('institution_admin', 'institution.academic_sessions.manage'),
  ('institution_admin', 'institution.lecturers.assign'),
  ('department_admin', 'department.students.manage'),
  ('department_admin', 'department.courses.manage'),
  ('department_admin', 'department.academic_sessions.manage'),
  ('department_admin', 'department.lecturers.assign'),
  ('department_admin', 'department.academic_records.read')
) as mapping(role_code, permission_code)
join public.roles r on r.code = mapping.role_code
join public.permissions p on p.code = mapping.permission_code
on conflict do nothing;

-- Academic sessions are institution-scoped. At most one current session per institution.
create table public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  start_date date not null,
  end_date date not null,
  status text not null default 'planned' check (status in ('planned', 'active', 'archived')),
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint academic_sessions_date_order check (end_date > start_date),
  constraint academic_sessions_institution_name_unique unique (institution_id, name),
  constraint academic_sessions_id_institution_unique unique (id, institution_id),
  constraint academic_sessions_current_requires_active check (not is_current or status = 'active')
);

create unique index academic_sessions_one_current_per_institution
  on public.academic_sessions(institution_id) where is_current;
create index academic_sessions_institution_dates_idx
  on public.academic_sessions(institution_id, start_date desc, end_date);

-- Semester numbering is optional to support institution-specific naming conventions.
create table public.semesters (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  academic_session_id uuid not null,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  semester_number smallint,
  start_date date not null,
  end_date date not null,
  status text not null default 'planned' check (status in ('planned', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint semesters_date_order check (end_date > start_date),
  constraint semesters_number_positive check (semester_number is null or semester_number > 0),
  constraint semesters_session_fk foreign key (academic_session_id, institution_id)
    references public.academic_sessions(id, institution_id) on delete restrict,
  constraint semesters_id_session_institution_unique unique (id, academic_session_id, institution_id),
  constraint semesters_session_name_unique unique (academic_session_id, name)
);

create unique index semesters_session_number_unique
  on public.semesters(academic_session_id, semester_number)
  where semester_number is not null;
create index semesters_session_dates_idx
  on public.semesters(academic_session_id, start_date, end_date);

-- Courses are department-scoped and institution-scoped by a composite FK.
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  department_id uuid not null,
  course_code text not null check (
    char_length(btrim(course_code)) between 2 and 24
    and course_code ~ '^[A-Za-z0-9][A-Za-z0-9._/-]*$'
  ),
  course_title text not null check (char_length(btrim(course_title)) between 2 and 180),
  course_description text check (course_description is null or char_length(course_description) <= 4000),
  credit_units smallint not null check (credit_units between 1 and 30),
  course_level text not null check (
    char_length(btrim(course_level)) between 1 and 24
    and course_level ~ '^[A-Za-z0-9][A-Za-z0-9 /-]*$'
  ),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint courses_department_institution_fk foreign key (department_id, institution_id)
    references public.departments(id, institution_id) on delete restrict,
  constraint courses_id_scope_unique unique (id, institution_id, department_id)
);

create unique index courses_department_code_ci_unique on public.courses(institution_id, department_id, lower(course_code));
create index courses_department_status_idx on public.courses(department_id, status);
create index courses_institution_level_idx on public.courses(institution_id, course_level);
create index courses_title_search_idx on public.courses using gin (to_tsvector('simple', course_title));

-- Student records are institutional records, not Auth identities.
create table public.students (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  department_id uuid not null,
  matric_number text not null check (
    char_length(btrim(matric_number)) between 2 and 40
    and matric_number ~ '^[A-Za-z0-9][A-Za-z0-9./_-]*$'
  ),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 100),
  middle_name text check (middle_name is null or char_length(middle_name) <= 100),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 100),
  gender text check (gender is null or char_length(gender) <= 40),
  programme text not null check (char_length(btrim(programme)) between 1 and 160),
  current_level text not null check (char_length(btrim(current_level)) between 1 and 24),
  admission_year smallint not null check (admission_year between 1900 and 2200),
  student_status text not null default 'active'
    check (student_status in ('active', 'graduated', 'withdrawn', 'suspended', 'deferred')),
  photo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint students_department_institution_fk foreign key (department_id, institution_id)
    references public.departments(id, institution_id) on delete restrict,
  constraint students_id_scope_unique unique (id, institution_id, department_id),
  constraint students_photo_path_safe check (
    photo_path is null or (
      char_length(photo_path) <= 512
      and photo_path !~ '(^/|(^|/)\.\.?(/|$)|[[:cntrl:]])'
    )
  )
);

create unique index students_institution_matric_ci_unique on public.students(institution_id, lower(matric_number));
create index students_department_status_idx on public.students(department_id, student_status);
create index students_department_programme_idx on public.students(department_id, programme);
create index students_institution_level_idx on public.students(institution_id, current_level);
create index students_name_search_idx on public.students using gin (
  to_tsvector('simple', coalesce(first_name, '') || ' ' || coalesce(middle_name, '') || ' ' || coalesce(last_name, ''))
);

-- Assignment rows are historical: revocation changes status rather than deleting the row.
create table public.lecturer_assignments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null,
  department_id uuid not null,
  lecturer_user_id uuid not null references auth.users(id) on delete restrict,
  course_id uuid not null,
  academic_session_id uuid not null,
  semester_id uuid,
  assignment_status text not null default 'active' check (assignment_status in ('active', 'revoked')),
  assigned_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lecturer_assignments_department_institution_fk foreign key (department_id, institution_id)
    references public.departments(id, institution_id) on delete restrict,
  constraint lecturer_assignments_course_scope_fk foreign key (course_id, institution_id, department_id)
    references public.courses(id, institution_id, department_id) on delete restrict,
  constraint lecturer_assignments_session_scope_fk foreign key (academic_session_id, institution_id)
    references public.academic_sessions(id, institution_id) on delete restrict,
  constraint lecturer_assignments_semester_scope_fk foreign key (semester_id, academic_session_id, institution_id)
    references public.semesters(id, academic_session_id, institution_id) on delete restrict
);

create unique index lecturer_assignments_active_unique
  on public.lecturer_assignments (
    lecturer_user_id, course_id, academic_session_id,
    coalesce(semester_id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) where assignment_status = 'active';
create index lecturer_assignments_lecturer_status_idx
  on public.lecturer_assignments(lecturer_user_id, assignment_status);
create index lecturer_assignments_department_status_idx
  on public.lecturer_assignments(department_id, assignment_status);
create index lecturer_assignments_course_session_idx
  on public.lecturer_assignments(course_id, academic_session_id);

-- Shared timestamp maintenance from the Build 02 private helper.
create trigger academic_sessions_set_updated_at before update on public.academic_sessions
for each row execute function private.set_updated_at();
create trigger semesters_set_updated_at before update on public.semesters
for each row execute function private.set_updated_at();
create trigger courses_set_updated_at before update on public.courses
for each row execute function private.set_updated_at();
create trigger students_set_updated_at before update on public.students
for each row execute function private.set_updated_at();
create trigger lecturer_assignments_set_updated_at before update on public.lecturer_assignments
for each row execute function private.set_updated_at();

-- Parent-date checks are deferred to trigger time so both parent and child updates are validated.
create or replace function private.validate_semester_dates()
returns trigger language plpgsql set search_path = ''
as $$
declare session_start date; session_end date;
begin
  select s.start_date, s.end_date into session_start, session_end
  from public.academic_sessions s
  where s.id = new.academic_session_id and s.institution_id = new.institution_id;
  if session_start is null or new.start_date < session_start or new.end_date > session_end then
    raise exception 'Semester dates must fit within the academic session' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_semester_dates() from public, anon, authenticated;
create trigger semesters_validate_dates before insert or update of academic_session_id, institution_id, start_date, end_date
on public.semesters for each row execute function private.validate_semester_dates();

create or replace function private.prevent_session_invalidating_semesters()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if exists (
    select 1 from public.semesters s
    where s.academic_session_id = old.id
      and (s.start_date < new.start_date or s.end_date > new.end_date)
  ) then
    raise exception 'Session dates cannot exclude existing semester dates' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_session_invalidating_semesters() from public, anon, authenticated;
create trigger academic_sessions_preserve_semesters before update of start_date, end_date
on public.academic_sessions for each row execute function private.prevent_session_invalidating_semesters();

-- Validate lecturer eligibility and keep assignment scope immutable.
create or replace function private.validate_lecturer_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.assigned_by is distinct from (select auth.uid()) then
    raise exception 'Assignment actor must match the authenticated user' using errcode = '42501';
  end if;
  if not (
    (select private.has_permission('institution.lecturers.assign', new.institution_id))
    or (select private.has_permission('department.lecturers.assign', new.institution_id, new.department_id))
  ) then
    raise exception 'Not authorised to manage lecturer assignments' using errcode = '42501';
  end if;
  if not exists (
    select 1
    from public.user_memberships um
    join public.roles r on r.id = um.role_id
    join public.profiles p on p.id = um.user_id
    join auth.users u on u.id = um.user_id
    where um.user_id = new.lecturer_user_id
      and um.institution_id = new.institution_id
      and um.department_id = new.department_id
      and um.membership_status = 'active'
      and r.code in ('lecturer', 'course_coordinator')
      and p.account_status = 'active'
      and u.email_confirmed_at is not null
  ) then
    raise exception 'Lecturer must have an active verified lecturer membership in this department' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and (
    new.institution_id is distinct from old.institution_id
    or new.department_id is distinct from old.department_id
    or new.lecturer_user_id is distinct from old.lecturer_user_id
    or new.course_id is distinct from old.course_id
    or new.academic_session_id is distinct from old.academic_session_id
    or new.semester_id is distinct from old.semester_id
    or new.assigned_by is distinct from old.assigned_by
  ) then
    raise exception 'Assignment scope is immutable; revoke and create a new assignment' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_lecturer_assignment() from public, anon, authenticated;
create trigger lecturer_assignments_validate before insert or update on public.lecturer_assignments
for each row execute function private.validate_lecturer_assignment();

-- Institution and department edits are audited; department institutional ownership is immutable.
create or replace function private.prevent_academic_scope_transfer()
returns trigger language plpgsql set search_path = ''
as $$
declare before_data jsonb := to_jsonb(old); after_data jsonb := to_jsonb(new); strict_key text;
begin
  if after_data ->> 'id' is distinct from before_data ->> 'id' then
    raise exception 'Academic record identifiers are immutable' using errcode = '23514';
  end if;
  foreach strict_key in array array['institution_id', 'department_id', 'academic_session_id'] loop
    if before_data ? strict_key and after_data ->> strict_key is distinct from before_data ->> strict_key then
      raise exception 'Academic record scope is immutable; use an authorised transfer workflow' using errcode = '23514';
    end if;
  end loop;
  return new;
end;
$$;

revoke all on function private.prevent_academic_scope_transfer() from public, anon, authenticated;
create trigger academic_sessions_scope_immutable before update on public.academic_sessions for each row execute function private.prevent_academic_scope_transfer();
create trigger semesters_scope_immutable before update on public.semesters for each row execute function private.prevent_academic_scope_transfer();
create trigger courses_scope_immutable before update on public.courses for each row execute function private.prevent_academic_scope_transfer();
create trigger students_scope_immutable before update on public.students for each row execute function private.prevent_academic_scope_transfer();

create or replace function private.prevent_department_transfer()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.id is distinct from old.id then
    raise exception 'Department identifiers are immutable' using errcode = '23514';
  end if;
  if new.institution_id is distinct from old.institution_id then
    raise exception 'Department institutional ownership cannot be changed through ordinary updates' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_department_transfer() from public, anon, authenticated;
create trigger departments_prevent_transfer before update of institution_id on public.departments
for each row execute function private.prevent_department_transfer();

create or replace function private.guard_institution_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not (select private.has_permission('platform.institutions.manage')) then
    if new.id is distinct from old.id then
    raise exception 'Institution identifiers are immutable' using errcode = '23514';
  end if;
  if new.slug is distinct from old.slug or new.status is distinct from old.status then
      raise exception 'Only platform administrators may change institution slug or status' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_institution_update() from public, anon, authenticated;
create trigger institutions_guard_update before update on public.institutions
for each row execute function private.guard_institution_update();

-- Private audit log: no client grants, no public API, no client mutation.
create table private.academic_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  entity text not null,
  record_id uuid not null,
  institution_id uuid,
  department_id uuid,
  changed_fields text[] not null default '{}',
  status_change jsonb,
  occurred_at timestamptz not null default now()
);
create index academic_audit_log_entity_time_idx on private.academic_audit_log(entity, occurred_at desc);
create index academic_audit_log_scope_time_idx on private.academic_audit_log(institution_id, department_id, occurred_at desc);
revoke all on private.academic_audit_log from public, anon, authenticated;

create or replace function private.audit_academic_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  before_row jsonb;
  after_row jsonb;
  changed text[];
  record_uuid uuid;
  inst uuid;
  dept uuid;
  status_meta jsonb;
begin
  if tg_op = 'INSERT' then
    before_row := '{}'::jsonb;
    after_row := to_jsonb(new);
    record_uuid := (after_row ->> 'id')::uuid;
  elsif tg_op = 'DELETE' then
    before_row := to_jsonb(old);
    after_row := '{}'::jsonb;
    record_uuid := (before_row ->> 'id')::uuid;
  else
    before_row := to_jsonb(old);
    after_row := to_jsonb(new);
    record_uuid := (after_row ->> 'id')::uuid;
  end if;

  select coalesce(array_agg(k order by k), '{}'::text[]) into changed
  from (
    select key as k from jsonb_each(before_row)
    union
    select key as k from jsonb_each(after_row)
  ) keys
  where before_row -> k is distinct from after_row -> k
    and k not in ('created_at', 'updated_at', 'photo_path');

  inst := nullif(coalesce(after_row ->> 'institution_id', before_row ->> 'institution_id'), '')::uuid;
  dept := nullif(coalesce(after_row ->> 'department_id', before_row ->> 'department_id'), '')::uuid;

  if before_row ? 'status' or after_row ? 'status' then
    status_meta := jsonb_build_object('before', before_row -> 'status', 'after', after_row -> 'status');
  elsif before_row ? 'student_status' or after_row ? 'student_status' then
    status_meta := jsonb_build_object('before', before_row -> 'student_status', 'after', after_row -> 'student_status');
  elsif before_row ? 'assignment_status' or after_row ? 'assignment_status' then
    status_meta := jsonb_build_object('before', before_row -> 'assignment_status', 'after', after_row -> 'assignment_status');
  end if;

  insert into private.academic_audit_log (
    actor_id, action, entity, record_id, institution_id, department_id, changed_fields, status_change
  ) values (
    (select auth.uid()), tg_op, tg_table_name, record_uuid, inst, dept, changed, status_meta
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.audit_academic_change() from public, anon, authenticated;

create trigger audit_institutions after insert or update or delete on public.institutions
for each row execute function private.audit_academic_change();
create trigger audit_departments after insert or update or delete on public.departments
for each row execute function private.audit_academic_change();
create trigger audit_academic_sessions after insert or update or delete on public.academic_sessions
for each row execute function private.audit_academic_change();
create trigger audit_semesters after insert or update or delete on public.semesters
for each row execute function private.audit_academic_change();
create trigger audit_courses after insert or update or delete on public.courses
for each row execute function private.audit_academic_change();
create trigger audit_students after insert or update or delete on public.students
for each row execute function private.audit_academic_change();
create trigger audit_lecturer_assignments after insert or update or delete on public.lecturer_assignments
for each row execute function private.audit_academic_change();

-- Explicit least-privilege grants; RLS remains authoritative for row scope.
alter table public.academic_sessions enable row level security;
alter table public.semesters enable row level security;
alter table public.courses enable row level security;
alter table public.students enable row level security;
alter table public.lecturer_assignments enable row level security;

revoke all on public.academic_sessions, public.semesters, public.courses, public.students, public.lecturer_assignments from anon, authenticated;
grant select, insert, update on public.academic_sessions, public.semesters, public.courses, public.students, public.lecturer_assignments to authenticated;

-- Existing institutions/departments remain the same tables; only scoped operations are added.
grant insert, update on public.institutions, public.departments to authenticated;

create policy institutions_insert_platform
on public.institutions for insert to authenticated
with check ((select private.has_permission('platform.institutions.manage')));
create policy institutions_update_scoped
on public.institutions for update to authenticated
using (
  (select private.has_permission('platform.institutions.manage'))
  or (select private.has_permission('institution.configuration.manage', id))
)
with check (
  (select private.has_permission('platform.institutions.manage'))
  or (select private.has_permission('institution.configuration.manage', id))
);

create policy departments_insert_institution
on public.departments for insert to authenticated
with check ((select private.has_permission('institution.departments.manage', institution_id)));
create policy departments_update_institution
on public.departments for update to authenticated
using ((select private.has_permission('institution.departments.manage', institution_id)))
with check ((select private.has_permission('institution.departments.manage', institution_id)));

create policy academic_sessions_select_scoped
on public.academic_sessions for select to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
  or exists (select 1 from public.lecturer_assignments la where la.academic_session_id = academic_sessions.id and la.lecturer_user_id = (select auth.uid()) and la.assignment_status = 'active')
);
create policy academic_sessions_insert_scoped
on public.academic_sessions for insert to authenticated
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
);
create policy academic_sessions_update_scoped
on public.academic_sessions for update to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
)
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
);

create policy semesters_select_scoped
on public.semesters for select to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
  or exists (select 1 from public.lecturer_assignments la where la.academic_session_id = semesters.academic_session_id and la.semester_id = semesters.id and la.lecturer_user_id = (select auth.uid()) and la.assignment_status = 'active')
);
create policy semesters_insert_scoped
on public.semesters for insert to authenticated
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
);
create policy semesters_update_scoped
on public.semesters for update to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
)
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
);

create policy courses_select_scoped
on public.courses for select to authenticated
using (
  (select private.has_permission('institution.courses.manage', institution_id))
  or (select private.has_permission('department.courses.manage', institution_id, department_id))
  or exists (
    select 1 from public.lecturer_assignments la
    where la.course_id = courses.id
      and la.lecturer_user_id = (select auth.uid())
      and la.assignment_status = 'active'
  )
);
create policy courses_insert_scoped
on public.courses for insert to authenticated
with check (
  (select private.has_permission('institution.courses.manage', institution_id))
  or (select private.has_permission('department.courses.manage', institution_id, department_id))
);
create policy courses_update_scoped
on public.courses for update to authenticated
using (
  (select private.has_permission('institution.courses.manage', institution_id))
  or (select private.has_permission('department.courses.manage', institution_id, department_id))
)
with check (
  (select private.has_permission('institution.courses.manage', institution_id))
  or (select private.has_permission('department.courses.manage', institution_id, department_id))
);

create policy students_select_scoped
on public.students for select to authenticated
using (
  (select private.has_permission('institution.students.manage', institution_id))
  or (select private.has_permission('department.students.manage', institution_id, department_id))
);
create policy students_insert_scoped
on public.students for insert to authenticated
with check (
  (select private.has_permission('institution.students.manage', institution_id))
  or (select private.has_permission('department.students.manage', institution_id, department_id))
);
create policy students_update_scoped
on public.students for update to authenticated
using (
  (select private.has_permission('institution.students.manage', institution_id))
  or (select private.has_permission('department.students.manage', institution_id, department_id))
)
with check (
  (select private.has_permission('institution.students.manage', institution_id))
  or (select private.has_permission('department.students.manage', institution_id, department_id))
);

create policy lecturer_assignments_select_scoped
on public.lecturer_assignments for select to authenticated
using (
  lecturer_user_id = (select auth.uid())
  or (select private.has_permission('institution.lecturers.assign', institution_id))
  or (select private.has_permission('department.lecturers.assign', institution_id, department_id))
);
create policy lecturer_assignments_insert_scoped
on public.lecturer_assignments for insert to authenticated
with check (
  (select private.has_permission('institution.lecturers.assign', institution_id))
  or (select private.has_permission('department.lecturers.assign', institution_id, department_id))
);
create policy lecturer_assignments_update_scoped
on public.lecturer_assignments for update to authenticated
using (
  (select private.has_permission('institution.lecturers.assign', institution_id))
  or (select private.has_permission('department.lecturers.assign', institution_id, department_id))
)
with check (
  (select private.has_permission('institution.lecturers.assign', institution_id))
  or (select private.has_permission('department.lecturers.assign', institution_id, department_id))
);

-- Student photos: private bucket, short-lived signed URLs, no public URLs or overwrite/delete policies.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('student-photos', 'student-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set
      public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];
  end if;
  if to_regclass('storage.objects') is not null then
    execute 'create policy student_photos_select_scoped on storage.objects for select to authenticated using (
      bucket_id = ''student-photos''
      and exists (
        select 1 from public.students s
        where s.id::text = (storage.foldername(name))[3]
          and s.institution_id::text = (storage.foldername(name))[1]
          and s.department_id::text = (storage.foldername(name))[2]
          and (
            (select private.has_permission(''institution.students.manage'', s.institution_id))
            or (select private.has_permission(''department.students.manage'', s.institution_id, s.department_id))
          )
      )
    )';
    execute 'create policy student_photos_insert_scoped on storage.objects for insert to authenticated with check (
      bucket_id = ''student-photos''
      and exists (
        select 1 from public.students s
        where s.id::text = (storage.foldername(name))[3]
          and s.institution_id::text = (storage.foldername(name))[1]
          and s.department_id::text = (storage.foldername(name))[2]
          and (
            (select private.has_permission(''institution.students.manage'', s.institution_id))
            or (select private.has_permission(''department.students.manage'', s.institution_id, s.department_id))
          )
      )
    )';
  end if;
end;
$$;

comment on table public.academic_sessions is 'Institution-scoped academic calendars; one current session per institution.';
comment on table public.semesters is 'Institution-specific semesters bounded by their parent academic session.';
comment on table public.courses is 'Department-scoped courses with composite institutional integrity.';
comment on table public.students is 'Institutional student records; not Supabase Auth identities.';
comment on table public.lecturer_assignments is 'Historical course lecturer assignments; revoke rather than delete.';
comment on table private.academic_audit_log is 'Private append-only audit log for sensitive academic and organizational changes.';
comment on schema private is 'Non-exposed internal authorization and audit schema.';

commit;
