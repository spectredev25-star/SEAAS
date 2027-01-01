import { NextResponse, type NextRequest } from "next/server";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { getCanonicalAppOrigin } from "@/lib/auth/origin";
import { authorizePermission } from "@/lib/auth/server";
import { PERMISSIONS } from "@/lib/auth/permissions";

export const runtime = "nodejs";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const appOrigin = getCanonicalAppOrigin(request.nextUrl.origin);
  if (!appOrigin) return jsonError("Invitation service is not configured.", 503);

  // Reject cross-origin browser submissions before touching privileged credentials.
  const requestOrigin = request.headers.get("origin");
  if (!requestOrigin || requestOrigin !== appOrigin) return jsonError("Invalid request origin.", 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return jsonError("Expected a JSON request.", 415);
  }
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 2048) return jsonError("Invitation request is too large.", 413);

  const platformAuthorization = await authorizePermission(PERMISSIONS.platformInstitutionAdminsManage);
  const institutionAuthorization = platformAuthorization.ok
    ? platformAuthorization
    : await authorizePermission(PERMISSIONS.institutionDepartmentAdminsManage);
  if (!institutionAuthorization.ok) {
    const status = institutionAuthorization.reason === "unauthenticated" ? 401
      : institutionAuthorization.reason === "pending" ? 403
      : institutionAuthorization.reason === "unavailable" ? 503 : 403;
    return jsonError(status === 503 ? "Authorization is temporarily unavailable." : "You are not authorised to issue invitations.", status);
  }

  let payload: unknown;
  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 2048) return jsonError("Invitation request is too large.", 413);
    payload = JSON.parse(rawBody);
  } catch {
    return jsonError("Invalid JSON request.", 400);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonError("Invalid invitation request.", 400);
  }
  const emailValue = (payload as Record<string, unknown>).email;
  if (typeof emailValue !== "string") return jsonError("Enter a valid email address.", 400);
  const email = emailValue.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonError("Enter a valid email address.", 400);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !secretKey) return jsonError("Invitation service is not configured.", 503);

  const redirectTo = new URL("/auth/invite/callback?next=%2Faccept-invite", appOrigin).toString();
  const admin = createSupabaseAdminClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
  if (error) {
    // Do not expose provider internals, account-existence details, or privileged response data.
    return jsonError("The invitation could not be sent. Check the address and try again, or ask an administrator to review the Auth logs.", 400);
  }

  return NextResponse.json(
    { message: "Invitation sent. The recipient must verify their email and set a password before access can be activated." },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
