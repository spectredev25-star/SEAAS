import Link from "next/link";
import { createCourse, updateCourse } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function CoursesPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; q?: string; field?: string; department?: string; page?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [departmentResult, courseResult, institutionResult] = await Promise.all([
    supabase.from("departments").select("id,institution_id,name").order("name").limit(200),
    supabase.from("courses").select("id,institution_id,department_id,course_code,course_title,credit_units,course_level,status").order("course_code").limit(500),
    supabase.from("institutions").select("id,name").order("name").limit(100),
  ]);
  const departments = departmentResult.data ?? [];
  const institutions = institutionResult.data ?? [];
  const allCourses = courseResult.data ?? [];
  const q = (params.q ?? "").trim().slice(0, 80);
  const field = params.field === "title" ? "title" : "code";
  const filtered = allCourses.filter((c) =>
    (!params.department || c.department_id === params.department) &&
    (!q || (field === "code" ? c.course_code.toLowerCase().includes(q.toLowerCase()) : c.course_title.toLowerCase().includes(q.toLowerCase())))
  );
  const page = Math.max(1, Math.min(1000, Number(params.page) || 1));
  const pageSize = 25;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const manageable = departments.filter((d) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionCoursesManage, d.institution_id) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentCoursesManage, d.institution_id, d.id)
  );
  const manageableInstitutions = institutions.filter((i) => manageable.some((d) => d.institution_id === i.id));
  return <>
    <AcademicHeading title="Course catalogue" description="Manage courses by department. Course codes are unique within each department and institution; course level values remain institution-defined." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {manageable.length > 0 && <AcademicPanel title="Create course">
      <form action={createCourse} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Department"><AcademicSelect name="department_id" required defaultValue=""><option value="" disabled>Select department</option>{manageable.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Institution"><AcademicSelect name="institution_id" required defaultValue=""><option value="" disabled>Select institution</option>{manageableInstitutions.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Course code"><AcademicInput name="course_code" required maxLength={24} placeholder="CSC101" /></AcademicField>
        <AcademicField label="Course title"><AcademicInput name="course_title" required maxLength={180} /></AcademicField>
        <AcademicField label="Credit units"><AcademicInput name="credit_units" type="number" min={1} max={30} required /></AcademicField>
        <AcademicField label="Course level"><AcademicInput name="course_level" required maxLength={24} placeholder="100, 200, PGD, Masters" /></AcademicField>
        <AcademicField label="Description"><AcademicInput name="course_description" maxLength={4000} /></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Create course</AcademicSubmit></div>
      </form>
      <p className="mt-3 text-xs text-zinc-600">The institution and department relationship is revalidated by a composite database foreign key and RLS.</p>
    </AcademicPanel>}
    <AcademicPanel title="Search and filter">
      <form method="get" className="grid gap-3 sm:grid-cols-4">
        <AcademicField label="Search"><AcademicInput name="q" defaultValue={q} placeholder="Course code or title" /></AcademicField>
        <AcademicField label="Search field"><AcademicSelect name="field" defaultValue={field}><option value="code">Course code</option><option value="title">Course title</option></AcademicSelect></AcademicField>
        <AcademicField label="Department"><AcademicSelect name="department" defaultValue={params.department ?? ""}><option value="">All visible departments</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</AcademicSelect></AcademicField>
        <div className="flex items-end"><AcademicSubmit>Apply filters</AcademicSubmit></div>
      </form>
    </AcademicPanel>
    <AcademicPanel title="Courses" description={filtered.length + " visible records · Page " + page}>
      <AcademicRows rows={pageRows.map((c) => ({ id: c.id, title: c.course_code + " · " + c.course_title, subtitle: departments.find((d) => d.id === c.department_id)?.name ?? "Department", meta: c.credit_units + " credit units · Level " + c.course_level, status: c.status }))} empty="No courses match the current filters." />
      <div className="mt-4 flex items-center justify-between text-sm">
        <Link aria-disabled={page <= 1} className={page <= 1 ? "pointer-events-none text-zinc-700" : "text-orange-400"} href={"?q=" + encodeURIComponent(q) + "&field=" + field + "&department=" + (params.department ?? "") + "&page=" + Math.max(1, page - 1)}>Previous</Link>
        <span className="text-xs text-zinc-600">{page} / {Math.max(1, Math.ceil(filtered.length / pageSize))}</span>
        <Link aria-disabled={page >= Math.ceil(filtered.length / pageSize)} className={page >= Math.ceil(filtered.length / pageSize) ? "pointer-events-none text-zinc-700" : "text-orange-400"} href={"?q=" + encodeURIComponent(q) + "&field=" + field + "&department=" + (params.department ?? "") + "&page=" + (page + 1)}>Next</Link>
      </div>
    </AcademicPanel>
    {pageRows.filter((c) => manageable.some((d) => d.id === c.department_id)).map((c) => <AcademicPanel key={c.id} title={"Edit " + c.course_code}>
      <form action={updateCourse} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={c.id} />
        <AcademicField label="Course code"><AcademicInput name="course_code" defaultValue={c.course_code} required maxLength={24} /></AcademicField>
        <AcademicField label="Course title"><AcademicInput name="course_title" defaultValue={c.course_title} required maxLength={180} /></AcademicField>
        <AcademicField label="Credit units"><AcademicInput name="credit_units" type="number" min={1} max={30} defaultValue={c.credit_units} required /></AcademicField>
        <AcademicField label="Course level"><AcademicInput name="course_level" defaultValue={c.course_level} required maxLength={24} /></AcademicField>
        <AcademicField label="Status"><AcademicSelect name="status" defaultValue={c.status}><option value="active">Active</option><option value="archived">Archived</option></AcademicSelect></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Save course</AcademicSubmit></div>
      </form>
    </AcademicPanel>)}
  </>;
}
