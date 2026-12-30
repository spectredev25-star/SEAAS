-- Semester validation locks the parent session. Run this trigger check with the
-- migration owner so read-only department administrators are not blocked by the
-- parent row's institution-admin-only UPDATE policy before the semester INSERT
-- reaches its own RLS WITH CHECK policy.
create or replace function private.validate_semester_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare session_start date; session_end date;
begin
  select s.start_date, s.end_date into session_start, session_end
  from public.academic_sessions s
  where s.id = new.academic_session_id
    and s.institution_id = new.institution_id
  for update;

  if session_start is null or new.start_date < session_start or new.end_date > session_end then
    raise exception 'Semester dates must fit within the academic session' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_semester_dates() from public, anon, authenticated;
