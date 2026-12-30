import { notFound } from "next/navigation";
import { updateStudent, uploadStudentPhoto } from "@/lib/academic/actions";
import { getStudentPhotoUrl } from "@/lib/academic/queries";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit } from "@/components/academic/academic-ui";

export default async function StudentProfilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  const identity = await requireAppIdentity();
  const { id } = await params;
  const query = await searchParams;
  const supabase = await createClient();
  const { data: student, error } = await supabase.from("students")
    .select("id,institution_id,department_id,matric_number,first_name,middle_name,last_name,gender,programme,current_level,admission_year,student_status,photo_path,created_at,updated_at")
    .eq("id", id).maybeSingle();
  if (error || !student) notFound();
  const canEdit = canAccessPermission(identity.memberships, PERMISSIONS.institutionStudentsManage, student.institution_id) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentStudentsManage, student.institution_id, student.department_id);
  const photoUrl = await getStudentPhotoUrl(student.id);
  return <>
    <AcademicHeading title="Student profile" description="Institutional student record. This profile is not an authentication account or student portal." />
    <AcademicNotice saved={query.saved} error={query.error} />
    <AcademicPanel title={student.matric_number} description={student.programme + " · " + student.current_level + " level"}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="grid h-32 w-32 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-zinc-950">
          {/* Signed URL is short-lived and restricted by the private Storage object policy. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photoUrl ? <img src={photoUrl} alt="Student portrait" className="h-full w-full object-cover" /> : <span className="text-xs text-zinc-600">No photograph</span>}
        </div>
        {canEdit && <form action={uploadStudentPhoto} className="grid max-w-lg flex-1 gap-3">
          <input type="hidden" name="student_id" value={student.id} />
          <AcademicField label="Student photograph (JPEG, PNG or WebP · maximum 5 MB)">
            <AcademicInput name="photo" type="file" accept="image/jpeg,image/png,image/webp" required className="py-2 file:mr-3 file:rounded-md file:border-0 file:bg-orange-500 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-zinc-950" />
          </AcademicField>
          <p className="text-xs text-zinc-600">Image signatures and size are checked on the server. Files remain in a private bucket.</p>
          <AcademicSubmit>Upload photograph</AcademicSubmit>
        </form>}
      </div>
      <dl className="mt-6 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2 lg:grid-cols-3">
        <div><dt className="text-xs text-zinc-500">Full name</dt><dd className="mt-1 text-sm text-zinc-200">{[student.first_name, student.middle_name, student.last_name].filter(Boolean).join(" ")}</dd></div>
        <div><dt className="text-xs text-zinc-500">Gender</dt><dd className="mt-1 text-sm text-zinc-200">{student.gender ?? "Not recorded"}</dd></div>
        <div><dt className="text-xs text-zinc-500">Admission year</dt><dd className="mt-1 text-sm text-zinc-200">{student.admission_year}</dd></div>
        <div><dt className="text-xs text-zinc-500">Current level</dt><dd className="mt-1 text-sm text-zinc-200">{student.current_level}</dd></div>
        <div><dt className="text-xs text-zinc-500">Status</dt><dd className="mt-1 text-sm capitalize text-zinc-200">{student.student_status}</dd></div>
        <div><dt className="text-xs text-zinc-500">Record created</dt><dd className="mt-1 text-sm text-zinc-200">{new Date(student.created_at).toLocaleDateString()}</dd></div>
      </dl>
    </AcademicPanel>
    {canEdit && <AcademicPanel title="Edit student record" description="Institution and department ownership are immutable in this form. Use a separately authorised transfer workflow if restructuring is required later.">
      <form action={updateStudent} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={student.id} />
        <AcademicField label="Matriculation number"><AcademicInput name="matric_number" defaultValue={student.matric_number} required maxLength={40} /></AcademicField>
        <AcademicField label="Programme"><AcademicInput name="programme" defaultValue={student.programme} required maxLength={160} /></AcademicField>
        <AcademicField label="First name"><AcademicInput name="first_name" defaultValue={student.first_name} required maxLength={100} /></AcademicField>
        <AcademicField label="Middle name"><AcademicInput name="middle_name" defaultValue={student.middle_name ?? ""} maxLength={100} /></AcademicField>
        <AcademicField label="Last name"><AcademicInput name="last_name" defaultValue={student.last_name} required maxLength={100} /></AcademicField>
        <AcademicField label="Gender"><AcademicInput name="gender" defaultValue={student.gender ?? ""} maxLength={40} /></AcademicField>
        <AcademicField label="Current level"><AcademicInput name="current_level" defaultValue={student.current_level} required maxLength={24} /></AcademicField>
        <AcademicField label="Admission year"><AcademicInput name="admission_year" type="number" defaultValue={student.admission_year} required min={1900} max={2200} /></AcademicField>
        <AcademicField label="Student status"><AcademicSelect name="student_status" defaultValue={student.student_status}><option value="active">Active</option><option value="graduated">Graduated</option><option value="withdrawn">Withdrawn</option><option value="suspended">Suspended</option><option value="deferred">Deferred</option></AcademicSelect></AcademicField>
        <div className="sm:col-span-2"><AcademicSubmit>Save student record</AcademicSubmit></div>
      </form>
    </AcademicPanel>}
  </>;
}
