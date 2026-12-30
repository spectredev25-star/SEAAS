-- SEAAS Build 02: authentication and scoped RBAC foundation.
-- This migration intentionally creates no academic-domain tables.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 160),
  email text not null,
  avatar_url text,
  account_status text not null default 'pending'
    check (account_status in ('pending', 'active', 'suspended', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 180),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete restrict,
  name text not null check (char_length(trim(name)) between 2 and 180),
  slug text not null check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint departments_institution_slug_unique unique (institution_id, slug),
  constraint departments_id_institution_unique unique (id, institution_id)
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_.]*$'),
  description text not null,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  role_id uuid not null references public.roles(id) on delete cascade,
  permission_id uuid not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_id)
);

create table public.user_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  institution_id uuid references public.institutions(id) on delete restrict,
  department_id uuid,
  role_id uuid not null references public.roles(id) on delete restrict,
  membership_status text not null default 'pending'
    check (membership_status in ('pending', 'active', 'suspended', 'revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint membership_department_requires_institution
    check (department_id is null or institution_id is not null),
  constraint membership_department_matches_institution
    foreign key (department_id, institution_id)
    references public.departments(id, institution_id) on delete restrict
);

create index user_memberships_user_status_idx
  on public.user_memberships (user_id, membership_status);
create index user_memberships_institution_status_idx
  on public.user_memberships (institution_id, membership_status);
create index user_memberships_department_status_idx
  on public.user_memberships (department_id, membership_status);
create unique index user_memberships_unique_active_scope
  on public.user_memberships (
    user_id,
    role_id,
    coalesce(institution_id, '00000000-0000-0000-0000-000000000000'::uuid),
    coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  where membership_status = 'active';

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

create trigger institutions_set_updated_at
before update on public.institutions
for each row execute function private.set_updated_at();

create trigger departments_set_updated_at
before update on public.departments
for each row execute function private.set_updated_at();

create trigger memberships_set_updated_at
before update on public.user_memberships
for each row execute function private.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(
      pg_catalog.left(nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''), 160),
      ''
    ),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function private.validate_membership_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  role_code text;
begin
  select r.code into role_code
  from public.roles r
  where r.id = new.role_id;

  if role_code is null then
    raise exception 'Unknown role assignment' using errcode = '23503';
  end if;

  if role_code = 'platform_admin' then
    if new.institution_id is not null or new.department_id is not null then
      raise exception 'Platform administrator memberships must be platform-scoped'
        using errcode = '23514';
    end if;
  elsif role_code = 'institution_admin' then
    if new.institution_id is null or new.department_id is not null then
      raise exception 'Institution administrator memberships require institution scope only'
        using errcode = '23514';
    end if;
  else
    if new.institution_id is null or new.department_id is null then
      raise exception 'This role requires institution and department scope'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.validate_membership_scope() from public, anon, authenticated;

create trigger user_memberships_validate_scope
before insert or update of institution_id, department_id, role_id
on public.user_memberships
for each row execute function private.validate_membership_scope();

insert into public.roles (code, name, description) values
  ('platform_admin', 'Platform Administrator', 'Platform-level administration without implicit access to institutional academic records.'),
  ('institution_admin', 'Institution Administrator', 'Administration scoped to one institution.'),
  ('department_admin', 'Department Administrator / Examination Officer', 'Examination operations scoped to one department.'),
  ('course_coordinator', 'Course Coordinator', 'Assessment coordination for assigned courses; course-level assignments arrive in a later build.'),
  ('lecturer', 'Lecturer / Invigilator', 'Assigned examination and assessment operations without departmental administration.'),
  ('student', 'Student', 'Reserved for future student-facing functionality; no student portal is enabled.')
on conflict (code) do nothing;

insert into public.permissions (code, description) values
  ('platform.institutions.read', 'Read institution directory and non-academic platform metadata.'),
  ('platform.institutions.manage', 'Create, update, suspend, and archive institution registrations.'),
  ('platform.configuration.manage', 'Manage platform-level configuration.'),
  ('platform.institution_admins.manage', 'Provision institution administrators.'),
  ('platform.operations.read', 'Read platform-level operational information, excluding academic records by default.'),
  ('institution.departments.manage', 'Manage departments within the assigned institution.'),
  ('institution.configuration.read', 'Read institution-level configuration.'),
  ('institution.configuration.manage', 'Manage institution-wide settings.'),
  ('institution.department_admins.manage', 'Provision departmental administrators within the assigned institution.'),
  ('department.academic_configuration.manage', 'Manage departmental academic configuration.'),
  ('department.lecturer_assignments.manage', 'Manage lecturer assignments within the assigned department.'),
  ('department.examinations.oversee', 'Oversee examination operations within the assigned department.'),
  ('department.exceptions.manage', 'Manage authorised examination exceptions within the assigned department.'),
  ('department.reports.read', 'Read departmental reports.'),
  ('department.memberships.manage', 'Manage authorised departmental user assignments.'),
  ('course.assessment.configure', 'Configure assessment components for assigned courses.'),
  ('course.lecturers.assign', 'Assign lecturers to assessment components where authorised.'),
  ('course.assessment.progress.read', 'Review assessment progress for assigned courses.'),
  ('course.results.moderate', 'Moderate results for assigned courses.'),
  ('course.results.approve', 'Approve results within assigned course authority.'),
  ('course.examinations.access', 'Access assigned course examinations.'),
  ('examination.identity.verify', 'Verify student identity during an assigned examination.'),
  ('examination.attendance.record', 'Record attendance during an assigned examination.'),
  ('examination.scripts.track', 'Track scripts where explicitly assigned.'),
  ('assessment.scores.enter', 'Enter assigned assessment scores.'),
  ('student.portal.access', 'Reserved permission for future student-facing functionality.')
on conflict (code) do nothing;

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from (values
  ('platform_admin', 'platform.institutions.read'),
  ('platform_admin', 'platform.institutions.manage'),
  ('platform_admin', 'platform.configuration.manage'),
  ('platform_admin', 'platform.institution_admins.manage'),
  ('platform_admin', 'platform.operations.read'),
  ('institution_admin', 'institution.departments.manage'),
  ('institution_admin', 'institution.configuration.read'),
  ('institution_admin', 'institution.configuration.manage'),
  ('institution_admin', 'institution.department_admins.manage'),
  ('department_admin', 'department.academic_configuration.manage'),
  ('department_admin', 'department.lecturer_assignments.manage'),
  ('department_admin', 'department.examinations.oversee'),
  ('department_admin', 'department.exceptions.manage'),
  ('department_admin', 'department.reports.read'),
  ('department_admin', 'department.memberships.manage'),
  ('course_coordinator', 'course.assessment.configure'),
  ('course_coordinator', 'course.lecturers.assign'),
  ('course_coordinator', 'course.assessment.progress.read'),
  ('course_coordinator', 'course.results.moderate'),
  ('course_coordinator', 'course.results.approve'),
  ('course_coordinator', 'course.examinations.access'),
  ('lecturer', 'course.examinations.access'),
  ('lecturer', 'examination.identity.verify'),
  ('lecturer', 'examination.attendance.record'),
  ('lecturer', 'examination.scripts.track'),
  ('lecturer', 'assessment.scores.enter'),
  ('student', 'student.portal.access')
) as mapping(role_code, permission_code)
join public.roles r on r.code = mapping.role_code
join public.permissions p on p.code = mapping.permission_code
on conflict do nothing;

create or replace function private.is_active_app_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = (select auth.uid())
      and p.account_status = 'active'
      and u.email_confirmed_at is not null
  );
