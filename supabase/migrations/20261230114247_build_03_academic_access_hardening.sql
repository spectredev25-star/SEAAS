-- Build 03 hardening: restricted lecturer directory RPC, photo cleanup and assignment status checks.
begin;

alter table private.academic_audit_log enable row level security;

create or replace function private.validate_lecturer_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare course_state text; session_state text; semester_state text;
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
    raise exception 'Assignee must have an active verified lecturer or course coordinator membership in this department' using errcode = '23514';
  end if;
  select c.status into course_state from public.courses c
    where c.id = new.course_id and c.institution_id = new.institution_id and c.department_id = new.department_id;
  select s.status into session_state from public.academic_sessions s
    where s.id = new.academic_session_id and s.institution_id = new.institution_id;
  if course_state is distinct from 'active' or session_state = 'archived' then
    raise exception 'Assignments require an active course and a non-archived academic session' using errcode = '23514';
  end if;
  if new.semester_id is not null then
    select sm.status into semester_state from public.semesters sm
      where sm.id = new.semester_id and sm.academic_session_id = new.academic_session_id and sm.institution_id = new.institution_id;
    if semester_state = 'archived' or semester_state is null then
      raise exception 'Assignments cannot target an archived or invalid semester' using errcode = '23514';
    end if;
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

-- This narrowly scoped SECURITY DEFINER RPC returns only assignable lecturer identities.
-- It is callable only by authenticated administrators with a matching institution or department permission.
create or replace function public.list_assignable_lecturers(
  target_institution_id uuid,
  target_department_id uuid default null
)
returns table (user_id uuid, full_name text, email text, department_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if target_department_id is null then
    if not (select private.has_permission('institution.lecturers.assign', target_institution_id)) then
      raise exception 'Not authorised to list lecturers' using errcode = '42501';
    end if;
  elsif not (
    (select private.has_permission('institution.lecturers.assign', target_institution_id))
    or (select private.has_permission('department.lecturers.assign', target_institution_id, target_department_id))
  ) then
    raise exception 'Not authorised to list lecturers' using errcode = '42501';
  end if;

  return query
    select p.id, p.full_name, p.email, um.department_id
    from public.user_memberships um
    join public.roles r on r.id = um.role_id
    join public.profiles p on p.id = um.user_id
    join auth.users u on u.id = um.user_id
    where um.institution_id = target_institution_id
      and (target_department_id is null or um.department_id = target_department_id)
      and um.membership_status = 'active'
      and r.code in ('lecturer', 'course_coordinator')
      and p.account_status = 'active'
      and u.email_confirmed_at is not null
    order by p.full_name, p.email;
end;
$$;
revoke all on function public.list_assignable_lecturers(uuid, uuid) from public, anon;
grant execute on function public.list_assignable_lecturers(uuid, uuid) to authenticated;

-- Permit scoped administrators to remove obsolete student photos after a successful replacement.
grant delete on storage.objects to authenticated;
create policy student_photos_delete_scoped
on storage.objects for delete to authenticated
using (
  bucket_id = 'student-photos'
  and exists (
    select 1 from public.students s
    where s.id::text = (storage.foldername(name))[3]
      and s.institution_id::text = (storage.foldername(name))[1]
      and s.department_id::text = (storage.foldername(name))[2]
      and (
        (select private.has_permission('institution.students.manage', s.institution_id))
        or (select private.has_permission('department.students.manage', s.institution_id, s.department_id))
      )
  )
);

comment on function public.list_assignable_lecturers(uuid, uuid) is
  'Restricted RPC returning only verified active lecturer/coordinator identity fields within an explicitly authorised academic scope.';

commit;
