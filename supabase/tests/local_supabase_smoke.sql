-- Read-only post-migration assertions against the disposable local Supabase stack.
-- This test deliberately does not seed production-like identities or weaken RLS.

do $$
declare
  required_table text;
begin
  foreach required_table in array array[
    'public.import_batches',
    'public.import_batch_rows',
    'public.import_approvals',
    'public.import_mapping_templates',
    'public.course_registrations'
  ] loop
    if to_regclass(required_table) is null then
      raise exception 'Required Build 04 table is missing: %', required_table;
    end if;
  end loop;

  if not (
    select c.relrowsecurity
    from pg_class c
    where c.oid = 'public.import_batches'::regclass
  ) then
    raise exception 'RLS is not enabled on public.import_batches';
  end if;

  if not (
    select c.relrowsecurity
    from pg_class c
    where c.oid = 'public.import_batch_rows'::regclass
  ) then
    raise exception 'RLS is not enabled on public.import_batch_rows';
  end if;

  if not (
    select c.relrowsecurity
    from pg_class c
    where c.oid = 'public.import_approvals'::regclass
  ) then
    raise exception 'RLS is not enabled on public.import_approvals';
  end if;

  if not (
    select c.relrowsecurity
    from pg_class c
    where c.oid = 'public.import_mapping_templates'::regclass
  ) then
    raise exception 'RLS is not enabled on public.import_mapping_templates';
  end if;

  if not (
    select c.relrowsecurity
    from pg_class c
    where c.oid = 'public.course_registrations'::regclass
  ) then
    raise exception 'RLS is not enabled on public.course_registrations';
  end if;

  if exists (
    select 1
    from storage.buckets
    where id = 'academic-imports' and public = true
  ) then
    raise exception 'The academic-imports storage bucket must remain private';
  end if;

  if to_regprocedure('public.commit_import_batch(uuid)') is null then
    raise exception 'The guarded Build 04 commit RPC is missing';
  end if;

  if to_regprocedure('public.get_import_audit_history(uuid,integer,integer)') is null then
    raise exception 'The scoped import audit RPC is missing';
  end if;
end;
$$;

select 'Local Supabase migration, Auth, Storage and RLS smoke checks passed.' as result;
