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

-- Build 03 synthetic academic fixtures; the enclosing transaction rolls all of these back.
insert into public.academic_sessions (id, institution_id, name, start_date, end_date, status, is_current) values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '2026/2027', '2026-09-01', '2027-07-31', 'active', true),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', '2026/2027', '2026-09-01', '2027-07-31', 'active', true);
insert into public.semesters (id, institution_id, academic_session_id, name, semester_number, start_date, end_date) values
  ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'First Semester', 1, '2026-09-01', '2027-01-31');
insert into public.courses (id, institution_id, department_id, course_code, course_title, credit_units, course_level) values
  ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'CSC101', 'Introduction to Computing', 3, '100'),
  ('60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'MTH101', 'Foundations of Mathematics', 3, '100'),
  ('60000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'BIO101', 'Biology Foundations', 3, '100');
insert into public.students (id, institution_id, department_id, matric_number, first_name, last_name, programme, current_level, admission_year) values
  ('70000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'SEAAS/26/001', 'Test', 'Student A1', 'Computer Science', '100', 2026),
  ('70000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'SEAAS/26/002', 'Test', 'Student A2', 'Mathematics', '100', 2026),
  ('70000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'SEAAS/26/003', 'Test', 'Student B1', 'Biology', '100', 2026);

-- Simulated Storage objects are inserted by the database owner for integrity/RLS tests only.
insert into storage.objects (bucket_id, name, metadata) values
  ('student-photos', '20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000001/avatar.webp', '{"mimetype":"image/webp","size":1024}'),
  ('student-photos', '20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000002/70000000-0000-4000-8000-000000000002/avatar.webp', '{"mimetype":"image/webp","size":1024}');
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
insert into public.lecturer_assignments (
  id, institution_id, department_id, lecturer_user_id, course_id,
  academic_session_id, semester_id, assigned_by
) values (
  '80000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000002',
  '60000000-0000-4000-8000-000000000001',
  '40000000-0000-4000-8000-000000000001',
  '50000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001'
);

do $$
begin
  begin
    insert into public.students (institution_id, department_id, matric_number, first_name, last_name, programme, current_level, admission_year)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'seaas/26/001', 'Duplicate', 'Matric', 'Computer Science', '100', 2026);
    raise exception 'Expected case-insensitive matriculation number duplicate to fail';
  exception when unique_violation then null;
  end;
  begin
    insert into public.courses (institution_id, department_id, course_code, course_title, credit_units, course_level)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'csc101', 'Duplicate Course', 3, '100');
    raise exception 'Expected case-insensitive course-code duplicate to fail';
  exception when unique_violation then null;
  end;
  begin
    insert into public.courses (institution_id, department_id, course_code, course_title, credit_units, course_level)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000003', 'PHY101', 'Invalid Cross Institution Course', 3, '100');
    raise exception 'Expected composite department/institution foreign key to fail';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.semesters (institution_id, academic_session_id, name, start_date, end_date)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Out of range', '2027-08-01', '2027-09-01');
    raise exception 'Expected semester outside parent session to fail';
  exception when check_violation then null;
  end;
  begin
    insert into public.lecturer_assignments (institution_id, department_id, lecturer_user_id, course_id, academic_session_id, assigned_by)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001');
    raise exception 'Expected lecturer from another department to be rejected';
  exception when check_violation then null;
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
          (cmd in ('INSERT', 'DELETE', 'ALL') and not (
            (table_name = 'institutions' and policyname = 'institutions_insert_platform')
            or (table_name = 'departments' and policyname = 'departments_insert_institution')
          ))
          or (cmd = 'UPDATE' and not (
            (table_name = 'profiles' and policyname = 'profiles_update_self')
            or (table_name = 'institutions' and policyname = 'institutions_update_scoped')
            or (table_name = 'departments' and policyname = 'departments_update_institution')
          ))
        )
    ) then
      raise exception 'Unexpected write policy exists on public.%', table_name;
    end if;
  end loop;
end;
$rls$;


-- Build 03: department administrator can manage only their own academic records.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
update public.students set photo_path = '20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000001/avatar.webp' where id = '70000000-0000-4000-8000-000000000001';
do $$
begin
  if (select count(*) from public.students) <> 1 then raise exception 'Department admin crossed student department boundary'; end if;
  if (select count(*) from public.courses) <> 1 then raise exception 'Department admin crossed course department boundary'; end if;
  if (select count(*) from public.academic_sessions) <> 1 then raise exception 'Department admin saw another institution academic session'; end if;
  if private.has_permission('department.academic_sessions.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then raise exception 'Department admin retained institution calendar write permission'; end if;
  begin
    insert into public.academic_sessions (institution_id, name, start_date, end_date)
    values ('20000000-0000-4000-8000-000000000001', '2028/2029 department-forbidden', '2028-09-01', '2029-06-30');
    raise exception 'Department admin unexpectedly created an institution academic session';
  exception when insufficient_privilege then
    null;
  end;
  begin
    insert into public.semesters (institution_id, academic_session_id, name, start_date, end_date)
    values ('20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Department-forbidden semester', '2026-09-01', '2027-01-31');
    raise exception 'Department admin unexpectedly created an institution semester';
  exception when insufficient_privilege then
    null;
  end;
  update public.academic_sessions set name = 'Department-forbidden edit' where id = '40000000-0000-4000-8000-000000000001';
  if found then raise exception 'Department admin unexpectedly modified an institution academic session'; end if;
  update public.semesters set name = 'Department-forbidden edit' where id = '50000000-0000-4000-8000-000000000001';
  if found then raise exception 'Department admin unexpectedly modified an institution semester'; end if;
  if not private.has_permission('department.students.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then raise exception 'Department student permission missing'; end if;
  if private.has_permission('department.students.manage', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002') then raise exception 'Department student permission escaped scope'; end if;
  if has_table_privilege(current_user, 'private.academic_audit_log', 'SELECT') then raise exception 'Audit log exposed to authenticated user'; end if;
  if has_table_privilege(current_user, 'public.students', 'DELETE') then raise exception 'Student delete grant unexpectedly exists'; end if;
end;
$$;
-- Student photo reads are scoped and direct authenticated Storage INSERT is disabled.
do $academic$
begin
  if (select count(*) from storage.objects where bucket_id = 'student-photos') <> 1 then
    raise exception 'Department administrator can enumerate another department photo';
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'student_photos_deny_direct_insert'
      and permissive = 'RESTRICTIVE' and cmd = 'INSERT'
  ) then
    raise exception 'Restrictive direct-upload denial policy is missing';
  end if;
  begin
    insert into storage.objects (bucket_id, name, metadata) values (
      'student-photos',
      '20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000001/direct.webp',
      '{"mimetype":"image/webp","size":1024}'
    );
    raise exception 'Authenticated client bypassed validated photo upload Edge Function';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.students
    set photo_path = '20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000002/70000000-0000-4000-8000-000000000002/avatar.webp'
    where id = '70000000-0000-4000-8000-000000000001';
    raise exception 'Student photo path was changed to another student object';
  exception when check_violation then null;
  end;
  begin
    update public.students
    set photo_path = '20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/70000000-0000-4000-8000-000000000001/missing.webp'
    where id = '70000000-0000-4000-8000-000000000001';
    raise exception 'Student photo path was changed to a nonexistent object';
  exception when check_violation then null;
  end;
end;
$academic$;
reset role;

-- Department administrator cannot modify a record in another department.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $academic$
declare affected integer;
begin
  update public.students set programme = 'Unauthorised programme'
  where id = '70000000-0000-4000-8000-000000000002';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Department administrator modified another department student'; end if;
end;
$academic$;
reset role;

-- Institution administrator can manage all academic records within their institution, not another institution.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.students) <> 2 then raise exception 'Institution admin cannot read all institution students'; end if;
  if (select count(*) from public.courses) <> 2 then raise exception 'Institution admin cannot read all institution courses'; end if;
  if (select count(*) from public.academic_sessions) <> 1 then raise exception 'Institution admin crossed institution session boundary'; end if;
  if private.has_permission('institution.students.manage', '20000000-0000-4000-8000-000000000002') then raise exception 'Institution admin received cross-institution permission'; end if;
  begin
    insert into public.students (institution_id, department_id, matric_number, first_name, last_name, programme, current_level, admission_year)
    values ('20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', 'CROSS/001', 'Cross', 'Tenant', 'Biology', '100', 2026);
    raise exception 'Institution administrator inserted a student into another institution';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- Lecturer sees only assigned course/session context and no student directory.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.courses) <> 1 then raise exception 'Lecturer cannot see exactly the assigned course'; end if;
  if (select count(*) from public.students) <> 0 then raise exception 'Lecturer can read student directory'; end if;
  if (select count(*) from public.lecturer_assignments) <> 1 then raise exception 'Lecturer cannot read own assignment'; end if;
  begin
    insert into public.students (institution_id, department_id, matric_number, first_name, last_name, programme, current_level, admission_year)
    values ('20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'LECTURER/001', 'Unauthorized', 'Student', 'Computer Science', '100', 2026);
    raise exception 'Lecturer inserted a student despite missing permission';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.academic_sessions (institution_id, name, start_date, end_date)
    values ('20000000-0000-4000-8000-000000000001', 'Unauthorized Session', '2028-09-01', '2029-07-31');
    raise exception 'Lecturer created an academic session despite missing permission';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- Platform administrator can manage institutions but receives no academic/student records.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000005', true);
set local role authenticated;
do $$
begin
  if (select count(*) from public.students) <> 0 or (select count(*) from public.courses) <> 0 then
    raise exception 'Platform administrator received implicit academic data access';
  end if;
  if (select count(*) from public.academic_sessions) <> 0 then raise exception 'Platform administrator read academic sessions'; end if;
end;
$$;
reset role;

-- Anonymous and missing-subject requests cannot read academic data or student photos.
set local role anon;
do $$
begin
  if has_table_privilege(current_user, 'public.students', 'SELECT') then raise exception 'anon has student table grant'; end if;
  if (select count(*) from storage.objects where bucket_id = 'student-photos') <> 0 then raise exception 'anon read student photo objects'; end if;
end;
$$;
reset role;

-- Check current-session uniqueness and current status invariants.
do $$
begin
  begin
    insert into public.academic_sessions (institution_id, name, start_date, end_date, status, is_current)
    values ('20000000-0000-4000-8000-000000000001', 'Duplicate current', '2027-08-01', '2028-07-31', 'active', true);
    raise exception 'Expected one-current-session constraint to reject duplicate';
  exception when unique_violation then null;
  end;
  begin
    insert into public.academic_sessions (institution_id, name, start_date, end_date, status, is_current)
    values ('20000000-0000-4000-8000-000000000001', 'Invalid current', '2027-08-01', '2028-07-31', 'planned', true);
    raise exception 'Expected current-session status constraint to reject planned session';
  exception when check_violation then null;
  end;
end;
$$;


-- Build 03 restricted lecturer directory RPC is permission- and scope-checked.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $academic$
begin
  if (select count(*) from public.list_assignable_lecturers(
    '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'
  )) <> 1 then
    raise exception 'Department administrator cannot list exactly its assignable lecturer';
  end if;
  begin
    perform * from public.list_assignable_lecturers(
      '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002'
    );
    raise exception 'Department administrator listed lecturers in another department';
  exception when insufficient_privilege then null;
  end;
end;
$academic$;
reset role;

-- Lecturer can read only the session and semester linked to their active course assignment.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
set local role authenticated;
do $academic$
begin
  if (select count(*) from public.academic_sessions) <> 1 then
    raise exception 'Lecturer cannot read the assigned academic session';
  end if;
  if (select count(*) from public.semesters) <> 1 then
    raise exception 'Lecturer cannot read the assigned semester';
  end if;
  begin
    perform * from public.list_assignable_lecturers(
      '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'
    );
    raise exception 'Lecturer can call administrator lecturer directory RPC';
  exception when insufficient_privilege then null;
  end;
end;
$academic$;
reset role;

-- A still-active assignment must not outlive a suspended lecturer membership for RLS reads.
update public.user_memberships
set membership_status = 'suspended'
where user_id = '10000000-0000-4000-8000-000000000002'
  and institution_id = '20000000-0000-4000-8000-000000000001'
  and department_id = '30000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
set local role authenticated;
do $academic$
begin
  if (select count(*) from public.courses) <> 0 then
    raise exception 'Suspended lecturer retained direct course access through a stale assignment';
  end if;
  if (select count(*) from public.academic_sessions) <> 0 then
    raise exception 'Suspended lecturer retained direct session access through a stale assignment';
  end if;
  if (select count(*) from public.semesters) <> 0 then
    raise exception 'Suspended lecturer retained direct semester access through a stale assignment';
  end if;
  if (select count(*) from public.lecturer_assignments) <> 0 then
    raise exception 'Suspended lecturer retained direct assignment visibility';
  end if;
end;
$academic$;
reset role;
update public.user_memberships
set membership_status = 'active'
where user_id = '10000000-0000-4000-8000-000000000002'
  and institution_id = '20000000-0000-4000-8000-000000000001'
  and department_id = '30000000-0000-4000-8000-000000000001';

-- Institution administrator can list lecturers within its institution only.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
set local role authenticated;
do $academic$
begin
  if (select count(*) from public.list_assignable_lecturers(
    '20000000-0000-4000-8000-000000000001', null
  )) <> 1 then
    raise exception 'Institution administrator lecturer directory is not institution-scoped';
  end if;
  begin
    perform * from public.list_assignable_lecturers(
      '20000000-0000-4000-8000-000000000002', null
    );
    raise exception 'Institution administrator listed another institution lecturers';
  exception when insufficient_privilege then null;
  end;
end;
$academic$;
reset role;

-- Storage deletion is mediated by the Storage API; verify the explicit scoped DELETE policy exists.
do $academic$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'student_photos_delete_scoped' and cmd = 'DELETE'
  ) then
    raise exception 'Scoped student photo delete policy is missing';
  end if;
end;
$academic$;

-- Audit log captures actor and field names without storing student PII values.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
update public.students set programme = 'Updated Test Programme'
where id = '70000000-0000-4000-8000-000000000001';
reset role;
do $academic$
begin
  if not exists (
    select 1 from private.academic_audit_log
    where actor_id = '10000000-0000-4000-8000-000000000001'
      and entity = 'students'
      and record_id = '70000000-0000-4000-8000-000000000001'
      and 'programme' = any(changed_fields)
  ) then
    raise exception 'Academic audit log did not record actor and changed field';
  end if;
  if not exists (
    select 1 from private.academic_audit_log
    where actor_id = '10000000-0000-4000-8000-000000000001'
      and entity = 'students'
      and record_id = '70000000-0000-4000-8000-000000000001'
      and 'photo_path' = any(changed_fields)
      and status_change is null
  ) then
    raise exception 'Photo path change was not audited as field metadata only';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'private.academic_audit_log'::regclass) then
    raise exception 'Academic audit log RLS is not enabled';
  end if;
