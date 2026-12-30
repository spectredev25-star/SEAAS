import { createSemester, updateSemester } from "@/lib/academic/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit, AcademicRows } from "@/components/academic/academic-ui";

export default async function SemestersPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const identity = await requireAppIdentity();
  const params = await searchParams;
  const supabase = await createClient();
  const [semesterResult, sessionResult] = await Promise.all([
    supabase.from("semesters").select("id,institution_id,academic_session_id,name,semester_number,start_date,end_date,status").order("start_date").limit(300),
    supabase.from("academic_sessions").select("id,institution_id,name,start_date,end_date,status").order("start_date", { ascending: false }).limit(200),
  ]);
  const semesters = semesterResult.data ?? [];
  const sessions = sessionResult.data ?? [];
  const manageableSessions = sessions.filter((s) =>
    canAccessPermission(identity.memberships, PERMISSIONS.institutionAcademicSessionsManage, { institutionId: s.institution_id }) ||
    identity.memberships.some((m) => !!m.departmentId && m.institutionId === s.institution_id && m.permissions.includes(PERMISSIONS.departmentAcademicSessionsManage))
  );
  return <>
    <AcademicHeading title="Semesters" description="Configure semester naming and date ranges within each academic session. Semester numbers are optional to support different institutional calendars." />
    <AcademicNotice saved={params.saved} error={params.error} />
    {manageableSessions.length > 0 && <AcademicPanel title="Create semester">
      <form action={createSemester} className="grid gap-4 sm:grid-cols-2">
        <AcademicField label="Academic session"><AcademicSelect name="academic_session_id" required defaultValue=""><option value="" disabled>Select session</option>{manageableSessions.map((s) => <option key={s.id} value={s.id}>{s.name + " · " + s.start_date}</option>)}</AcademicSelect></AcademicField>
        <AcademicField label="Semester name"><AcademicInput name="name" required maxLength={80} placeholder="First Semester / Harmattan Semester" /></AcademicField>
        <AcademicField label="Semester number (optional)"><AcademicInput name="semester_number" type="number" min={1} max={99} /></AcademicField>
        <AcademicField label="Status"><AcademicSelect name="status" defaultValue="planned" disabled><option value="planned">Planned</option></AcademicSelect></AcademicField>
        <AcademicField label="Start date"><AcademicInput name="start_date" type="date" required /></AcademicField>
        <AcademicField label="End date"><AcademicInput name="end_date" type="date" required /></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Create semester</AcademicSubmit></div>
      </form>
    </AcademicPanel>}
    <AcademicPanel title="Semester directory">
      <AcademicRows rows={semesters.map((s) => ({ id: s.id, title: s.name, subtitle: sessions.find((x) => x.id === s.academic_session_id)?.name ?? "Academic session", meta: s.semester_number ? "Semester " + s.semester_number + " · " + s.start_date + " to " + s.end_date : s.start_date + " to " + s.end_date, status: s.status }))} empty="No semesters are available in your authorised scope." />
    </AcademicPanel>
    {semesters.filter((s) => manageableSessions.some((x) => x.id === s.academic_session_id)).map((s) => <AcademicPanel key={s.id} title={"Edit " + s.name}>
      <form action={updateSemester} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={s.id} />
        <AcademicField label="Semester name"><AcademicInput name="name" defaultValue={s.name} required maxLength={80} /></AcademicField>
        <AcademicField label="Semester number (optional)"><AcademicInput name="semester_number" type="number" min={1} max={99} defaultValue={s.semester_number ?? ""} /></AcademicField>
        <AcademicField label="Start date"><AcademicInput name="start_date" type="date" defaultValue={s.start_date} required /></AcademicField>
        <AcademicField label="End date"><AcademicInput name="end_date" type="date" defaultValue={s.end_date} required /></AcademicField>
        <AcademicField label="Status"><AcademicSelect name="status" defaultValue={s.status}><option value="planned">Planned</option><option value="active">Active</option><option value="archived">Archived</option></AcademicSelect></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Save semester</AcademicSubmit></div>
      </form>
    </AcademicPanel>)}
  </>;
}
