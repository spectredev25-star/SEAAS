import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { requireAppIdentity } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { buildImportErrorCsv, type ImportErrorRow } from "@/lib/imports/export";
import type { ImportType } from "@/lib/imports/csv";

function headersFrom(options: Json): string[] {
  if (!options || typeof options !== "object" || Array.isArray(options)) return [];
  return Array.isArray(options.headers) && options.headers.every((value) => typeof value === "string") ? options.headers : [];
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const identity = await requireAppIdentity();
  const { id } = await params;
  const supabase = await createClient();
  const { data: batch, error: batchError } = await supabase.from("import_batches")
    .select("id,institution_id,department_id,import_type,source_filename,import_options")
    .eq("id", id).maybeSingle();
  if (batchError || !batch) return new Response("Not found", { status: 404 });

  const type = batch.import_type as ImportType;
  const canRead = type === "students"
    ? canAccessPermission(identity.memberships, PERMISSIONS.institutionStudentImportManage, { institutionId: batch.institution_id }) ||
      canAccessPermission(identity.memberships, PERMISSIONS.departmentStudentImportManage, { institutionId: batch.institution_id, departmentId: batch.department_id })
    : canAccessPermission(identity.memberships, PERMISSIONS.institutionRegistrationImportManage, { institutionId: batch.institution_id }) ||
      canAccessPermission(identity.memberships, PERMISSIONS.departmentRegistrationImportManage, { institutionId: batch.institution_id, departmentId: batch.department_id });
  if (!canRead) return new Response("Not found", { status: 404 });

  const rows: ImportErrorRow[] = [];
  for (let offset = 0; offset < 25000; offset += 500) {
    const { data, error } = await supabase.from("import_batch_rows")
      .select("row_number,row_status,raw_data,validation_errors")
      .eq("batch_id", id).in("row_status", ["invalid", "duplicate"])
      .order("row_number").range(offset, offset + 499);
    if (error || !data) return new Response("Unable to generate error report", { status: 500 });
    rows.push(...data);
    if (data.length < 500) break;
  }

  const csv = buildImportErrorCsv(headersFrom(batch.import_options), rows);
  const base = batch.source_filename.replace(/[^A-Za-z0-9._-]/g, "_").replace(/\.(csv|xlsx)$/i, "") || "academic-import";
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="' + base + '-errors.csv"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
