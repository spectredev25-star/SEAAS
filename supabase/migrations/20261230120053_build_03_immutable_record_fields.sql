-- IDs and creation timestamps are immutable across academic and reused organisational records.
begin;
create or replace function private.prevent_immutable_record_fields()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if to_jsonb(new) ->> 'id' is distinct from to_jsonb(old) ->> 'id'
    or to_jsonb(new) ->> 'created_at' is distinct from to_jsonb(old) ->> 'created_at' then
    raise exception 'Record ID and creation timestamp are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_immutable_record_fields() from public, anon, authenticated;

create trigger institutions_immutable_fields before update on public.institutions
for each row execute function private.prevent_immutable_record_fields();
create trigger departments_immutable_fields before update on public.departments
for each row execute function private.prevent_immutable_record_fields();
create trigger academic_sessions_immutable_fields before update on public.academic_sessions
for each row execute function private.prevent_immutable_record_fields();
create trigger semesters_immutable_fields before update on public.semesters
for each row execute function private.prevent_immutable_record_fields();
create trigger courses_immutable_fields before update on public.courses
for each row execute function private.prevent_immutable_record_fields();
create trigger students_immutable_fields before update on public.students
for each row execute function private.prevent_immutable_record_fields();
create trigger lecturer_assignments_immutable_fields before update on public.lecturer_assignments
for each row execute function private.prevent_immutable_record_fields();
commit;