end;
$academic$;


-- A different authorised administrator can revoke an assignment; revoked history cannot be reactivated.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000004', true);
set local role authenticated;
update public.lecturer_assignments
set assignment_status = 'revoked'
where id = '80000000-0000-4000-8000-000000000001';
do $academic$
begin
  if (select assignment_status from public.lecturer_assignments where id = '80000000-0000-4000-8000-000000000001') <> 'revoked' then
    raise exception 'Institution administrator could not revoke assignment';
  end if;
  begin
    update public.lecturer_assignments set assignment_status = 'active'
    where id = '80000000-0000-4000-8000-000000000001';
    raise exception 'Revoked assignment was reactivated';
  exception when check_violation then null;
  end;
  begin
    update public.lecturer_assignments
    set id = '80000000-0000-4000-8000-000000000099'
    where id = '80000000-0000-4000-8000-000000000001';
    raise exception 'Assignment record ID was modified';
  exception when check_violation then null;
  end;
  begin
    update public.lecturer_assignments
    set created_at = now() - interval '1 year'
    where id = '80000000-0000-4000-8000-000000000001';
    raise exception 'Assignment creation timestamp was modified';
  exception when check_violation then null;
  end;
end;
$academic$;
reset role;


-- Lecturer and coordinator roles receive no administrative permission from Build 03.
do $academic$
begin
  if exists (
    select 1 from public.role_permissions rp
    join public.roles r on r.id = rp.role_id
    join public.permissions p on p.id = rp.permission_id
    where r.code in ('lecturer', 'course_coordinator')
      and p.code in (
        'institution.students.manage', 'institution.courses.manage',
        'institution.academic_sessions.manage', 'institution.lecturers.assign',
        'department.students.manage', 'department.courses.manage',
        'department.academic_sessions.manage', 'department.lecturers.assign'
      )
  ) then
    raise exception 'Lecturer/coordinator received an academic administration permission';
  end if;
