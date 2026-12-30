-- Photo uploads must pass through the authenticated Edge Function; client Storage INSERT is disabled.
begin;
drop policy if exists student_photos_insert_scoped on storage.objects;
revoke insert on storage.objects from public, anon, authenticated;

create or replace function private.validate_student_photo_path()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare expected_prefix text;
begin
  if new.photo_path is null then
    return new;
  end if;
  expected_prefix := new.institution_id::text || '/' || new.department_id::text || '/' || new.id::text || '/';
  if left(new.photo_path, char_length(expected_prefix)) <> expected_prefix
    or new.photo_path !~ '\.(jpg|png|webp)$'
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'student-photos'
        and o.name = new.photo_path
        and o.metadata ->> 'mimetype' in ('image/jpeg', 'image/png', 'image/webp')
        and coalesce(nullif(o.metadata ->> 'size', '')::bigint, 0) between 1 and 5242880
    ) then
    raise exception 'Student photo path must reference a validated private object for this student' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_student_photo_path() from public, anon, authenticated;
create trigger students_validate_photo_path
before insert or update of photo_path, institution_id, department_id, id
on public.students for each row execute function private.validate_student_photo_path();

comment on function private.validate_student_photo_path() is
  'Ensures a student photo path points to an existing size/type-limited object under that exact student folder.';

commit;
