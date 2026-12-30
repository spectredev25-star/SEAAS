import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

function safeInternalPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/auth/verified";
  try {
    const resolved = new URL(value, "https://seaas.invalid");
    if (resolved.origin !== "https://seaas.invalid" || resolved.pathname === "/auth/callback") return "/auth/verified";
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return "/auth/verified";
  }
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = safeInternalPath(requestUrl.searchParams.get("next"));

  if (!code) return NextResponse.redirect(new URL("/login?status=callback_error", requestUrl.origin));

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/login?status=callback_error", requestUrl.origin));

  return NextResponse.redirect(new URL(next, requestUrl.origin));
}
