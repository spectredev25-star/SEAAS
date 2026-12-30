-- Build 02 RLS integration test.
-- Run only against an isolated test database. All fixture users and institutions
-- are created inside this transaction and removed by the final ROLLBACK.

begin;

insert into public.institutions (id, name, slug, status) values
  ('20000000-0000-4000-8000-000000000001', 'RLS Test Institution A', 'rls-test-institution-a', 'active'),
  ('20000000-0000-4000-8000-000000000002', 'RLS Test Institution B', 'rls-test-institution-b', 'active');

insert into public.departments (id, institution_id, name, slug, status) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'RLS Test Department A1', 'rls-test-dept-a1', 'active'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'RLS Test Department A2', 'rls-test-dept-a2', 'active'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', 'RLS Test Department B1', 'rls-test-dept-b1', 'active');

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('10000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-dept-admin-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Test Department Admin A"}', now(), now()),
  ('10000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-lecturer-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Test Lecturer A"}', now(), now()),
  ('10000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-dept-admin-a2@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Test Department Admin A2"}', now(), now()),
  ('10000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'rls-institution-admin@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Test Institution Admin"}', now(), now()),
  ('10000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'rls-platform-admin@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{"full_name":"RLS Test Platform Admin"}', now(), now()),
  ('10000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'rls-long-name@example.test', '', null, '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', repeat('X', 200)), now(), now());

do $$
begin
  if (select char_length(full_name) from public.profiles where id = '10000000-0000-4000-8000-000000000006') <> 160 then
    raise exception 'Auth profile trigger did not bound untrusted display metadata';
  end if;
end;
$$;

update public.profiles set account_status = 'active'
where id in (
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004',
  '10000000-0000-4000-8000-000000000005',
  '10000000-0000-4000-8000-000000000006'
);

insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
select '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', id, 'active'
from public.roles where code = 'department_admin';
insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
select '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', id, 'active'
from public.roles where code = 'lecturer';
insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
select '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', id, 'active'
from public.roles where code = 'department_admin';
insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
select '10000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', null, id, 'active'
from public.roles where code = 'institution_admin';
insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
select '10000000-0000-4000-8000-000000000005', null, null, id, 'active'
from public.roles where code = 'platform_admin';
insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
select '10000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', id, 'active'
from public.roles where code = 'department_admin';

-- Simulate an overly broad role mapping and prove the scope helper still denies it.
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.code = 'institution_admin' and p.code = 'department.reports.read'
on conflict do nothing;

do $$
begin
  begin
    insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
    select '10000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001', null, id, 'active'
    from public.roles where code = 'platform_admin';
    raise exception 'Expected platform role scope constraint to reject institution scope';
  exception when check_violation then
    null;
  end;

  begin
    insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
    select '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', id, 'active'
    from public.roles where code = 'department_admin';
    raise exception 'Expected duplicate active membership to be rejected';
  exception when unique_violation then
    null;
  end;

  begin
    insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
    select '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', id, 'active'
    from public.roles where code = 'department_admin';
    raise exception 'Expected cross-institution department relationship to be rejected';
  exception when foreign_key_violation then
    null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;

do $$
begin
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'Department admin can see another profile';
  end if;
  if (select count(*) from public.user_memberships) <> 1 then
    raise exception 'Department admin can see another membership';
  end if;
  if (select count(*) from public.departments) <> 1 then
    raise exception 'Department admin can see another department';
  end if;
  if not private.has_permission('department.memberships.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Department admin lost its own department permission';
  end if;
  if private.has_permission('department.memberships.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002') then
    raise exception 'Department admin can access another department';
  end if;
  if private.has_permission('department.memberships.manage', null, '30000000-0000-4000-8000-000000000001') then
    raise exception 'Department permission check accepted a missing institution scope';
  end if;
  if has_table_privilege(current_user, 'public.user_memberships', 'INSERT')
     or has_table_privilege(current_user, 'public.user_memberships', 'UPDATE')
     or has_table_privilege(current_user, 'public.user_memberships', 'DELETE') then
    raise exception 'Authenticated users have membership write privileges';
  end if;
  if has_column_privilege(current_user, 'public.profiles', 'account_status', 'UPDATE') then
    raise exception 'Authenticated users can update their own account status';
  end if;
  if not has_column_privilege(current_user, 'public.profiles', 'full_name', 'UPDATE') then
    raise exception 'Profile display-name update grant is missing';
  end if;
  update public.profiles set full_name = 'RLS Test Name Update'
  where id = auth.uid();
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $$
begin
  if private.has_permission('department.memberships.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Lecturer received departmental administration';
  end if;
  if not private.has_permission('examination.identity.verify', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Lecturer lost assigned examination identity permission';
  end if;
  if (select count(*) from public.departments) <> 0 then
    raise exception 'Lecturer can read departmental configuration';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $$
begin
  if (select count(*) from public.departments) <> 1 then
    raise exception 'Second department admin has incorrect department visibility';
  end if;
  if private.has_permission('department.reports.read', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Second department admin can read the first department reports';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
do $$
begin
  if (select count(*) from public.departments) <> 2 then
    raise exception 'Institution admin cannot see all departments in its institution';
  end if;
  if private.has_permission('institution.departments.manage', '20000000-0000-4000-8000-000000000002') then
    raise exception 'Institution admin can manage another institution';
  end if;
  if private.has_permission('department.reports.read', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Institution admin inherited a department-only permission';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
do $$
begin
  if (select count(*) from public.institutions) <> 2 then
    raise exception 'Platform directory read permission is not working';
  end if;
  if private.has_permission('department.reports.read', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Platform administrator received implicit academic permissions';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000006', true);
do $$
begin
  if private.is_active_app_user() then
    raise exception 'Unverified user was treated as an active application user';
  end if;
  if private.has_permission('department.academic_configuration.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Unverified user received an active department permission';
  end if;
  if (select count(*) from public.roles) <> 0 then
    raise exception 'Unverified user can read the role catalogue';
  end if;
  if (select count(*) from public.departments) <> 0 then
    raise exception 'Unverified user can read departmental configuration';
  end if;
end;
$$;


-- Explicit privilege-escalation attempts: authenticated users cannot assign roles,
-- mutate memberships, or modify another user's profile.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $rls$
begin
  if has_table_privilege(current_user, 'public.user_memberships', 'INSERT')
     or has_table_privilege(current_user, 'public.user_memberships', 'UPDATE')
     or has_table_privilege(current_user, 'public.role_permissions', 'INSERT')
     or has_table_privilege(current_user, 'public.roles', 'INSERT') then
    raise exception 'Department administrator has role or membership write privileges';
  end if;
  begin
    insert into public.user_memberships (user_id, institution_id, department_id, role_id, membership_status)
    select '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', id, 'active'
    from public.roles where code = 'department_admin';
    raise exception 'Expected membership assignment to be denied';
  exception when insufficient_privilege then
    null;
  end;
  begin
    update public.user_memberships set membership_status = 'revoked'
    where user_id = auth.uid();
    raise exception 'Expected self-membership update to be denied';
  exception when insufficient_privilege then
    null;
  end;
  if (select count(*) from public.departments where id = '30000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'Department administrator read a different department';
  end if;
  if (select count(*) from public.profiles where id = '10000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'Department administrator read another profile';
  end if;
  update public.profiles set full_name = 'Cross-user write attempt'
  where id = '10000000-0000-4000-8000-000000000002';
  if (select full_name from public.profiles where id = '10000000-0000-4000-8000-000000000002') = 'Cross-user write attempt' then
    raise exception 'Profile RLS allowed cross-user modification';
  end if;
end;
$rls$;

-- Institution administrators must not cross the institution boundary.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
do $rls$
begin
  if (select count(*) from public.departments where institution_id = '20000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'Institution administrator read another institution departments';
  end if;
  if (select count(*) from public.institutions where id = '20000000-0000-4000-8000-000000000002') <> 0 then
    raise exception 'Institution administrator read another institution';
  end if;
  if has_table_privilege(current_user, 'public.user_memberships', 'INSERT')
     or has_table_privilege(current_user, 'public.user_memberships', 'UPDATE') then
    raise exception 'Institution administrator can directly mutate memberships';
  end if;
end;
$rls$;

-- Lecturer has no role-assignment capability and cannot read departmental admin data.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
do $rls$
begin
  if has_table_privilege(current_user, 'public.user_memberships', 'INSERT')
     or has_table_privilege(current_user, 'public.role_permissions', 'INSERT') then
    raise exception 'Lecturer can assign or alter roles';
  end if;
  if (select count(*) from public.departments) <> 0 then
    raise exception 'Lecturer can read department configuration';
  end if;
end;
$rls$;

-- Anonymous requests cannot read protected tables. Missing JWT claims also resolve
-- to no active identity and therefore no protected rows.
reset role;
set local role anon;
do $rls$
begin
  if has_table_privilege(current_user, 'public.profiles', 'SELECT')
     or has_table_privilege(current_user, 'public.user_memberships', 'SELECT') then
    raise exception 'Anonymous role has protected table read privileges';
  end if;
  begin
    perform 1 from public.profiles;
    raise exception 'Expected anonymous profile read to be denied';
  exception when insufficient_privilege then
    null;
  end;
end;
$rls$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
do $rls$
begin
  if (select count(*) from public.profiles) <> 0
     or (select count(*) from public.user_memberships) <> 0
     or (select count(*) from public.roles) <> 0 then
    raise exception 'Authenticated request without a subject accessed protected rows';
  end if;
end;
$rls$;
reset role;

-- All seven application tables must have RLS enabled and no write policies.
do $rls$
declare
  table_name text;
begin
  foreach table_name in array array[
    'profiles', 'institutions', 'departments', 'roles',
    'permissions', 'role_permissions', 'user_memberships'
  ] loop
    if not (select c.relrowsecurity from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname = table_name) then
      raise exception 'RLS is not enabled on public.%', table_name;
    end if;
    if exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = table_name
        and (
          cmd in ('INSERT', 'DELETE', 'ALL')
          or (cmd = 'UPDATE' and (
            table_name <> 'profiles' or policyname <> 'profiles_update_self'
          ))
        )
    ) then
      raise exception 'Unexpected write policy exists on public.%', table_name;
    end if;
  end loop;
end;
$rls$;

rollback;