$$;

create or replace function private.has_permission(
  permission_code text,
  target_institution_id uuid default null,
  target_department_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_memberships um
    join public.roles r on r.id = um.role_id
    join public.role_permissions rp on rp.role_id = r.id
    join public.permissions p on p.id = rp.permission_id
    join public.profiles profile on profile.id = um.user_id
    join auth.users auth_user on auth_user.id = um.user_id
    where um.user_id = (select auth.uid())
      and um.membership_status = 'active'
      and profile.account_status = 'active'
      and auth_user.email_confirmed_at is not null
      and p.code = permission_code
      and (target_institution_id is null or um.institution_id = target_institution_id)
      and (
        target_department_id is null
        or um.department_id = target_department_id
        or (um.department_id is null and r.code = 'institution_admin')
      )
  );
$$;

revoke all on function private.is_active_app_user() from public, anon;
revoke all on function private.has_permission(text, uuid, uuid) from public, anon;
grant execute on function private.is_active_app_user() to authenticated;
grant execute on function private.has_permission(text, uuid, uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.institutions enable row level security;
alter table public.departments enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_memberships enable row level security;

create policy profiles_select_self
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy profiles_update_self
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy institutions_select_scoped
on public.institutions for select to authenticated
using (
  (select private.has_permission('platform.institutions.read'))
  or (select private.has_permission('institution.configuration.read', id))
  or (select private.has_permission('department.academic_configuration.manage', id))
);

create policy departments_select_scoped
on public.departments for select to authenticated
using (
  (select private.has_permission('platform.institutions.read'))
  or (select private.has_permission('institution.departments.manage', institution_id))
  or (select private.has_permission('department.academic_configuration.manage', institution_id, id))
  or (select private.has_permission('department.examinations.oversee', institution_id, id))
);

create policy roles_select_active_users
on public.roles for select to authenticated
using ((select private.is_active_app_user()));

create policy permissions_select_active_users
on public.permissions for select to authenticated
using ((select private.is_active_app_user()));

create policy role_permissions_select_active_users
on public.role_permissions for select to authenticated
using ((select private.is_active_app_user()));

create policy memberships_select_self
on public.user_memberships for select to authenticated
using (user_id = (select auth.uid()));

revoke all on table
  public.profiles,
  public.institutions,
  public.departments,
  public.roles,
  public.permissions,
  public.role_permissions,
  public.user_memberships
from anon, authenticated;

grant select on table
  public.profiles,
  public.institutions,
  public.departments,
  public.roles,
  public.permissions,
  public.role_permissions,
  public.user_memberships
to authenticated;

grant update (full_name, avatar_url) on public.profiles to authenticated;

comment on schema private is 'Non-exposed authorization helpers. Do not add this schema to PostgREST exposed schemas.';
comment on function private.is_active_app_user() is 'SECURITY DEFINER RLS helper; verifies a confirmed auth.users email and active profile. Keep private schema non-exposed.';
comment on function private.has_permission(text, uuid, uuid) is 'SECURITY DEFINER RLS helper; evaluates active role permissions within explicit institution and department scope. Keep private schema non-exposed.';
