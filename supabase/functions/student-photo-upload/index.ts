import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.121.0";

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function inspectImage(bytes: Uint8Array): { mime: string; extension: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpg" };
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return { mime: "image/png", extension: "png" };
  }
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") {
    return { mime: "image/webp", extension: "webp" };
  }
  return null;
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json(405, { error: "method_not_allowed" });

  const authorization = request.headers.get("authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return json(401, { error: "unauthorized" });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userResult, error: authError } = await userClient.auth.getUser();
  if (authError || !userResult.user || !userResult.user.email_confirmed_at) {
    return json(401, { error: "unauthorized" });
  }

  let form: FormData;
  try {
    const reader = request.body?.getReader();
    if (!reader) return json(400, { error: "invalid_upload" });
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      totalBytes += chunk.value.byteLength;
      if (totalBytes > 6 * 1024 * 1024) {
        await reader.cancel();
        return json(413, { error: "request_too_large" });
      }
      chunks.push(chunk.value);
    }
    const body = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const boundedRequest = new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body,
    });
    form = await boundedRequest.formData();
  } catch {
    return json(400, { error: "invalid_upload" });
  }

  const studentId = form.get("student_id");
  const file = form.get("photo");
  if (typeof studentId !== "string" || !/^[0-9a-f-]{36}$/i.test(studentId) || !(file instanceof File)) {
    return json(400, { error: "invalid_upload" });
  }
  if (file.size < 1 || file.size > 5 * 1024 * 1024) {
    return json(413, { error: "file_size_not_allowed" });
  }

  // The user JWT and students RLS policy authorize the target before the privileged Storage client is used.
  const { data: student, error: studentError } = await userClient.from("students")
    .select("id,institution_id,department_id,photo_path")
    .eq("id", studentId)
    .maybeSingle();
  if (studentError || !student) return json(404, { error: "student_not_found_or_not_authorized" });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = inspectImage(bytes);
  if (!image || (file.type && file.type !== image.mime)) {
    return json(415, { error: "image_type_not_allowed" });
  }

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const objectPath = student.institution_id + "/" + student.department_id + "/" +
    student.id + "/" + crypto.randomUUID() + "." + image.extension;

  const { error: storageError } = await serviceClient.storage.from("student-photos").upload(
    objectPath,
    bytes,
    { contentType: image.mime, upsert: false, cacheControl: "3600" },
  );
  if (storageError) return json(400, { error: "photo_upload_failed" });

  let update = userClient.from("students").update({ photo_path: objectPath }).eq("id", student.id);
  update = student.photo_path ? update.eq("photo_path", student.photo_path) : update.is("photo_path", null);
  const { data: updated, error: updateError } = await update.select("id").maybeSingle();

  if (updateError || !updated) {
    await serviceClient.storage.from("student-photos").remove([objectPath]);
    return json(409, { error: "student_photo_changed_concurrently" });
  }

  if (student.photo_path) {
    await serviceClient.storage.from("student-photos").remove([student.photo_path]);
  }
  return json(200, { success: true });
});
