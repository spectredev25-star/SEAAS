import { createAcademicSession, updateAcademicSession } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function SessionsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [sessionResult, institutionResult] = await Promise.all([
    supabase.from("academic_sessions").select("id,institution_id,name,start_date,end_date,status,is_current,created_at").order("start_date", { ascending: false }).limit(200),
    supabase.from("institutions").select("id,name").order("name").limit(100),
  ]);
  const sessions = sessionResult.data ?? [];
  const institutions = institutionResult.data ?? [];
  const manageable = institutions.filter((i) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionAcademicSessionsManage, { institutionId: i.id }) ||
    identity.memberships.some((m) => !!m.departmentId && m.institutionId === i.id && m.permissions.includes(PERMISSIONS.departmentAcademicSessionsManage))
  );
  return <>
    <AcademicHeading title="Academic sessions" description="Define institution-specific academic calendars. Only one session may be marked current per institution; calendar dates are not globally fixed." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {manageable.length > 0 && <AcademicPanel title="Create academic session">
      <form action={createAcademicSession} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Institution"><AcademicSelect name="institution_id" required defaultValue={manageable.length === 1 ? manageable[0].id : ""}><option value="" disabled>Select institution</option>{manageable.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Session name"><AcademicInput name="name" required maxLength={80} placeholder="2026/2027" /></AcademicField>
        <AcademicField label="Start date"><AcademicInput name="start_date" type="date" required /></AcademicField>
        <AcademicField label="End date"><AcademicInput name="end_date" type="date" required /></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Create session</AcademicSubmit></div>
      </form>
    </AcademicPanel>}
    <AcademicPanel title="Academic session directory">
      <AcademicRows rows={sessions.map((s) => ({ id: s.id, title: s.name, subtitle: institutions.find((i) => i.id === s.institution_id)?.name ?? "Institution", meta: s.start_date + " to " + s.end_date + (s.is_current ? " · Current session" : ""), status: s.status }))} empty="No academic sessions are available in your authorised scope." />
    </AcademicPanel>
    {sessions.filter((s) => manageable.some((i) => i.id === s.institution_id)).map((s) => <AcademicPanel key={s.id} title={"Edit " + s.name}>
      <form action={updateAcademicSession} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={s.id} />
        <AcademicField label="Session name"><AcademicInput name="name" defaultValue={s.name} required maxLength={80} /></AcademicField>
        <AcademicField label="Status"><AcademicSelect name="status" defaultValue={s.status}><option value="planned">Planned</option><option value="active">Active</option><option value="archived">Archived</option></AcademicSelect></AcademicField>
        <AcademicField label="Start date"><AcademicInput name="start_date" type="date" defaultValue={s.start_date} required /></AcademicField>
        <AcademicField label="End date"><AcademicInput name="end_date" type="date" defaultValue={s.end_date} required /></AcademicField>
        <label className="flex items-center gap-3 text-sm text-zinc-300"><input type="checkbox" name="is_current" defaultChecked={s.is_current} className="accent-orange-500" /> Mark as current session</label>
        <div className="sm:col-span-2"><AcademicSubmit>Save session</AcademicSubmit></div>
      </form>
    </AcademicPanel>)}
  </>;
}
