-- Shared academic calendars are institution-wide records. Department administrators may
-- read the calendar but must not create or modify sessions or semesters.
begin;

delete from public.role_permissions rp
using public.roles r, public.permissions p
where rp.role_id = r.id
  and rp.permission_id = p.id
  and r.code = 'department_admin'
  and p.code = 'department.academic_sessions.manage';

delete from public.permissions
where code = 'department.academic_sessions.manage';

drop policy academic_sessions_select_scoped on public.academic_sessions;
create policy academic_sessions_select_scoped
on public.academic_sessions for select to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_records.read', institution_id))
  or exists (
    select 1 from public.lecturer_assignments la
    where la.academic_session_id = academic_sessions.id
      and la.lecturer_user_id = (select auth.uid())
      and la.assignment_status = 'active'
  )
);

drop policy academic_sessions_insert_scoped on public.academic_sessions;
create policy academic_sessions_insert_scoped
on public.academic_sessions for insert to authenticated
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
);

drop policy academic_sessions_update_scoped on public.academic_sessions;
create policy academic_sessions_update_scoped
on public.academic_sessions for update to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
)
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
);

drop policy semesters_select_scoped on public.semesters;
create policy semesters_select_scoped
on public.semesters for select to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
  or (select private.has_permission('department.academic_records.read', institution_id))
  or exists (
    select 1 from public.lecturer_assignments la
    where la.academic_session_id = semesters.academic_session_id
      and la.semester_id = semesters.id
      and la.lecturer_user_id = (select auth.uid())
      and la.assignment_status = 'active'
  )
);

drop policy semesters_insert_scoped on public.semesters;
create policy semesters_insert_scoped
on public.semesters for insert to authenticated
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
);

drop policy semesters_update_scoped on public.semesters;
create policy semesters_update_scoped
on public.semesters for update to authenticated
using (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
)
with check (
  (select private.has_permission('institution.academic_sessions.manage', institution_id))
);

commit;
