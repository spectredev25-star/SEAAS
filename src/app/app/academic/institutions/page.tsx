import { createInstitution, updateInstitution } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function InstitutionsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("institutions").select("id,name,slug,status,created_at").order("name").limit(100);
  const institutions = data ?? [];
  const canCreate = canAccessPermission(identity.memberships, PERMISSIONS.platformInstitutionManage);
  const rows = institutions.map((item) => ({ id: item.id, title: item.name, subtitle: item.slug, meta: "Created " + new Date(item.created_at).toLocaleDateString(), status: item.status }));
  return <>
    <AcademicHeading title="Institutions" description="Manage institution registrations and operational status. Platform administrators control institution activation and suspension." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {canCreate && <AcademicPanel title="Register institution" description="Creates an institution record only. Administrator provisioning remains a trusted operator workflow.">
      <form action={createInstitution} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Institution name"><AcademicInput name="name" required minLength={2} maxLength={180} placeholder="Institution name" /></AcademicField>
        <AcademicField label="URL slug"><AcademicInput name="slug" maxLength={80} placeholder="Generated from institution name if blank" /></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Create institution</AcademicSubmit></div>
      </form>
    </AcademicPanel>}
    <AcademicPanel title="Institution directory" description="Only institution records permitted by your active memberships are returned by PostgreSQL RLS.">
      <AcademicRows rows={rows} empty="No institutions are available in your authorised scope." />
    </AcademicPanel>
    {institutions.map((item) => {
      const isPlatform = canCreate;
      const canEdit = isPlatform || identity.memberships.some((m) => m.institutionId === item.id && m.permissions.includes(PERMISSIONS.institutionConfigurationManage));
      if (!canEdit) return null;
      return <AcademicPanel key={item.id} title={"Edit " + item.name}>
        <form action={updateInstitution} className="grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={item.id} />
          <AcademicField label="Institution name"><AcademicInput name="name" defaultValue={item.name} required maxLength={180} /></AcademicField>
          {isPlatform && <AcademicField label="Slug"><AcademicInput name="slug" defaultValue={item.slug} required maxLength={80} /></AcademicField>}
          {isPlatform && <AcademicField label="Status"><AcademicSelect name="status" defaultValue={item.status}><option value="pending">Pending</option><option value="active">Active</option><option value="suspended">Suspended</option><option value="archived">Archived</option></AcademicSelect></AcademicField>}
          <div className="sm:col-span-2"><AcademicSubmit>Save institution</AcademicSubmit></div>
        </form>
      </AcademicPanel>;
    })}
  </>;
}
