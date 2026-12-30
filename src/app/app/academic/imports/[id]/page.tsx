import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAppIdentity } from "@/lib/auth/server";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { AcademicHeading, AcademicNotice, AcademicPanel, AcademicField, AcademicInput, AcademicSelect, AcademicSubmit } from "@/components/academic/academic-ui";
import { suggestColumnMapping, type ImportType } from "@/lib/imports/csv";
import { commitAcademicImport, decideAcademicImport, failAcademicImport, mapAndValidateImport, saveImportMappingTemplate } from "@/lib/imports/actions";

function headersFrom(options: Json): string[] {
  if (!options || typeof options !== "object" || Array.isArray(options)) return [];
  return Array.isArray(options.headers) && options.headers.every((value) => typeof value === "string") ? options.headers : [];
}

function canManage(identity: Awaited<ReturnType<typeof requireAppIdentity>>, type: ImportType, institutionId: string, departmentId: string): boolean {
  if (type === "students") {
    return canAccessPermission(identity.memberships, PERMISSIONS.institutionStudentImportManage, { institutionId }) ||
      canAccessPermission(identity.memberships, PERMISSIONS.departmentStudentImportManage, { institutionId, departmentId });
  }
  return canAccessPermission(identity.memberships, PERMISSIONS.institutionRegistrationImportManage, { institutionId }) ||
    canAccessPermission(identity.memberships, PERMISSIONS.departmentRegistrationImportManage, { institutionId, departmentId });
}

function canReadHistory(identity: Awaited<ReturnType<typeof requireAppIdentity>>, institutionId: string, departmentId: string): boolean {
  return canAccessPermission(identity.memberships, PERMISSIONS.departmentImportHistoryRead, { institutionId, departmentId });
}

const FIELD_LABELS: Record<string, string> = {
  matric_number: "Matriculation number",
  first_name: "First name",
  middle_name: "Middle name",
  last_name: "Last name",
  student_name: "Full student name (split only when unambiguous)",
  department: "Department",
  programme: "Programme",
  current_level: "Current level",
  admission_year: "Admission year",
  student_status: "Student status",
  gender: "Gender",
  course_code: "Course code",
  status: "Registration status",
};

