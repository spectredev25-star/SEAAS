import Link from "next/link";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit } from "@/components/academic/academic-ui";
import { changeCourseRegistrationStatus, createManualCourseRegistration } from "@/lib/registrations/actions";

const STATUS_OPTIONS = ["registered", "dropped", "withdrawn", "cancelled"];

export default async function RegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; department_id?: string; session_id?: string; semester_id?: string; status?: string; page?: string; error?: string; saved?: string }>;
}) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [departmentResult, institutionResult] = await Promise.all([
    supabase.from("departments").select("id,institution_id,name").order("name").limit(300),
    supabase.from("institutions").select("id,name").order("name").limit(100),
  ]);
  const departments = departmentResult.data ?? [];
  const institutions = institutionResult.data ?? [];
  const readableDepartments = departments.filter((department) =>
    canAccessPermission(identity.memberships, PERMISSIONS.departmentCourseRegistrationsRead, {
      institutionId: department.institution_id, departmentId: department.id,
    }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentCourseRegistrationsManage, {
      institutionId: department.institution_id, departmentId: department.id,
    }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.institutionRegistrationImportManage, {
      institutionId: department.institution_id,
    })
  );
  const selectedDepartment = readableDepartments.find((department) => department.id === params.department_id) ?? readableDepartments[0];
  const selectedInstitution = selectedDepartment
    ? institutions.find((institution) => institution.id === selectedDepartment.institution_id) : undefined;
  const canManage = selectedDepartment ? (
    canAccessPermission(identity.memberships, PERMISSIONS.departmentCourseRegistrationsManage, {
      institutionId: selectedDepartment.institution_id, departmentId: selectedDepartment.id,
    }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.institutionRegistrationImportManage, {
      institutionId: selectedDepartment.institution_id,
    })
  ) : false;

  const [sessionResult, semesterResult, studentResult, courseResult] = selectedDepartment ? await Promise.all([
    supabase.from("academic_sessions").select("id,name,institution_id").eq("institution_id", selectedDepartment.institution_id).order("start_date", { ascending: false }).limit(100),
    supabase.from("semesters").select("id,name,institution_id,academic_session_id,semester_number").eq("institution_id", selectedDepartment.institution_id).order("semester_number").limit(100),
    canManage ? supabase.from("students").select("id,matric_number,first_name,middle_name,last_name,student_status")
      .eq("institution_id", selectedDepartment.institution_id).eq("department_id", selectedDepartment.id)
      .eq("student_status", "active").order("matric_number").limit(500) : Promise.resolve({ data: [] }),
    canManage ? supabase.from("courses").select("id,course_code,course_title,status")
      .eq("institution_id", selectedDepartment.institution_id).eq("department_id", selectedDepartment.id)
      .eq("status", "active").order("course_code").limit(500) : Promise.resolve({ data: [] }),
  ]) : [null, null, null, null];

  const sessions = sessionResult?.data ?? [];
  const semesters = semesterResult?.data ?? [];
  const students = studentResult?.data ?? [];
  const courses = courseResult?.data ?? [];
  const search = (params.q ?? "").trim().slice(0, 100);
  const pageNumber = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? "1", 10) || 1));
  const status = STATUS_OPTIONS.includes(params.status as (typeof STATUS_OPTIONS)[number]) ? params.status as (typeof STATUS_OPTIONS)[number] : null;
  const sessionId = sessions.some((session) => session.id === params.session_id) ? params.session_id! : null;
  const semesterId = semesters.some((semester) => semester.id === params.semester_id) ? params.semester_id! : null;

  const { data: registrations, error: searchError } = selectedDepartment ? await supabase.rpc("search_course_registrations", {
    target_institution_id: selectedDepartment.institution_id,
    target_department_id: selectedDepartment.id,
    target_search: search || null,
    target_session_id: sessionId,
    target_semester_id: semesterId,
    target_status: status,
    target_limit: 100,
    target_offset: (pageNumber - 1) * 100,
  }) : { data: [], error: null };

  return <>
    <AcademicHeading title="Course registrations" description="Search student and course registration history, apply session and semester filters, and manage authorized manual registrations and status changes." action={<Link href="/app/academic/imports" className="text-sm font-semibold text-orange-400 hover:text-orange-300">Open imports</Link>} />
    <AcademicNotice saved={params.saved} error={params.error} />
    {!readableDepartments.length ? <AcademicPanel title="No registration access"><p className="text-sm text-zinc-400">Your account does not have course-registration read or management permission in an academic department.</p></AcademicPanel> : <>
      <AcademicPanel title="Search registration history" description="Search by matriculation number, student name, course code or course title.">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input type="hidden" name="page" value="1" />
          <AcademicField label="Department">
            <AcademicSelect name="department_id" defaultValue={selectedDepartment?.id}>
              {readableDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Search">
            <AcademicInput name="q" defaultValue={search} placeholder="Matric no, name or course" maxLength={100} />
          </AcademicField>
          <AcademicField label="Academic session">
            <AcademicSelect name="session_id" defaultValue={sessionId ?? ""}>
              <option value="">All sessions</option>
              {sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Semester">
            <AcademicSelect name="semester_id" defaultValue={semesterId ?? ""}>
              <option value="">All semesters</option>
              {semesters.filter((semester) => !sessionId || semester.academic_session_id === sessionId).map((semester) => <option key={semester.id} value={semester.id}>{semester.name}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Status">
            <AcademicSelect name="status" defaultValue={status ?? ""}>
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </AcademicSelect>
          </AcademicField>
          <div className="sm:col-span-2 lg:col-span-5"><AcademicSubmit>Search registrations</AcademicSubmit></div>
        </form>
      </AcademicPanel>

      <AcademicPanel title="Registration history" description={(registrations?.length ?? 0) + " results · displaying up to 100 records."}>
        {searchError ? <p className="text-sm text-red-300">Registration search could not be completed.</p> :
          !registrations?.length ? <p className="text-sm text-zinc-500">No matching registrations found.</p> :
          <div className="space-y-3">
            {registrations.map((registration) => <article key={registration.registration_id} className="rounded-lg border border-white/10 bg-zinc-950/60 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-semibold text-zinc-100">{registration.course_code} · {registration.course_title}</p>
                  <p className="mt-1 text-sm text-zinc-300">{registration.student_name} · {registration.matric_number}</p>
                  <p className="mt-1 text-xs text-zinc-500">{registration.academic_session_name} · {registration.semester_name} · Updated {new Date(registration.updated_at).toLocaleString()}</p>
                  {registration.status_reason ? <p className="mt-2 text-xs text-zinc-500">Reason: {registration.status_reason}</p> : null}
                </div>
                <span className="inline-flex w-fit rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs capitalize text-zinc-300">{registration.status}</span>
              </div>
              {canManage ? <form action={changeCourseRegistrationStatus} className="mt-4 grid gap-2 border-t border-white/10 pt-3 sm:grid-cols-[1fr_2fr_auto]">
                <input type="hidden" name="registration_id" value={registration.registration_id} />
                <AcademicField label="Change status">
                  <AcademicSelect name="status" defaultValue={registration.status}>
                    {STATUS_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
                  </AcademicSelect>
                </AcademicField>
                <AcademicField label="Reason (required)">
                  <AcademicInput name="reason" required minLength={3} maxLength={1000} placeholder="Explain the status change" />
                </AcademicField>
                <div className="self-end"><AcademicSubmit>Update status</AcademicSubmit></div>
              </form> : null}
            </article>)}
          </div>}
      </AcademicPanel>

      </AcademicPanel>

      {registrations && (pageNumber > 1 || registrations.length === 100) ? <nav aria-label="Registration history pages" className="flex items-center justify-between">
        {pageNumber > 1 ? <Link href={(() => {
          const query = new URLSearchParams({ department_id: selectedDepartment!.id, page: String(pageNumber - 1) });
          if (search) query.set("q", search);
          if (sessionId) query.set("session_id", sessionId);
          if (semesterId) query.set("semester_id", semesterId);
          if (status) query.set("status", status);
          return "?" + query.toString();
        })()} className="text-sm font-semibold text-orange-400 hover:text-orange-300">Previous page</Link> : <span />}
        <span className="text-xs text-zinc-500">Page {pageNumber}</span>
        {registrations.length === 100 ? <Link href={(() => {
          const query = new URLSearchParams({ department_id: selectedDepartment!.id, page: String(pageNumber + 1) });
          if (search) query.set("q", search);
          if (sessionId) query.set("session_id", sessionId);
          if (semesterId) query.set("semester_id", semesterId);
          if (status) query.set("status", status);
          return "?" + query.toString();
        })()} className="text-sm font-semibold text-orange-400 hover:text-orange-300">Next page</Link> : <span />}
      </nav> : null}

      {canManage && selectedDepartment && selectedInstitution ? <AcademicPanel title="Manual course registration" description="Manual registration is limited to active students and active courses in the selected department. A reason is mandatory and all changes are audited.">
        <form action={createManualCourseRegistration} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="institution_id" value={selectedInstitution.id} />
          <input type="hidden" name="department_id" value={selectedDepartment.id} />
          <AcademicField label="Student">
            <AcademicSelect name="student_id" required defaultValue="">
              <option value="" disabled>Select student</option>
              {students.map((student) => <option key={student.id} value={student.id}>{student.matric_number} · {student.first_name} {student.middle_name ?? ""} {student.last_name}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Course">
            <AcademicSelect name="course_id" required defaultValue="">
              <option value="" disabled>Select course</option>
              {courses.map((course) => <option key={course.id} value={course.id}>{course.course_code} · {course.course_title}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Academic session">
            <AcademicSelect name="academic_session_id" required defaultValue="">
              <option value="" disabled>Select session</option>
              {sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Semester">
            <AcademicSelect name="semester_id" required defaultValue="">
              <option value="" disabled>Select semester</option>
              {semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Registration status">
            <AcademicSelect name="status" defaultValue="registered">
              {STATUS_OPTIONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </AcademicSelect>
          </AcademicField>
          <AcademicField label="Reason (required)">
            <AcademicInput name="reason" required minLength={3} maxLength={1000} placeholder="Explain why this manual registration is needed" />
          </AcademicField>
          <div className="sm:col-span-2"><AcademicSubmit>Create manual registration</AcademicSubmit></div>
        </form>
      </AcademicPanel> : null}
    </>}
    <p className="text-xs text-zinc-600"><Link href="/app/academic" className="text-orange-400 hover:text-orange-300">Return to academic management</Link></p>
  </>;
}
