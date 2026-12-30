-- Supabase Storage grants are managed by supabase_storage_admin; a restrictive policy blocks direct client inserts.
begin;
create policy student_photos_deny_direct_insert
on storage.objects as restrictive
for insert to anon, authenticated
with check (false);
commit;