end;
$academic$;

-- Search RPCs are SECURITY INVOKER, parameterised and still constrained by row-level security.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
do $academic$
begin
  if (select count(*) from public.search_students(null, 'matric', '30000000-0000-4000-8000-000000000001', null, null, 1, 25)) <> 1 then
    raise exception 'Student search did not respect the caller department scope';
  end if;
  if (select count(*) from public.search_students(null, 'matric', '30000000-0000-4000-8000-000000000002', null, null, 1, 25)) <> 0 then
    raise exception 'Student search escaped department RLS';
  end if;
  if (select count(*) from public.search_students('%', 'matric', null, null, null, 1, 25)) <> 0 then
    raise exception 'Student search treated wildcard input as an unrestricted match';
  end if;
  if (select count(*) from public.search_courses(null, 'code', '30000000-0000-4000-8000-000000000001', 1, 25)) <> 1 then
    raise exception 'Course search did not respect department RLS';
  end if;
end;
$academic$;
reset role;

-- Every new academic table must have RLS enabled and explicit scoped policies.
do $academic$
declare table_name text;
begin
  foreach table_name in array array['academic_sessions', 'semesters', 'courses', 'students', 'lecturer_assignments'] loop
    if not exists (
      select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = table_name and c.relrowsecurity
    ) then
      raise exception 'RLS is not enabled on public.%', table_name;
    end if;
    if (select count(*) from pg_policies where schemaname = 'public' and tablename = table_name) < 3 then
      raise exception 'Expected explicit select/insert/update policies on public.%', table_name;
    end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = table_name and cmd = 'DELETE') then
      raise exception 'Unexpected academic delete policy on public.%', table_name;
    end if;
  end loop;
  if not exists (
    select 1 from storage.buckets
    where id = 'student-photos' and public = false
      and file_size_limit = 5242880
      and allowed_mime_types @> array['image/jpeg','image/png','image/webp']
  ) then
    raise exception 'Student photo bucket is not private or has unsafe upload limits';
  end if;
