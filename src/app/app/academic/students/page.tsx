import Link from "next/link";
import { createStudent } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function StudentsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; q?: string; field?: string; department?: string; status?: string; level?: string; page?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [departmentResult, institutionResult] = await Promise.all([
    supabase.from("departments").select("id,institution_id,name").order("name").limit(200),
    supabase.from("institutions").select("id,name").order("name").limit(100),
  ]);
  const departments = departmentResult.data ?? [];
  const institutions = institutionResult.data ?? [];
  const q = (params.q ?? "").trim().slice(0, 80);
  const field = params.field === "name" ? "name" : "matric";
  const page = Math.max(1, Math.min(100000, Number(params.page) || 1));
  const pageSize = 25;
  const { data: pageRows } = await supabase.rpc("search_students", {
    search_term: q,
    search_field: field,
    ...(params.department ? { department_filter: params.department } : {}),
    ...(params.level ? { level_filter: params.level } : {}),
    ...(params.status ? { status_filter: params.status } : {}),
    page_number: page,
    page_size: pageSize,
  });
  const students = pageRows ?? [];
  const totalCount = students[0]?.total_count ?? 0;
  const manageable = departments.filter((d) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionStudentsManage, { institutionId: d.institution_id }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentStudentsManage, { institutionId: d.institution_id, departmentId: d.id })
  );
  const manageableInstitutions = institutions.filter((i) => manageable.some((d) => d.institution_id === i.id));
  return <>
    <AcademicHeading title="Student directory" description="Search and maintain institutional student records. Records are not Supabase Auth accounts and are visible only to authorised institution or department administrators." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {manageable.length > 0 && <AcademicPanel title="Register student">
      <form action={createStudent} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Department"><AcademicSelect name="department_id" required defaultValue=""><option value="" disabled>Select department</option>{manageable.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Institution"><AcademicSelect name="institution_id" required defaultValue=""><option value="" disabled>Select institution</option>{manageableInstitutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Matriculation number"><AcademicInput name="matric_number" required maxLength={40} /></AcademicField>
        <AcademicField label="Programme"><AcademicInput name="programme" required maxLength={160} /></AcademicField>
        <AcademicField label="First name"><AcademicInput name="first_name" required maxLength={100} /></AcademicField>
        <AcademicField label="Middle name (optional)"><AcademicInput name="middle_name" maxLength={100} /></AcademicField>
        <AcademicField label="Last name"><AcademicInput name="last_name" required maxLength={100} /></AcademicField>
        <AcademicField label="Gender (optional)"><AcademicInput name="gender" maxLength={40} /></AcademicField>
        <AcademicField label="Current level"><AcademicInput name="current_level" required maxLength={24} placeholder="100, 200, PGD, Masters" /></AcademicField>
        <AcademicField label="Admission year"><AcademicInput name="admission_year" type="number" min={1900} max={2200} required /></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Create student record</AcademicSubmit></div>
      </form>
    </AcademicPanel>}
    <AcademicPanel title="Search and filters">
      <form method="get" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <AcademicField label="Search"><AcademicInput name="q" defaultValue={params.q ?? ""} placeholder="Matric number or student name" /></AcademicField>
        <AcademicField label="Search field"><AcademicSelect name="field" defaultValue={field}><option value="matric">Matriculation number</option><option value="name">Student name</option></AcademicSelect></AcademicField>
        <AcademicField label="Department"><AcademicSelect name="department" defaultValue={params.department ?? ""}><option value="">All visible departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Level"><AcademicInput name="level" defaultValue={params.level ?? ""} placeholder="e.g. 300" maxLength={24} /></AcademicField>
        <AcademicField label="Status"><AcademicSelect name="status" defaultValue={params.status ?? ""}><option value="">All statuses</option><option value="active">Active</option><option value="graduated">Graduated</option><option value="withdrawn">Withdrawn</option><option value="suspended">Suspended</option><option value="deferred">Deferred</option></AcademicSelect></AcademicField>
        <div className="sm:col-span-2 xl:col-span-5"><AcademicSubmit>Apply filters</AcademicSubmit></div>
      </form>
    </AcademicPanel>
    <AcademicPanel title="Students" description={totalCount + " visible records · Page " + page}>
      <AcademicRows rows={students.map((s) => ({ id: s.id, title: s.matric_number + " · " + [s.first_name, s.middle_name, s.last_name].filter(Boolean).join(" "), subtitle: s.programme + " · " + s.current_level + " level", meta: departments.find((d) => d.id === s.department_id)?.name ?? "Department", status: s.student_status, href: "/app/academic/students/" + s.id }))} empty="No student records match the current filters." />
      <div className="mt-4 flex items-center justify-between text-sm">
        <Link className={page <= 1 ? "pointer-events-none text-zinc-700" : "text-orange-400"} href={"?q=" + encodeURIComponent(params.q ?? "") + "&field=" + field + "&department=" + (params.department ?? "") + "&status=" + (params.status ?? "") + "&level=" + (params.level ?? "") + "&page=" + Math.max(1, page - 1)}>Previous</Link>
        <span className="text-xs text-zinc-600">{page} / {Math.max(1, Math.ceil(totalCount / pageSize))}</span>
        <Link className={page >= Math.ceil(totalCount / pageSize) ? "pointer-events-none text-zinc-700" : "text-orange-400"} href={"?q=" + encodeURIComponent(params.q ?? "") + "&field=" + field + "&department=" + (params.department ?? "") + "&status=" + (params.status ?? "") + "&level=" + (params.level ?? "") + "&page=" + (page + 1)}>Next</Link>
      </div>
    </AcademicPanel>
  </>;
}
