import { type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const allowedTypes = new Set(["email", "signup", "invite", "recovery"]);

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const type = requestUrl.searchParams.get("type");

  if (!tokenHash || !type || !allowedTypes.has(type)) {
    return NextResponse.redirect(new URL("/auth/error?reason=verification", requestUrl.origin));
  }

  // Do not accept a caller-supplied redirect target. Each supported flow has
  // one fixed destination, so a token link cannot become an open redirect.
  const destination = type === "recovery" ? "/reset-password" : "/auth/verified";
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: type as EmailOtpType,
  });

  if (error) {
    const reason = type === "recovery" ? "recovery" : "verification";
    return NextResponse.redirect(new URL(\`/auth/error?reason=\${reason}\`, requestUrl.origin));
  }

  const response = NextResponse.redirect(new URL(destination, requestUrl.origin));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}
