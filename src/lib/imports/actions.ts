"use server";

import { redirect } from "next/navigation";
import { canAccessPermission, PERMISSIONS, type PermissionCode } from "@/lib/auth/permissions";
import { getAppIdentity, type ActiveAppIdentity } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import { parseImportFile, type ParsedImportFile } from "./parse-file";
import { splitUnambiguousStudentName, type ImportType } from "./csv";

const IMPORT_PATH = "/app/academic/imports";
const CHUNK_SIZE = 500;

function field(form: FormData, name: string, max = 500): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function deny(): never {
  redirect(IMPORT_PATH + "?error=forbidden");
}

async function activeIdentity(): Promise<ActiveAppIdentity> {
  const identity = await getAppIdentity();
  if (identity.status !== "active") deny();
  return identity;
}

function permissionPair(type: ImportType): [PermissionCode, PermissionCode] {
  return type === "students"
    ? [PERMISSIONS.institutionStudentImportManage, PERMISSIONS.departmentStudentImportManage]
    : [PERMISSIONS.institutionRegistrationImportManage, PERMISSIONS.departmentRegistrationImportManage];
}

function requireImportScope(identity: ActiveAppIdentity, type: ImportType, institutionId: string, departmentId: string): void {
  const [institutionPermission, departmentPermission] = permissionPair(type);
  const allowed = canAccessPermission(identity.memberships, institutionPermission, { institutionId }) ||
    canAccessPermission(identity.memberships, departmentPermission, { institutionId, departmentId });
  if (!allowed) deny();
}

async function getScopedBatch(batchId: string, identity: ActiveAppIdentity) {
  const supabase = await createClient();
  const { data: batch, error } = await supabase.from("import_batches")
    .select("id,institution_id,department_id,import_type,source_filename,status,uploaded_by,import_options,total_rows,valid_rows,invalid_rows,duplicate_rows")
    .eq("id", batchId).maybeSingle();
  if (error || !batch || !["students", "course_registrations"].includes(batch.import_type)) deny();
  requireImportScope(identity, batch.import_type as ImportType, batch.institution_id, batch.department_id);
  return { supabase, batch };
}

