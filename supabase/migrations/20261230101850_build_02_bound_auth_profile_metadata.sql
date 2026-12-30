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
      pg_catalog.left(
        nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
        160
      ),
      ''
    ),
    coalesce(new.email, '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
comment on function public.handle_new_auth_user() is
  'SECURITY DEFINER Auth trigger; copies only bounded display metadata and email into a pending profile. Never use user metadata for authorization.';