export default async function ImportBatchPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string; error?: string; template?: string; saved?: string }>;
}) {
  const identity = await requireAppIdentity();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: batch, error } = await supabase.from("import_batches")
    .select("id,institution_id,department_id,import_type,source_filename,status,uploaded_by,approved_by,approved_at,import_options,total_rows,valid_rows,invalid_rows,duplicate_rows,created_rows,updated_rows,skipped_rows,rejected_rows,created_at")
    .eq("id", id).maybeSingle();
  if (error || !batch) notFound();

  const type = batch.import_type as ImportType;
  const manageable = canManage(identity, type, batch.institution_id, batch.department_id);
  const historyReader = canReadHistory(identity, batch.institution_id, batch.department_id);
  if (!manageable && !historyReader) notFound();

  const step = query.step ?? (batch.status === "validating" ? "map" : "preview");
  const headers = headersFrom(batch.import_options);
  const { data: auditEvents } = await supabase.rpc("get_import_audit_history", {
    target_batch_id: batch.id,
    target_limit: 50,
    target_offset: 0,
  });
  const templateResult = manageable && batch.status === "validating"
    ? await supabase.from("import_mapping_templates").select("id,template_name,column_mapping")
        .eq("institution_id", batch.institution_id).eq("department_id", batch.department_id)
        .eq("import_type", type).order("template_name")
    : { data: [] };
  const templates = templateResult.data ?? [];
  const selectedTemplate = templates.find((template) => template.id === query.template);
  const savedMapping = selectedTemplate?.column_mapping && typeof selectedTemplate.column_mapping === "object" && !Array.isArray(selectedTemplate.column_mapping)
    ? selectedTemplate.column_mapping as Record<string, string> : {};
  const suggestions = { ...suggestColumnMapping(headers, type), ...savedMapping };
  
  const fields = type === "students"
    ? ["matric_number", "first_name", "middle_name", "last_name", "student_name", "department", "programme", "current_level", "admission_year", "student_status", "gender"]
    : ["matric_number", "course_code", "status"];

  let previewRows: Array<{ id: string; row_number: number; raw_data: Json; row_status: string; validation_errors: Json }> = [];
  let totalStaged = 0;
  if (manageable) {
    const [rowsResult, countResult] = await Promise.all([
      supabase.from("import_batch_rows").select("id,row_number,raw_data,row_status,validation_errors")
        .eq("batch_id", id).order("row_number").range(0, 99),
      supabase.from("import_batch_rows").select("id", { count: "exact", head: true }).eq("batch_id", id),
    ]);
    previewRows = rowsResult.data ?? [];
    totalStaged = countResult.count ?? 0;
  }

  const errorsFor = (value: Json): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  const rawSummary = (value: Json): string => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return "";
    return Object.entries(value).slice(0, 6).map(([key, item]) => key + ": " + String(item ?? "")).join(" · ");
  };

  return <>
    <AcademicHeading title={type === "students" ? "Student import batch" : "Course-registration import batch"} description={batch.source_filename + " · Created " + new Date(batch.created_at).toLocaleString()} action={<Link href="/app/academic/imports" className="text-sm font-semibold text-orange-400">Back to imports</Link>} />
    <AcademicNotice saved={query.saved} error={query.error} />
    <AcademicPanel title="Batch status" description={"Batch ID: " + batch.id}>
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Status", batch.status],
          ["Total rows", String(batch.total_rows || totalStaged)],
          ["Valid", String(batch.valid_rows)],
          ["Invalid / duplicate", String(batch.invalid_rows + batch.duplicate_rows)],
        ].map(([label, value]) => <div key={label} className="rounded-lg border border-white/10 bg-zinc-950/60 p-3"><p className="text-xs text-zinc-500">{label}</p><p className="mt-1 text-sm font-semibold capitalize text-zinc-100">{value}</p></div>)}
      </div>
      {batch.status === "completed" || batch.status === "completed_with_errors" ? <p className="mt-4 text-sm text-zinc-300">Created: {batch.created_rows} · Updated: {batch.updated_rows} · Skipped: {batch.skipped_rows} · Rejected: {batch.rejected_rows}</p> : null}
      {manageable && (batch.invalid_rows + batch.duplicate_rows > 0 || previewRows.some((row) => row.row_status === "invalid" || row.row_status === "duplicate")) ? <p className="mt-3 text-sm"><Link href={"/app/academic/imports/" + batch.id + "/errors"} className="font-semibold text-orange-400 hover:text-orange-300">Download row error report (CSV)</Link></p> : null}
      {batch.approved_by ? <p className="mt-2 text-xs text-zinc-500">Decision recorded {batch.approved_at ? new Date(batch.approved_at).toLocaleString() : ""}.</p> : null}
    </AcademicPanel>

    {!manageable ? <AcademicPanel title="Import history access"><p className="text-sm text-zinc-400">Your permission allows viewing batch metadata and audit events, but not the imported student data or source rows.</p></AcademicPanel> : null}

    <AcademicPanel title="Audit history" description="Recorded actions, actors and timestamps. Source-row values are intentionally excluded.">
      {auditEvents?.length ? <ol className="space-y-3">
        {auditEvents.map((event) => <li key={event.audit_id} className="flex flex-col gap-1 border-b border-white/5 pb-3 last:border-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-zinc-200">{event.action} · {event.entity.replaceAll("_", " ")}</p>
            <time className="text-xs text-zinc-500">{new Date(event.created_at).toLocaleString()}</time>
          </div>
          <p className="text-xs text-zinc-400">Actor: {event.actor_name} · Changed: {event.changed_fields.join(", ") || "record event"}</p>
          {event.status_change ? <p className="text-xs text-orange-300">{event.status_change}</p> : null}
        </li>)}
      </ol> : <p className="text-sm text-zinc-500">No audit events are available for this batch.</p>}
    </AcademicPanel>

    {manageable && batch.status === "validating" && step === "map" ? <AcademicPanel title="Map spreadsheet columns" description="Choose which source column supplies each field. Ambiguous full names are not split automatically.">
      {templates.length ? <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
        <input type="hidden" name="step" value="map" />
        <AcademicField label="Reusable mapping template">
          <AcademicSelect name="template" defaultValue={selectedTemplate?.id ?? ""}>
            <option value="">Use automatic suggestions</option>
            {templates.map((template) => <option key={template.id} value={template.id}>{template.template_name}</option>)}
          </AcademicSelect>
        </AcademicField>
        <button type="submit" className="min-h-11 rounded-lg border border-white/15 px-4 py-2 text-sm font-semibold text-zinc-200 hover:bg-white/5">Load template</button>
      </form> : null}
      <form action={mapAndValidateImport} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="batch_id" value={batch.id} />
        {fields.map((field) => <AcademicField key={field} label={FIELD_LABELS[field] + (["matric_number", "programme", "current_level", "admission_year", "course_code"].includes(field) ? " · required" : "")}>
          <AcademicSelect name={"map_" + field} defaultValue={suggestions[field] ?? ""}>
            <option value="">Do not map</option>
            {headers.map((header) => <option key={header} value={header}>{header}</option>)}
          </AcademicSelect>
        </AcademicField>)}
        <div className="sm:col-span-2"><AcademicSubmit>Validate and preview rows</AcademicSubmit></div>
      </form>
      <form action={saveImportMappingTemplate} className="mt-5 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
        <input type="hidden" name="batch_id" value={batch.id} />
        <AcademicField label="Template name">
          <AcademicInput name="template_name" required maxLength={80} placeholder="e.g. Standard student spreadsheet" />
        </AcademicField>
        <div className="self-end"><AcademicSubmit>Save mapping template</AcademicSubmit></div>
        {fields.map((field) => <AcademicField key={"template-" + field} label={FIELD_LABELS[field]}>
          <AcademicSelect name={"map_" + field} defaultValue={suggestions[field] ?? ""}>
            <option value="">Do not map</option>
            {headers.map((header) => <option key={header} value={header}>{header}</option>)}
          </AcademicSelect>
        </AcademicField>)}
      </form>
    </AcademicPanel> : null}

    {manageable && (step === "preview" || batch.status === "awaiting_approval" || batch.status === "approved" || batch.status === "completed" || batch.status === "completed_with_errors" || batch.status === "failed" || batch.status === "rejected") ? <AcademicPanel title="Validation preview" description={"Showing " + previewRows.length + " of " + totalStaged + " staged rows. All database writes require approval."}>
      {previewRows.length ? <div className="overflow-x-auto rounded-lg border border-white/10">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-white/[0.03] text-zinc-500"><tr><th className="px-3 py-3">Row</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Source values</th><th className="px-3 py-3">Validation messages</th></tr></thead>
          <tbody className="divide-y divide-white/5">
            {previewRows.map((row) => <tr key={row.id} className="align-top">
              <td className="px-3 py-3 text-zinc-400">{row.row_number}</td>
              <td className="px-3 py-3 capitalize text-zinc-200">{row.row_status}</td>
              <td className="max-w-sm px-3 py-3 text-zinc-400">{rawSummary(row.raw_data)}</td>
              <td className="px-3 py-3 text-red-300">{errorsFor(row.validation_errors).join(" ") || "—"}</td>
            </tr>)}
          </tbody>
        </table>
      </div> : <p className="text-sm text-zinc-500">No staged rows are available to display.</p>}
      {totalStaged > 100 ? <p className="mt-3 text-xs text-zinc-600">Only the first 100 rows are displayed here; the server validates the entire batch.</p> : null}

      {batch.status === "validating" && batch.valid_rows === 0 && totalStaged > 0 && manageable && batch.uploaded_by === identity.user.id ? <form action={failAcademicImport} className="mt-5"><input type="hidden" name="batch_id" value={batch.id} /><AcademicSubmit>Close batch — no valid rows</AcademicSubmit></form> : null}
      {batch.status === "awaiting_approval" ? <div className="mt-5 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
        <form action={decideAcademicImport} className="grid gap-3">
          <input type="hidden" name="batch_id" value={batch.id} /><input type="hidden" name="decision" value="approved" />
          <AcademicField label="Approval note (optional)"><input name="reason" maxLength={1000} className="min-h-11 rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100" /></AcademicField>
          <AcademicSubmit>Approve valid rows</AcademicSubmit>
        </form>
        <form action={decideAcademicImport} className="grid gap-3">
          <input type="hidden" name="batch_id" value={batch.id} /><input type="hidden" name="decision" value="rejected" />
          <AcademicField label="Rejection reason"><input name="reason" maxLength={1000} required className="min-h-11 rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100" /></AcademicField>
          <button type="submit" className="min-h-11 rounded-lg border border-red-500/30 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/10">Reject batch</button>
        </form>
      </div> : null}
      {batch.status === "approved" ? <form action={commitAcademicImport} className="mt-5 border-t border-white/10 pt-5">
        <input type="hidden" name="batch_id" value={batch.id} />
        <p className="mb-3 text-sm text-zinc-400">Approval is recorded. Commit will insert only rows marked valid; unique constraints protect against concurrent duplicates.</p>
        <AcademicSubmit>Commit approved import</AcademicSubmit>
      </form> : null}
    </AcademicPanel> : null}

    {manageable && batch.status === "validating" && step !== "map" ? <AcademicPanel title="Validation is complete"><p className="text-sm text-zinc-400">This batch has no valid rows available for approval. Close it or return to the imports list.</p></AcademicPanel> : null}
    <p className="text-xs text-zinc-600"><Link href="/app/academic/imports" className="text-orange-400 hover:text-orange-300">Return to import history</Link></p>
  </>;
}
