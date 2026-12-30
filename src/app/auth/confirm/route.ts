import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getCanonicalAppOrigin } from "@/lib/auth/origin";
import { createClient } from "@/lib/supabase/server";

const allowedTypes = new Set(["email", "signup", "invite", "recovery"]);

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const appOrigin = getCanonicalAppOrigin(requestUrl.origin);
  if (!appOrigin) return NextResponse.json({ error: "Authentication is temporarily unavailable." }, { status: 500 });

  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");
  if (!tokenHash || !type || !allowedTypes.has(type)) {
    const response = NextResponse.redirect(new URL("/auth/error?reason=verification", appOrigin));
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  // Each email flow has a fixed destination. Never accept a redirect target
  // supplied by the email URL or request query.
  const destination = type === "recovery"
    ? "/reset-password"
    : type === "invite"
      ? "/accept-invite"
      : "/auth/verified";
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: type as EmailOtpType,
  });

  if (error) {
    const reason = type === "recovery" ? "recovery" : "verification";
    const response = NextResponse.redirect(new URL(\`/auth/error?reason=\${reason}\`, appOrigin));
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    return response;
  }

  const response = NextResponse.redirect(new URL(destination, appOrigin));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
