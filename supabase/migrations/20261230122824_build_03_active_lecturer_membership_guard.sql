-- Recheck lecturer membership on every RLS read and serialize semester validation with parent-session edits.
begin;

create or replace function private.has_active_lecturer_membership(
  target_institution_id uuid,
  target_department_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_active_app_user())
    and exists (
      select 1
      from public.user_memberships um
      join public.roles r on r.id = um.role_id
      where um.user_id = (select auth.uid())
        and um.institution_id = target_institution_id
        and um.department_id = target_department_id
        and um.membership_status = 'active'
        and r.code in ('lecturer', 'course_coordinator')
    );
$$;
revoke all on function private.has_active_lecturer_membership(uuid, uuid) from public, anon;
grant execute on function private.has_active_lecturer_membership(uuid, uuid) to authenticated;

create or replace function private.validate_semester_dates()
returns trigger
language plpgsql
set search_path = ''
as $$
declare session_start date; session_end date;
begin
  select s.start_date, s.end_date into session_start, session_end
  from public.academic_sessions s
  where s.id = new.academic_session_id
    and s.institution_id = new.institution_id
  for update;

  if session_start is null or new.start_date < session_start or new.end_date > session_end then
    raise exception 'Semester dates must fit within the academic session' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_semester_dates() from public, anon, authenticated;

drop policy academic_sessions_select_scoped on public.academic_sessions;
create policy academic_sessions_select_scoped
on public.academic_sessions for select to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
  or exists (
    select 1 from public.lecturer_assignments la
    where la.academic_session_id = academic_sessions.id
      and la.lecturer_user_id = (select auth.uid())
      and la.assignment_status = 'active'
      and (select private.has_active_lecturer_membership(la.institution_id, la.department_id))
  )
);

drop policy semesters_select_scoped on public.semesters;
create policy semesters_select_scoped
on public.semesters for select to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_sessions.manage', institution_id))
  or exists (
    select 1 from public.lecturer_assignments la
    where la.academic_session_id = semesters.academic_session_id
      and la.semester_id = semesters.id
      and la.lecturer_user_id = (select auth.uid())
      and la.assignment_status = 'active'
      and (select private.has_active_lecturer_membership(la.institution_id, la.department_id))
  )
);

drop policy courses_select_scoped on public.courses;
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
      and (select private.has_active_lecturer_membership(la.institution_id, la.department_id))
  )
);

drop policy lecturer_assignments_select_scoped on public.lecturer_assignments;
create policy lecturer_assignments_select_scoped
on public.lecturer_assignments for select to authenticated
using (
  (
    lecturer_user_id = (select auth.uid())
    and (select private.has_active_lecturer_membership(institution_id, department_id))
  )
  or (select private.has_permission('institution.lecturers.assign', institution_id))
  or (select private.has_permission('department.lecturers.assign', institution_id, department_id))
);

comment on function private.has_active_lecturer_membership(uuid, uuid) is
  'RLS helper: confirms active verified application identity and active lecturer/coordinator membership for the assignment department.';

commit;
