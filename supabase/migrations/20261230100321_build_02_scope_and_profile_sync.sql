-- Correct platform-scoped institution directory access and keep profile email synchronized.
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
      and (
        target_institution_id is null
        or um.institution_id = target_institution_id
        or (um.institution_id is null and r.code = 'platform_admin' and p.code = 'platform.institutions.read')
      )
      and (
        target_department_id is null
        or um.department_id = target_department_id
        or (um.department_id is null and r.code = 'institution_admin')
      )
  );
$$;

create or replace function public.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = coalesce(new.email, '')
  where id = new.id;
  return new;
end;
$$;

revoke all on function public.sync_auth_user_email() from public, anon, authenticated;

create trigger on_auth_user_email_updated
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function public.sync_auth_user_email();

comment on function private.has_permission(text, uuid, uuid) is
  'SECURITY DEFINER RLS helper; platform administrator scope is limited to the explicit institution directory read permission. Keep private schema non-exposed.';
