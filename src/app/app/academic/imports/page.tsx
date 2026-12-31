import Link from "next/link";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";
import { uploadAcademicImport } from "@/lib/imports/actions";

export default async function ImportsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string; status?: string; import_type?: string; department_id?: string; page?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [departmentResult, institutionResult, sessionResult, semesterResult] = await Promise.all([
    supabase.from("departments").select("id,institution_id,name").order("name").limit(300),
    supabase.from("institutions").select("id,name").order("name").limit(100),
    supabase.from("academic_sessions").select("id,institution_id,name").order("start_date", { ascending: false }).limit(200),
    supabase.from("semesters").select("id,institution_id,academic_session_id,name").order("semester_number").limit(300),
  ]);
  const departments = departmentResult.data ?? [];
  const institutions = institutionResult.data ?? [];
  const sessions = sessionResult.data ?? [];
  const semesters = semesterResult.data ?? [];

  const studentDepartments = departments.filter((d) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionStudentImportManage, { institutionId: d.institution_id }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentStudentImportManage, { institutionId: d.institution_id, departmentId: d.id })
  );
  const registrationDepartments = departments.filter((d) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionRegistrationImportManage, { institutionId: d.institution_id }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentRegistrationImportManage, { institutionId: d.institution_id, departmentId: d.id })
  );
  const manageableDepartments = departments.filter((d) => studentDepartments.some((x) => x.id === d.id) || registrationDepartments.some((x) => x.id === d.id));
  const manageableInstitutions = institutions.filter((i) => manageableDepartments.some((d) => d.institution_id === i.id));
  const canImportStudents = studentDepartments.length > 0;
  const canImportRegistrations = registrationDepartments.length > 0;
  const canUpload = canImportStudents || canImportRegistrations;
  const historyStatuses = ["uploaded", "validating", "awaiting_approval", "approved", "processing", "completed", "completed_with_errors", "rejected", "failed"];
  const historyStatus = historyStatuses.includes(params.status ?? "") ? params.status! : null;
  const historyType = params.import_type === "students" || params.import_type === "course_registrations" ? params.import_type : null;
  const historyDepartment = departments.find((department) => department.id === params.department_id);
  const historyPage = Math.max(1, Math.min(1000, Number.parseInt(params.page ?? "1", 10) || 1));
  let batchQuery = supabase.from("import_batches")
    .select("id,institution_id,department_id,import_type,source_filename,status,total_rows,created_rows,created_at")
    .order("created_at", { ascending: false })
    .range((historyPage - 1) * 50, historyPage * 50 - 1);
  if (historyStatus) batchQuery = batchQuery.eq("status", historyStatus);
  if (historyType) batchQuery = batchQuery.eq("import_type", historyType);
  if (historyDepartment) batchQuery = batchQuery.eq("department_id", historyDepartment.id);
  const { data: batchData } = await batchQuery;
  const batches = batchData ?? [];

  const historyHref = (page: number) => {
    const query = new URLSearchParams({ page: String(page) });
    if (historyStatus) query.set("status", historyStatus);
    if (historyType) query.set("import_type", historyType);
    if (historyDepartment) query.set("department_id", historyDepartment.id);
    return "?" + query.toString();
  };

  return <>
    <AcademicHeading title="Academic imports" description="Upload student and course-registration CSV or Excel workbooks, map columns, validate every row, review the preview and approve before records are written." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {canUpload && <AcademicPanel title="Start an import" description="CSV and .xlsx only · maximum 10 MiB · UTF-8 CSV · files are stored privately. Imports are insert-only in this release; existing records are never silently overwritten.">
      <form action={uploadAcademicImport} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Import type">
          <AcademicSelect name="import_type" required defaultValue={canImportStudents ? "students" : "course_registrations"}>
            {canImportStudents && <option value="students">Student records</option>}
            {canImportRegistrations && <option value="course_registrations">Course registrations</option>}
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="Institution">
          <AcademicSelect name="institution_id" required defaultValue="">
            <option value="" disabled>Select institution</option>
            {manageableInstitutions.map((institution) => <option key={institution.id} value={institution.id}>{institution.name}</option>)}
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="Department">
          <AcademicSelect name="department_id" required defaultValue="">
            <option value="" disabled>Select department</option>
            {manageableDepartments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="Academic session (course registrations)">
          <AcademicSelect name="academic_session_id" defaultValue="">
            <option value="">Select session when importing registrations</option>
            {sessions.map((session) => <option key={session.id} value={session.id}>{session.name}</option>)}
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="Semester (course registrations)">
          <AcademicSelect name="semester_id" defaultValue="">
            <option value="">Select semester when importing registrations</option>
            {semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name}</option>)}
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="CSV or Excel workbook">
          <AcademicInput name="file" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required />
        </AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Upload and inspect columns</AcademicSubmit></div>
      </form>
      <p className="mt-3 text-xs leading-5 text-zinc-600">Registration imports require a session and a semester belonging to that session. Student and course records must already exist before course registrations can be imported.</p>
    </AcademicPanel>}
    <AcademicPanel title="Import history" description="Filter and page through batches visible within your institution or department permissions.">
      <form method="get" className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input type="hidden" name="page" value="1" />
        <AcademicField label="Import type">
          <AcademicSelect name="import_type" defaultValue={historyType ?? ""}>
            <option value="">All import types</option>
            <option value="students">Student imports</option>
            <option value="course_registrations">Course registrations</option>
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="Status">
          <AcademicSelect name="status" defaultValue={historyStatus ?? ""}>
            <option value="">All statuses</option>
            {historyStatuses.map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}
          </AcademicSelect>
        </AcademicField>
        <AcademicField label="Department">
          <AcademicSelect name="department_id" defaultValue={historyDepartment?.id ?? ""}>
            <option value="">All visible departments</option>
            {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </AcademicSelect>
        </AcademicField>
        <div className="self-end"><AcademicSubmit>Filter history</AcademicSubmit></div>
      </form>
      <AcademicRows rows={batches.map((batch) => ({
        id: batch.id,
        title: batch.import_type === "students" ? "Student import" : "Course registration import",
        subtitle: batch.source_filename,
        meta: new Date(batch.created_at).toLocaleString() + " · " + batch.total_rows + " rows · " + batch.created_rows + " created",
        status: batch.status,
        href: "/app/academic/imports/" + batch.id,
      }))} empty="No import batches match these filters." />
      {batches.length === 50 || historyPage > 1 ? <nav aria-label="Import history pages" className="mt-4 flex items-center justify-between">
        {historyPage > 1 ? <Link href={historyHref(historyPage - 1)} className="text-sm font-semibold text-orange-400 hover:text-orange-300">Previous page</Link> : <span />}
        <span className="text-xs text-zinc-500">Page {historyPage}</span>
        {historyPage < 1000 && batches.length === 50 ? <Link href={historyHref(historyPage + 1)} className="text-sm font-semibold text-orange-400 hover:text-orange-300">Next page</Link> : <span />}
      </nav> : null}
    </AcademicPanel>
    <p className="text-xs text-zinc-600"><Link href="/app/academic" className="text-orange-400 hover:text-orange-300">Return to academic management</Link></p>
  </>;
}