export async function uploadAcademicImport(form: FormData): Promise<void> {
  const identity = await activeIdentity();
  const importTypeValue = field(form, "import_type", 40);
  if (importTypeValue !== "students" && importTypeValue !== "course_registrations") redirect(IMPORT_PATH + "?error=invalid");
  const importType = importTypeValue as ImportType;
  const institutionId = field(form, "institution_id", 64);
  const departmentId = field(form, "department_id", 64);
  requireImportScope(identity, importType, institutionId, departmentId);

  const file = form.get("file");
  if (!(file instanceof File)) redirect(IMPORT_PATH + "?error=file");
  let parsed: ParsedImportFile;
  try {
    parsed = await parseImportFile(file);
  } catch {
    redirect(IMPORT_PATH + "?error=file");
  }

  const supabase = await createClient();
  const { data: department, error: departmentError } = await supabase.from("departments")
    .select("id,institution_id").eq("id", departmentId).eq("institution_id", institutionId).maybeSingle();
  if (departmentError || !department) deny();

  const importOptions: Record<string, Json> = {
    mode: "insert_only",
    expected_rows: parsed.table.rows.length,
    headers: parsed.table.headers,
  };

  if (importType === "course_registrations") {
    const sessionId = field(form, "academic_session_id", 64);
    const semesterId = field(form, "semester_id", 64);
    const { data: session, error: sessionError } = await supabase.from("academic_sessions")
      .select("id,institution_id").eq("id", sessionId).eq("institution_id", institutionId).maybeSingle();
    const { data: semester, error: semesterError } = await supabase.from("semesters")
      .select("id,institution_id,academic_session_id")
      .eq("id", semesterId).eq("institution_id", institutionId).eq("academic_session_id", sessionId).maybeSingle();
    if (sessionError || semesterError || !session || !semester) redirect(IMPORT_PATH + "?error=invalid");
    importOptions.academic_session_id = sessionId;
    importOptions.semester_id = semesterId;
  }

  const { data: batch, error: batchError } = await supabase.from("import_batches").insert({
    institution_id: institutionId,
    department_id: departmentId,
    import_type: importType,
    source_filename: parsed.safeFilename,
    source_sha256: parsed.sha256,
    uploaded_by: identity.user.id,
    import_options: importOptions,
  }).select("id").single();
  if (batchError || !batch) redirect(IMPORT_PATH + "?error=" + (batchError?.code === "23505" ? "duplicate-file" : "failed"));

  const storagePath = institutionId + "/" + departmentId + "/" + batch.id + "/" + parsed.safeFilename;
  const { error: storageError } = await supabase.storage.from("academic-imports").upload(storagePath, file, {
    contentType: parsed.contentType,
    upsert: false,
    cacheControl: "3600",
  });
  if (storageError) {
    await supabase.rpc("transition_import_batch", { target_batch_id: batch.id, target_status: "failed" });
    redirect(IMPORT_PATH + "?error=upload");
  }

  const { error: transitionError } = await supabase.rpc("transition_import_batch", {
    target_batch_id: batch.id,
    target_status: "validating",
  });
  if (transitionError) {
    await supabase.rpc("transition_import_batch", { target_batch_id: batch.id, target_status: "failed" });
    redirect(IMPORT_PATH + "?error=failed");
  }

  for (let offset = 0; offset < parsed.table.rows.length; offset += CHUNK_SIZE) {
    const chunk = parsed.table.rows.slice(offset, offset + CHUNK_SIZE).map((cells, index) => ({
      row_number: offset + index + 1,
      raw_data: Object.fromEntries(parsed.table.headers.map((header, column) => [header, cells[column] ?? ""])),
    }));
    const { data: stagedCount, error: stageError } = await supabase.rpc("stage_import_batch_rows", {
      target_batch_id: batch.id,
      target_rows: chunk as unknown as Json,
    });
    if (stageError || stagedCount !== chunk.length) {
      await supabase.rpc("transition_import_batch", { target_batch_id: batch.id, target_status: "failed" });
      redirect(IMPORT_PATH + "?error=staging");
    }
  }

  redirect(IMPORT_PATH + "/" + batch.id + "?step=map");
}

function readHeaders(options: Json): string[] {
  if (!options || typeof options !== "object" || Array.isArray(options)) return [];
  const headers = options.headers;
  return Array.isArray(headers) && headers.every((header) => typeof header === "string") ? headers : [];
}

function mapRow(rawData: Json, mapping: Record<string, string>, type: ImportType): Record<string, string> {
  const raw = rawData && typeof rawData === "object" && !Array.isArray(rawData)
    ? rawData as Record<string, Json | undefined> : {};
  const mapped: Record<string, string> = {};
  for (const [key, header] of Object.entries(mapping)) {
    const value = raw[header];
    mapped[key] = typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value).trim() : "";
  }
  if (type === "students" && (!mapped.first_name || !mapped.last_name) && mapped.student_name) {
    const split = splitUnambiguousStudentName(mapped.student_name);
    if (split) {
      mapped.first_name = mapped.first_name || split.first_name;
      mapped.last_name = mapped.last_name || split.last_name;
    }
  }
  return mapped;
}