end;
$academic$;


-- Build 04: scoped import lifecycle, server-side validation, atomic commit and registration integrity.
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;

do $build04$
begin
  if not private.has_permission('department.student_import.manage',
    '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001') then
    raise exception 'Department student import permission was not seeded';
  end if;
  if private.has_permission('department.student_import.manage',
    '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002') then
    raise exception 'Department student import permission escaped scope';
  end if;
  if has_table_privilege(current_user, 'private.import_audit_log', 'SELECT') then
    raise exception 'Build 04 import audit log is exposed to authenticated users';
  end if;
  if has_table_privilege(current_user, 'public.import_batches', 'UPDATE') then
    raise exception 'Import batch lifecycle can be changed outside the guarded RPC';
  end if;
end;
$build04$;

insert into public.import_batches (
  id, institution_id, department_id, import_type, source_filename, source_sha256, uploaded_by, import_options
) values (
  '90000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  'students', 'students.csv', repeat('a', 64), '10000000-0000-4000-8000-000000000001',
  '{"expected_rows":1}'::jsonb
);
select public.transition_import_batch(
  '90000000-0000-4000-8000-000000000001', 'validating'
);

select public.stage_import_batch_rows(
  '90000000-0000-4000-8000-000000000001',
  '[{"row_number":1,"raw_data":{"Matric No":"SEAAS/27/004","First Name":"Import","Last Name":"Student"}}]'::jsonb
);
select public.validate_import_batch_rows(
  '90000000-0000-4000-8000-000000000001',
  (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'row_id', id,
    'mapped_data', '{"matric_number":"SEAAS/27/004","first_name":"Import","last_name":"Student","programme":"Computer Science","current_level":"100","admission_year":"2027","student_status":"active"}'::jsonb
  )) from public.import_batch_rows where batch_id = '90000000-0000-4000-8000-000000000001')
);
select public.transition_import_batch(
  '90000000-0000-4000-8000-000000000001', 'awaiting_approval', 1, 1, 0, 0
);
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $build04$
begin
  begin
    perform public.decide_import_batch('90000000-0000-4000-8000-000000000001', 'approved', 'Cross-department approval attempt');
    raise exception 'A user outside the batch scope approved the import';
  exception when insufficient_privilege then
    null;
  end;
