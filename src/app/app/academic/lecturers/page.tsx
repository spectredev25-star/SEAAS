import { assignLecturer, revokeLecturerAssignment } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { ConfirmSubmit } from "@/components/academic/confirm-submit";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicSelect, AcademicInput, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function LecturerAssignmentsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [departmentResult, courseResult, sessionResult, semesterResult, assignmentResult] = await Promise.all([
    supabase.from("departments").select("id,institution_id,name").order("name").limit(200),
    supabase.from("courses").select("id,institution_id,department_id,course_code,course_title,status").eq("status", "active").order("course_code").limit(500),
    supabase.from("academic_sessions").select("id,institution_id,name,status").neq("status", "archived").order("name").limit(200),
    supabase.from("semesters").select("id,institution_id,academic_session_id,name,status").neq("status", "archived").order("name").limit(300),
    supabase.from("lecturer_assignments").select("id,institution_id,department_id,lecturer_user_id,course_id,academic_session_id,semester_id,assignment_status,created_at").order("created_at", { ascending: false }).limit(500),
  ]);
  const departments = departmentResult.data ?? [];
  const courses = courseResult.data ?? [];
  const sessions = sessionResult.data ?? [];
  const semesters = semesterResult.data ?? [];
  const assignments = assignmentResult.data ?? [];
  const manageableDepartments = departments.filter((d) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionLecturersAssign, { institutionId: d.institution_id }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentLecturersAssign, { institutionId: d.institution_id, departmentId: d.id })
  );
  const institutionIds = [...new Set(manageableDepartments.map((d) => d.institution_id))];
  const lecturerResults = await Promise.all(institutionIds.map(async (institutionId) => {
    const scopedDepartments = manageableDepartments.filter((d) => d.institution_id === institutionId);
    const isInstitutionAdmin = canAccessPermission(identity.memberships, PERMISSIONS.institutionLecturersAssign, { institutionId });
    if (isInstitutionAdmin) {
      const result = await supabase.rpc("list_assignable_lecturers", { target_institution_id: institutionId });
      return result.data ?? [];
    }
    const results = await Promise.all(scopedDepartments.map((d) =>
      supabase.rpc("list_assignable_lecturers", { target_institution_id: institutionId, target_department_id: d.id })
    ));
    return results.flatMap((r) => r.data ?? []);
  }));
  const lecturerDirectory = Array.from(new Map(lecturerResults.flat().map((l) => [l.user_id, l] as const)).values());
  const canAssign = manageableDepartments.length > 0;
  return <>
    <AcademicHeading title="Lecturer assignments" description="Assign verified lecturers or course coordinators to active courses and academic sessions. Assignments are scoped, auditable and revoked rather than deleted." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {canAssign && <AcademicPanel title="Assign lecturer" description="The database verifies the assignee's active department membership and course/session relationship.">
      <form action={assignLecturer} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Course"><AcademicSelect name="course_id" required defaultValue=""><option value="" disabled>Select course</option>{courses.filter((c) => manageableDepartments.some((d) => d.id === c.department_id)).map((c) => <option key={c.id} value={c.id}>{c.course_code + " · " + c.course_title}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Academic session"><AcademicSelect name="academic_session_id" required defaultValue=""><option value="" disabled>Select session</option>{sessions.filter((s) => manageableDepartments.some((d) => d.institution_id === s.institution_id)).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Lecturer / coordinator"><AcademicSelect name="lecturer_user_id" required defaultValue=""><option value="" disabled>Select assignee</option>{lecturerDirectory.map((l) => <option key={l.user_id} value={l.user_id}>{l.full_name || l.email} · {l.email}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Semester (optional)"><AcademicSelect name="semester_id" defaultValue=""><option value="">Whole academic session</option>{semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</AcademicSelect></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Assign lecturer</AcademicSubmit></div>
      </form>
      {lecturerDirectory.length === 0 && <p className="mt-3 text-xs text-zinc-500">No active, verified lecturer or coordinator memberships were found in your authorised department scope.</p>}
    </AcademicPanel>}
    <AcademicPanel title="Assignment history">
      <AcademicRows rows={assignments.map((a) => ({
        id: a.id,
        title: lecturerDirectory.find((l) => l.user_id === a.lecturer_user_id)?.full_name || "User " + a.lecturer_user_id.slice(0, 8),
        subtitle: courses.find((c) => c.id === a.course_id)?.course_code ?? "Course",
        meta: (sessions.find((s) => s.id === a.academic_session_id)?.name ?? "Session") + (a.semester_id ? " · " + (semesters.find((s) => s.id === a.semester_id)?.name ?? "Semester") : ""),
        status: a.assignment_status,
      }))} empty="No lecturer assignments are visible in your scope." />
    </AcademicPanel>
    {assignments.filter((a) => manageableDepartments.some((d) => d.id === a.department_id) && a.assignment_status === "active").map((a) => <AcademicPanel key={a.id} title={"Revoke " + (courses.find((c) => c.id === a.course_id)?.course_code ?? "course") + " assignment"}>
      <p className="mb-3 text-sm text-zinc-500">Assignee ID: {a.lecturer_user_id}</p>
      <form action={revokeLecturerAssignment}>
        <input type="hidden" name="id" value={a.id} />
        <ConfirmSubmit message="Revoke this lecturer assignment? The record will remain in assignment history.">Revoke assignment</ConfirmSubmit>
      </form>
    </AcademicPanel>)}
  </>;
}