export async function mapAndValidateImport(form: FormData): Promise<void> {
  const identity = await activeIdentity();
  const batchId = field(form, "batch_id", 64);
  const { supabase, batch } = await getScopedBatch(batchId, identity);
  if (batch.status !== "validating" || batch.uploaded_by !== identity.user.id) deny();
  const type = batch.import_type as ImportType;
  const headers = readHeaders(batch.import_options);
  if (!headers.length) redirect(IMPORT_PATH + "/" + batchId + "?error=mapping");

  const allowedFields = type === "students"
    ? ["matric_number", "first_name", "middle_name", "last_name", "student_name", "department", "programme", "current_level", "admission_year", "student_status", "gender"]
    : ["matric_number", "course_code", "status"];
  const mapping: Record<string, string> = {};
  for (const key of allowedFields) {
    const header = field(form, "map_" + key, 255);
    if (header) mapping[key] = header;
  }
  if (Object.keys(mapping).some((key) => !allowedFields.includes(key)) ||
    Object.values(mapping).some((header) => !headers.includes(header)) ||
    new Set(Object.values(mapping)).size !== Object.values(mapping).length) {
    redirect(IMPORT_PATH + "/" + batchId + "?error=mapping");
  }
  const required = type === "students"
    ? ["matric_number", "programme", "current_level", "admission_year"]
    : ["matric_number", "course_code"];
  if (required.some((key) => !mapping[key]) ||
    (type === "students" && ((!mapping.first_name || !mapping.last_name) && !mapping.student_name))) {
    redirect(IMPORT_PATH + "/" + batchId + "?error=mapping");
  }

  const expectedRows = batch.import_options && typeof batch.import_options === "object" && !Array.isArray(batch.import_options)
    ? Number(batch.import_options.expected_rows) : 0;
  if (!Number.isInteger(expectedRows) || expectedRows < 1 || expectedRows > 25000) deny();

  let rows: Array<{ id: string; raw_data: Json }> = [];
  for (let offset = 0; offset < expectedRows; offset += CHUNK_SIZE) {
    const { data, error } = await supabase.from("import_batch_rows")
      .select("id,raw_data").eq("batch_id", batchId).order("row_number")
      .range(offset, Math.min(offset + CHUNK_SIZE - 1, expectedRows - 1));
    if (error || !data) redirect(IMPORT_PATH + "/" + batchId + "?error=validation");
    rows = rows.concat(data);
  }
  if (rows.length !== expectedRows) redirect(IMPORT_PATH + "/" + batchId + "?error=validation");

  for (let offset = 0; offset < rows.length; offset += CHUNK_SIZE) {
    const chunk = rows.slice(offset, offset + CHUNK_SIZE).map((row) => ({
      row_id: row.id,
      mapped_data: mapRow(row.raw_data, mapping, type),
    }));
    const { error } = await supabase.rpc("validate_import_batch_rows", {
      target_batch_id: batchId,
      target_rows: chunk as unknown as Json,
    });
    if (error) {
      await supabase.rpc("transition_import_batch", { target_batch_id: batchId, target_status: "failed" });
      redirect(IMPORT_PATH + "/" + batchId + "?error=validation");
    }
  }

  const [valid, invalid, duplicates] = await Promise.all([
    supabase.from("import_batch_rows").select("id", { count: "exact", head: true }).eq("batch_id", batchId).eq("row_status", "valid"),
    supabase.from("import_batch_rows").select("id", { count: "exact", head: true }).eq("batch_id", batchId).eq("row_status", "invalid"),
    supabase.from("import_batch_rows").select("id", { count: "exact", head: true }).eq("batch_id", batchId).eq("row_status", "duplicate"),
  ]);
  if (valid.error || invalid.error || duplicates.error) {
    await supabase.rpc("transition_import_batch", { target_batch_id: batchId, target_status: "failed" });
    redirect(IMPORT_PATH + "/" + batchId + "?error=validation");
  }
  if ((valid.count ?? 0) < 1) redirect(IMPORT_PATH + "/" + batchId + "?step=preview&error=no-valid-rows");

  const { error: approvalError } = await supabase.rpc("transition_import_batch", {
    target_batch_id: batchId,
    target_status: "awaiting_approval",
    target_total: expectedRows,
    target_valid: valid.count ?? 0,
    target_invalid: invalid.count ?? 0,
    target_duplicates: duplicates.count ?? 0,
  });
  if (approvalError) {
    await supabase.rpc("transition_import_batch", { target_batch_id: batchId, target_status: "failed" });
    redirect(IMPORT_PATH + "/" + batchId + "?error=validation");
  }
  redirect(IMPORT_PATH + "/" + batchId + "?step=preview");
}