end;
$build04$;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
select public.decide_import_batch('90000000-0000-4000-8000-000000000001', 'approved', 'Validated test batch');
select public.commit_import_batch('90000000-0000-4000-8000-000000000001');
do $build04$
begin
  if (select pg_catalog.count(*) from public.get_import_audit_history(
    '90000000-0000-4000-8000-000000000001', 50, 0
  )) < 3 then
    raise exception 'Import audit history did not retain the expected batch and approval events';
  end if;
end;
$build04$;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000003', true);
do $build04$
begin
  begin
    perform * from public.get_import_audit_history('90000000-0000-4000-8000-000000000001', 50, 0);
    raise exception 'A user outside the batch department read import audit history';
  exception when insufficient_privilege then
    null;
  end;
end;
$build04$;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);

do $build04$
begin
  if not exists (select 1 from public.students where institution_id = '20000000-0000-4000-8000-000000000001'
    and department_id = '30000000-0000-4000-8000-000000000001' and matric_number = 'SEAAS/27/004') then
    raise exception 'Approved student import did not create the expected scoped student';
  end if;
  if not exists (select 1 from public.import_batches where id = '90000000-0000-4000-8000-000000000001'
    and status = 'completed' and created_rows = 1) then
    raise exception 'Student import batch did not complete with the expected counts';
  end if;
