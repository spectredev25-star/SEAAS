import { NextResponse, type NextRequest } from "next/server";
import { getCanonicalAppOrigin } from "@/lib/auth/origin";
import { createClient } from "@/lib/supabase/server";

function safeInternalPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/auth/verified";
  try {
    const resolved = new URL(value, "https://seaas.invalid");
    if (resolved.origin !== "https://seaas.invalid" || resolved.pathname === "/auth/callback") return "/auth/verified";
    return \`\${resolved.pathname}\${resolved.search}\${resolved.hash}\`;
  } catch {
    return "/auth/verified";
  }
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const appOrigin = getCanonicalAppOrigin(requestUrl.origin);
  if (!appOrigin) return NextResponse.json({ error: "Authentication is temporarily unavailable." }, { status: 500 });

  const code = requestUrl.searchParams.get("code");
  const next = safeInternalPath(requestUrl.searchParams.get("next"));
  if (!code) return NextResponse.redirect(new URL("/auth/error?reason=callback", appOrigin));

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(new URL("/auth/error?reason=callback", appOrigin));

  const response = NextResponse.redirect(new URL(next, appOrigin));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
