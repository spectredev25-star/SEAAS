import { createDepartment, updateDepartment } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function DepartmentsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [departmentResult, institutionResult] = await Promise.all([
    supabase.from("departments").select("id,institution_id,name,slug,status,created_at").order("name").limit(200),
    supabase.from("institutions").select("id,name").order("name").limit(100),
  ]);
  const departments = departmentResult.data ?? [];
  const institutions = institutionResult.data ?? [];
  const manageable = institutions.filter((item) => canAccessPermission(identity.memberships, PERMISSIONS.institutionDepartmentsManage, { institutionId: item.id }));
  return <>
    <AcademicHeading title="Departments" description="Create and maintain departments within their existing institution. Institutional ownership cannot be changed through ordinary edits." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {manageable.length > 0 && <AcademicPanel title="Create department">
      <form action={createDepartment} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Institution"><AcademicSelect name="institution_id" required defaultValue={manageable.length === 1 ? manageable[0].id : ""}><option value="" disabled>Select institution</option>{manageable.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Department name"><AcademicInput name="name" required minLength={2} maxLength={180} placeholder="Department name" /></AcademicField>
        <AcademicField label="URL slug"><AcademicInput name="slug" maxLength={80} placeholder="Generated if blank" /></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Create department</AcademicSubmit></div>
      </form>
    </AcademicPanel>}
    <AcademicPanel title="Department directory">
      <AcademicRows rows={departments.map((d) => ({ id: d.id, title: d.name, subtitle: institutions.find((i) => i.id === d.institution_id)?.name ?? "Institution", meta: d.slug, status: d.status }))} empty="No departments are available in your authorised scope." />
    </AcademicPanel>
    {departments.filter((d) => manageable.some((i) => i.id === d.institution_id)).map((d) => <AcademicPanel key={d.id} title={"Edit " + d.name}>
      <form action={updateDepartment} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={d.id} />
        <AcademicField label="Department name"><AcademicInput name="name" defaultValue={d.name} required maxLength={180} /></AcademicField>
        <AcademicField label="URL slug"><AcademicInput name="slug" defaultValue={d.slug} required maxLength={80} /></AcademicField>
        <AcademicField label="Status"><AcademicSelect name="status" defaultValue={d.status}><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="archived">Archived</option></AcademicSelect></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Save department</AcademicSubmit></div>
      </form>
    </AcademicPanel>)}
  </>;
}
