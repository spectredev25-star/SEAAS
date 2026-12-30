-- Cover all Build 03 composite foreign keys to keep cascades and scoped joins efficient.
begin;
create index courses_department_institution_fk_idx on public.courses(department_id, institution_id);
create index students_department_institution_fk_idx on public.students(department_id, institution_id);
create index semesters_session_institution_fk_idx on public.semesters(academic_session_id, institution_id);
create index lecturer_assignments_assigned_by_fk_idx on public.lecturer_assignments(assigned_by);
create index lecturer_assignments_course_scope_fk_idx on public.lecturer_assignments(course_id, institution_id, department_id);
create index lecturer_assignments_department_institution_fk_idx on public.lecturer_assignments(department_id, institution_id);
create index lecturer_assignments_semester_scope_fk_idx on public.lecturer_assignments(semester_id, academic_session_id, institution_id);
create index lecturer_assignments_session_scope_fk_idx on public.lecturer_assignments(academic_session_id, institution_id);
commit;