end;
$build04$;

insert into public.import_batches (
  id, institution_id, department_id, import_type, source_filename, source_sha256, uploaded_by, import_options
) values (
  '90000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  'course_registrations', 'registrations.csv', repeat('b', 64),
  '10000000-0000-4000-8000-000000000001',
  '{"expected_rows":1,"academic_session_id":"40000000-0000-4000-8000-000000000001","semester_id":"50000000-0000-4000-8000-000000000001"}'::jsonb
);
select public.transition_import_batch('90000000-0000-4000-8000-000000000002', 'validating');
select public.stage_import_batch_rows(
  '90000000-0000-4000-8000-000000000002',
  '[{"row_number":1,"raw_data":{"Matric No":"SEAAS/26/001","Course Code":"CSC101"}}]'::jsonb
);
select public.validate_import_batch_rows(
  '90000000-0000-4000-8000-000000000002',
  (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'row_id', id,
    'mapped_data', '{"matric_number":"SEAAS/26/001","course_code":"CSC101","status":"registered"}'::jsonb
  )) from public.import_batch_rows where batch_id = '90000000-0000-4000-8000-000000000002')
);
select public.transition_import_batch('90000000-0000-4000-8000-000000000002', 'awaiting_approval', 1, 1, 0, 0);
select public.decide_import_batch('90000000-0000-4000-8000-000000000002', 'approved', 'Validated registration batch');
select public.commit_import_batch('90000000-0000-4000-8000-000000000002');

do $build04$
begin
  if not exists (
    select 1 from public.course_registrations
    where student_id = '70000000-0000-4000-8000-000000000001'
      and course_id = '60000000-0000-4000-8000-000000000001'
      and academic_session_id = '40000000-0000-4000-8000-000000000001'
      and semester_id = '50000000-0000-4000-8000-000000000001'
      and status = 'registered'
  ) then
    raise exception 'Approved course registration import did not create the expected registration';
  end if;
  if not exists (select 1 from public.import_batches where id = '90000000-0000-4000-8000-000000000002'
    and status = 'completed' and created_rows = 1) then
    raise exception 'Registration import batch did not complete with the expected counts';
  end if;
end;
$build04$;


-- Registration search is parameterized and terminal states cannot be forged through the generic transition RPC.
do $build04$
begin
  if (select pg_catalog.count(*) from public.search_course_registrations(
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    'SEAAS/26/001', null, null, null, 50, 0
  )) <> 1 then
    raise exception 'Scoped registration search did not return the expected registration';
  end if;
  if (select pg_catalog.count(*) from public.search_course_registrations(
    '20000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    ''' OR 1=1--', null, null, null, 50, 0
  )) <> 0 then
    raise exception 'Registration search treated user input as SQL';
  end if;
  begin
    perform public.transition_import_batch('90000000-0000-4000-8000-000000000002', 'processing');
    raise exception 'A client forged the processing state';
  exception when check_violation then
    null;
  end;
  if has_table_privilege(current_user, 'public.import_batch_rows', 'UPDATE')
    or has_table_privilege(current_user, 'public.import_batch_rows', 'INSERT') then
    raise exception 'Authenticated users can directly modify or stage import rows outside guarded RPCs';
  end if;
end;
$build04$;

