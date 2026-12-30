-- Keep the exposed lecturer-directory RPC SECURITY INVOKER; isolate its narrowly scoped privileged lookup in private.
begin;

drop function public.list_assignable_lecturers(uuid, uuid);

create or replace function private.list_assignable_lecturers(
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
revoke all on function private.list_assignable_lecturers(uuid, uuid) from public, anon;
grant execute on function private.list_assignable_lecturers(uuid, uuid) to authenticated;

create or replace function public.list_assignable_lecturers(
  target_institution_id uuid,
  target_department_id uuid default null
)
returns table (user_id uuid, full_name text, email text, department_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.list_assignable_lecturers(target_institution_id, target_department_id);
$$;
revoke all on function public.list_assignable_lecturers(uuid, uuid) from public, anon;
grant execute on function public.list_assignable_lecturers(uuid, uuid) to authenticated;

create policy academic_audit_log_deny_client_access
on private.academic_audit_log for all to anon, authenticated
using (false) with check (false);

commit;
