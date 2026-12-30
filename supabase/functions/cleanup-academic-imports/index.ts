import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";
import { constantTimeEquals, importStoragePath, retentionCutoff } from "./retention.ts";

const PAGE_SIZE = 100;
const MAX_PAGES_PER_RUN = 10;
const TERMINAL_STATUSES = ["completed", "completed_with_errors", "rejected", "failed"];

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });

  const expectedSecret = Deno.env.get("IMPORT_RETENTION_CRON_SECRET");
  const suppliedSecret = request.headers.get("x-seaas-cron-secret") ?? "";
  if (!expectedSecret || !constantTimeEquals(suppliedSecret, expectedSecret)) {
    return json(401, { error: "unauthorized" });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json(503, { error: "retention_not_configured" });

  const configuredDays = Number(Deno.env.get("IMPORT_FILE_RETENTION_DAYS") ?? "30");
  let cutoff: string;
  try {
    cutoff = retentionCutoff(new Date(), configuredDays);
  } catch {
    return json(500, { error: "invalid_retention_policy" });
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let deletedFiles = 0;
  let processedBatches = 0;
  for (let page = 0; page < MAX_PAGES_PER_RUN; page += 1) {
    const { data: batches, error: queryError } = await serviceClient
      .from("import_batches")
      .select("id,institution_id,department_id,source_filename")
      .in("status", TERMINAL_STATUSES)
      .is("source_file_deleted_at", null)
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(PAGE_SIZE);

    if (queryError) return json(500, { error: "retention_query_failed" });
    if (!batches?.length) break;

    const paths: string[] = [];
    try {
      for (const batch of batches) paths.push(importStoragePath(batch));
    } catch {
      return json(500, { error: "invalid_import_storage_metadata" });
    }

    const { error: removeError } = await serviceClient.storage.from("academic-imports").remove(paths);
    if (removeError) return json(502, { error: "private_file_deletion_failed" });

    const deletedAt = new Date().toISOString();
    const batchIds = batches.map((batch) => batch.id);
    const { error: markError } = await serviceClient
      .from("import_batches")
      .update({ source_file_deleted_at: deletedAt })
      .in("id", batchIds)
      .is("source_file_deleted_at", null);

    if (markError) {
      // Storage removal is idempotent. Leave the marker unset so a later run can retry safely.
      return json(500, { error: "retention_marker_update_failed" });
    }

    deletedFiles += paths.length;
    processedBatches += batches.length;
    if (batches.length < PAGE_SIZE) break;
  }

  return json(200, {
    success: true,
    retention_days: configuredDays,
    cutoff,
    processed_batches: processedBatches,
    deleted_files: deletedFiles,
    max_pages_reached: processedBatches === PAGE_SIZE * MAX_PAGES_PER_RUN,
  });
});
