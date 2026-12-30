-- Record status metadata only when the status actually changes.
begin;
create or replace function private.audit_academic_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  before_row jsonb;
  after_row jsonb;
  changed text[];
  record_uuid uuid;
  inst uuid;
  dept uuid;
  status_meta jsonb;
begin
  if tg_op = 'INSERT' then
    before_row := '{}'::jsonb;
    after_row := to_jsonb(new);
    record_uuid := (after_row ->> 'id')::uuid;
  elsif tg_op = 'DELETE' then
    before_row := to_jsonb(old);
    after_row := '{}'::jsonb;
    record_uuid := (before_row ->> 'id')::uuid;
  else
    before_row := to_jsonb(old);
    after_row := to_jsonb(new);
    record_uuid := (after_row ->> 'id')::uuid;
  end if;

  select coalesce(array_agg(k order by k), '{}'::text[]) into changed
  from (
    select key as k from jsonb_each(before_row)
    union
    select key as k from jsonb_each(after_row)
  ) keys
  where before_row -> k is distinct from after_row -> k
    and k not in ('created_at', 'updated_at');

  inst := nullif(coalesce(after_row ->> 'institution_id', before_row ->> 'institution_id'), '')::uuid;
  dept := nullif(coalesce(after_row ->> 'department_id', before_row ->> 'department_id'), '')::uuid;

  if before_row -> 'status' is distinct from after_row -> 'status' then
    status_meta := jsonb_build_object('before', before_row -> 'status', 'after', after_row -> 'status');
  elsif before_row -> 'student_status' is distinct from after_row -> 'student_status' then
    status_meta := jsonb_build_object('before', before_row -> 'student_status', 'after', after_row -> 'student_status');
  elsif before_row -> 'assignment_status' is distinct from after_row -> 'assignment_status' then
    status_meta := jsonb_build_object('before', before_row -> 'assignment_status', 'after', after_row -> 'assignment_status');
  end if;

  insert into private.academic_audit_log (
    actor_id, action, entity, record_id, institution_id, department_id, changed_fields, status_change
  ) values (
    (select auth.uid()), tg_op, tg_table_name, record_uuid, inst, dept, changed, status_meta
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.audit_academic_change() from public, anon, authenticated;
commit;
