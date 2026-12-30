-- Parameterised, SECURITY INVOKER search endpoints. RLS remains the row-visibility boundary.
begin;

create or replace function public.search_courses(
  search_term text default null,
  search_field text default 'code',
  department_filter uuid default null,
  page_number integer default 1,
  page_size integer default 25
)
returns table (
  id uuid, institution_id uuid, department_id uuid, course_code text,
  course_title text, credit_units smallint, course_level text, status text,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select c.id, c.institution_id, c.department_id, c.course_code,
         c.course_title, c.credit_units, c.course_level, c.status,
         count(*) over() as total_count
  from public.courses c
  where (department_filter is null or c.department_id = department_filter)
    and (
      search_term is null or btrim(search_term) = ''
      or (
        search_field = 'code'
        and c.course_code ilike '%' || replace(replace(replace(search_term, '!', '!!'), '%', '!%'), '_', '!_') || '%' escape '!'
      )
      or (
        search_field = 'title'
        and c.course_title ilike '%' || replace(replace(replace(search_term, '!', '!!'), '%', '!%'), '_', '!_') || '%' escape '!'
      )
    )
  order by c.course_code, c.course_title
  limit least(greatest(coalesce(page_size, 25), 1), 100)
  offset (least(greatest(coalesce(page_number, 1), 1), 100000) - 1) * least(greatest(coalesce(page_size, 25), 1), 100);
$$;

create or replace function public.search_students(
  search_term text default null,
  search_field text default 'matric',
  department_filter uuid default null,
  level_filter text default null,
  status_filter text default null,
  page_number integer default 1,
  page_size integer default 25
)
returns table (
  id uuid, institution_id uuid, department_id uuid, matric_number text,
  first_name text, middle_name text, last_name text, programme text,
  current_level text, admission_year smallint, student_status text,
  total_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id, s.institution_id, s.department_id, s.matric_number,
         s.first_name, s.middle_name, s.last_name, s.programme,
         s.current_level, s.admission_year, s.student_status,
         count(*) over() as total_count
  from public.students s
  where (department_filter is null or s.department_id = department_filter)
    and (level_filter is null or btrim(level_filter) = '' or lower(s.current_level) = lower(btrim(level_filter)))
    and (status_filter is null or btrim(status_filter) = '' or s.student_status = status_filter)
    and (
      search_term is null or btrim(search_term) = ''
      or (
        search_field = 'matric'
        and s.matric_number ilike '%' || replace(replace(replace(search_term, '!', '!!'), '%', '!%'), '_', '!_') || '%' escape '!'
      )
      or (
        search_field = 'name'
        and concat_ws(' ', s.first_name, s.middle_name, s.last_name)
          ilike '%' || replace(replace(replace(search_term, '!', '!!'), '%', '!%'), '_', '!_') || '%' escape '!'
      )
    )
  order by s.last_name, s.first_name, s.matric_number
  limit least(greatest(coalesce(page_size, 25), 1), 100)
  offset (least(greatest(coalesce(page_number, 1), 1), 100000) - 1) * least(greatest(coalesce(page_size, 25), 1), 100);
$$;

revoke all on function public.search_courses(text, text, uuid, integer, integer) from public, anon;
revoke all on function public.search_students(text, text, uuid, text, text, integer, integer) from public, anon;
grant execute on function public.search_courses(text, text, uuid, integer, integer) to authenticated;
grant execute on function public.search_students(text, text, uuid, text, text, integer, integer) to authenticated;

comment on function public.search_courses(text, text, uuid, integer, integer) is
  'RLS-preserving, parameterised course search and pagination.';
comment on function public.search_students(text, text, uuid, text, text, integer, integer) is
  'RLS-preserving, parameterised student search and pagination.';

commit;