export async function decideAcademicImport(form: FormData): Promise<void> {
  const identity = await activeIdentity();
  const batchId = field(form, "batch_id", 64);
  const decision = field(form, "decision", 20);
  const reason = field(form, "reason", 1000);
  if (decision !== "approved" && decision !== "rejected") redirect(IMPORT_PATH + "/" + batchId + "?error=invalid");
  const { supabase, batch } = await getScopedBatch(batchId, identity);
  if (batch.status !== "awaiting_approval") deny();
  const { error } = await supabase.rpc("decide_import_batch", {
    target_batch_id: batchId,
    target_decision: decision,
    target_reason: reason || null,
  });
  if (error) redirect(IMPORT_PATH + "/" + batchId + "?error=approval");
  redirect(IMPORT_PATH + "/" + batchId + "?step=" + (decision === "approved" ? "approved" : "rejected"));
}


export async function saveImportMappingTemplate(form: FormData): Promise<void> {
  const identity = await activeIdentity();
  const batchId = field(form, "batch_id", 64);
  const { supabase, batch } = await getScopedBatch(batchId, identity);
  if (batch.status !== "validating" || batch.uploaded_by !== identity.user.id) deny();
  const templateName = field(form, "template_name", 80);
  const headers = readHeaders(batch.import_options);
  if (!templateName || !headers.length) redirect(IMPORT_PATH + "/" + batchId + "?error=template");

  const type = batch.import_type as ImportType;
  const allowedFields = type === "students"
    ? ["matric_number", "first_name", "middle_name", "last_name", "student_name", "department", "programme", "current_level", "admission_year", "student_status", "gender"]
    : ["matric_number", "course_code", "status"];
  const mapping: Record<string, string> = {};
  for (const key of allowedFields) {
    const header = field(form, "map_" + key, 255);
    if (header) mapping[key] = header;
  }
  if (Object.values(mapping).some((header) => !headers.includes(header)) ||
    new Set(Object.values(mapping)).size !== Object.values(mapping).length) {
    redirect(IMPORT_PATH + "/" + batchId + "?error=template");
  }
  const required = type === "students"
    ? ["matric_number", "programme", "current_level", "admission_year"]
    : ["matric_number", "course_code"];
  if (required.some((key) => !mapping[key]) ||
    (type === "students" && ((!mapping.first_name || !mapping.last_name) && !mapping.student_name))) {
    redirect(IMPORT_PATH + "/" + batchId + "?error=template");
  }

  const { error } = await supabase.from("import_mapping_templates").insert({
    institution_id: batch.institution_id,
    department_id: batch.department_id,
    import_type: type,
    template_name: templateName,
    column_mapping: mapping,
    created_by: identity.user.id,
  });
  if (error) redirect(IMPORT_PATH + "/" + batchId + "?error=template");
  redirect(IMPORT_PATH + "/" + batchId + "?step=map&saved=template");
}

export async function failAcademicImport(form: FormData): Promise<void> {
  const identity = await activeIdentity();
  const batchId = field(form, "batch_id", 64);
  const { supabase, batch } = await getScopedBatch(batchId, identity);
  if (batch.status !== "validating" || batch.uploaded_by !== identity.user.id) deny();
  const { error } = await supabase.rpc("transition_import_batch", {
    target_batch_id: batchId,
    target_status: "failed",
  });
  if (error) redirect(IMPORT_PATH + "/" + batchId + "?error=failed");
  redirect(IMPORT_PATH + "/" + batchId + "?step=failed");
}

export async function commitAcademicImport(form: FormData): Promise<void> {
  const identity = await activeIdentity();
  const batchId = field(form, "batch_id", 64);
  const { supabase, batch } = await getScopedBatch(batchId, identity);
  if (batch.status !== "approved") deny();
  const { error } = await supabase.rpc("commit_import_batch", { target_batch_id: batchId });
  if (error) redirect(IMPORT_PATH + "/" + batchId + "?error=commit");
  redirect(IMPORT_PATH + "/" + batchId + "?step=complete");
}