-- A repeated registration tuple is rejected by the database unique constraint.
do $build04$
begin
  begin
    insert into public.course_registrations (
      institution_id, department_id, student_id, course_id, academic_session_id, semester_id,
      status, status_reason, created_by, updated_by
    ) values (
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      '70000000-0000-4000-8000-000000000001',
      '60000000-0000-4000-8000-000000000001',
      '40000000-0000-4000-8000-000000000001',
      '50000000-0000-4000-8000-000000000001',
      'registered', 'duplicate test', '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001'
    );
    raise exception 'Duplicate course registration tuple was accepted';
  exception when unique_violation then null;
  end;
end;
$build04$;

-- Department administrators cannot create batches or registrations in another department.
do $build04$
begin
  begin
    insert into public.import_batches (
      institution_id, department_id, import_type, source_filename, source_sha256, uploaded_by
    ) values (
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000002',
      'students', 'cross-department.csv', repeat('c', 64),
      '10000000-0000-4000-8000-000000000001'
    );
    raise exception 'Cross-department import batch was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$build04$;


-- Duplicate source checksum is rejected within the same institution, department and import type.
do $build04$
begin
  begin
    insert into public.import_batches (
      institution_id, department_id, import_type, source_filename, source_sha256, uploaded_by
    ) values (
      '20000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      'students', 'duplicate-students.csv', repeat('a', 64),
      '10000000-0000-4000-8000-000000000001'
    );
    raise exception 'A duplicate import checksum was accepted';
  exception when unique_violation then
    null;
  end;
end;
$build04$;

-- Force the second student insert to fail. The first insert and the batch's
-- processing transition must roll back together; the approved batch is retryable.
insert into public.import_batches (
  id, institution_id, department_id, import_type, source_filename, source_sha256, uploaded_by, import_options
) values (
  '90000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  'students', 'rollback-students.csv', repeat('d', 64),
  '10000000-0000-4000-8000-000000000001',
  '{"expected_rows":2}'::jsonb
);
select public.transition_import_batch('90000000-0000-4000-8000-000000000003', 'validating');
select public.stage_import_batch_rows(
  '90000000-0000-4000-8000-000000000003',
  '[
    {"row_number":1,"raw_data":{"Matric No":"SEAAS/27/005"}},
    {"row_number":2,"raw_data":{"Matric No":"SEAAS/27/006"}}
  ]'::jsonb
);
select public.validate_import_batch_rows(
  '90000000-0000-4000-8000-000000000003',
  (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'row_id', id,
    'mapped_data', pg_catalog.jsonb_build_object(
      'matric_number', raw_data->>'Matric No',
      'first_name', 'Rollback',
      'last_name', 'Test',
      'programme', 'Computer Science',
      'current_level', '100',
      'admission_year', '2027',
      'student_status', 'active'
    )
  ) order by row_number)
  from public.import_batch_rows where batch_id = '90000000-0000-4000-8000-000000000003')
);
select public.transition_import_batch(
  '90000000-0000-4000-8000-000000000003', 'awaiting_approval', 2, 2, 0, 0
);
select public.decide_import_batch(
  '90000000-0000-4000-8000-000000000003', 'approved', 'Atomic rollback regression test'
);

reset role;
create function pg_temp.force_build04_student_insert_failure()
returns trigger
language plpgsql
as $force$
begin
  if new.matric_number = 'SEAAS/27/006' then
    raise exception 'intentional Build 04 rollback test failure';
  end if;
  return new;
end;
$force$;
create trigger build04_force_student_insert_failure
before insert on public.students
for each row execute function pg_temp.force_build04_student_insert_failure();

set local role authenticated;
do $build04$
declare
  failed boolean := false;
begin
  begin
    perform public.commit_import_batch('90000000-0000-4000-8000-000000000003');
  exception when others then
    failed := true;
  end;
  if not failed then
    raise exception 'The forced commit failure did not occur';
  end if;
  if exists (
    select 1 from public.students
    where institution_id = '20000000-0000-4000-8000-000000000001'
      and matric_number in ('SEAAS/27/005', 'SEAAS/27/006')
  ) then
    raise exception 'A partial student import survived the forced commit failure';
  end if;
  if not exists (
    select 1 from public.import_batches
    where id = '90000000-0000-4000-8000-000000000003' and status = 'approved'
  ) then
    raise exception 'Failed atomic commit did not leave the batch approved for retry';
  end if;
end;
$build04$;
reset role;
drop trigger build04_force_student_insert_failure on public.students;

set local role authenticated;

reset role;

rollback;
