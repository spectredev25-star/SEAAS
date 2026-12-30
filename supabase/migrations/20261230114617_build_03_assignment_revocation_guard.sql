-- Allow authorised administrators to revoke historical assignments without requiring the original assigner to act again.
begin;
create or replace function private.validate_lecturer_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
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
    if not exists (
      select 1 from public.courses c
      where c.id = new.course_id and c.institution_id = new.institution_id
        and c.department_id = new.department_id and c.status = 'active'
    ) then
      raise exception 'Assignments require an active course in the selected department' using errcode = '23514';
    end if;
    if not exists (
      select 1 from public.academic_sessions s
      where s.id = new.academic_session_id and s.institution_id = new.institution_id
        and s.status <> 'archived'
    ) then
      raise exception 'Assignments require a non-archived academic session' using errcode = '23514';
    end if;
    if new.semester_id is not null and not exists (
      select 1 from public.semesters sm
      where sm.id = new.semester_id and sm.academic_session_id = new.academic_session_id
        and sm.institution_id = new.institution_id and sm.status <> 'archived'
    ) then
      raise exception 'Assignments cannot target an archived or invalid semester' using errcode = '23514';
    end if;
  else
    if new.institution_id is distinct from old.institution_id
      or new.department_id is distinct from old.department_id
      or new.lecturer_user_id is distinct from old.lecturer_user_id
      or new.course_id is distinct from old.course_id
      or new.academic_session_id is distinct from old.academic_session_id
      or new.semester_id is distinct from old.semester_id
      or new.assigned_by is distinct from old.assigned_by then
      raise exception 'Assignment scope is immutable; revoke and create a new assignment' using errcode = '23514';
    end if;
    if old.assignment_status <> 'active' or new.assignment_status <> 'revoked' then
      raise exception 'Assignments may only transition from active to revoked' using errcode = '23514';
    end if;
    if not (
      (select private.has_permission('institution.lecturers.assign', new.institution_id))
      or (select private.has_permission('department.lecturers.assign', new.institution_id, new.department_id))
    ) then
      raise exception 'Not authorised to revoke lecturer assignments' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.validate_lecturer_assignment() from public, anon, authenticated;
commit;
