"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AuthPanel } from "@/components/auth/auth-panel";

export default function InviteCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Verifying your invitation…");

  useEffect(() => {
    let cancelled = false;

    async function acceptInvite() {
      // Supabase's default Invite template returns an implicit-flow token in the URL
      // fragment. Fragments are never sent to the server, so exchange them here.
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = fragment.get("access_token");
      const refreshToken = fragment.get("refresh_token");
      const tokenType = fragment.get("type");
      const authError = fragment.get("error");
      const refreshMarker = "seaas:verified-invitation-session";

      // Remove credentials from the visible URL/history before any async work.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      const supabase = createClient();

      // A refresh between session establishment and router navigation must not
      // discard the already-verified invitation. The marker is tab-scoped and
      // only permits navigation after getUser() independently verifies identity.
      if (!accessToken || !refreshToken || tokenType !== "invite") {
        if (!authError && window.sessionStorage.getItem(refreshMarker) === "1") {
          const { data, error } = await supabase.auth.getUser();
          if (!error && data.user?.email_confirmed_at) {
            if (!cancelled) router.replace("/accept-invite");
            return;
          }
          window.sessionStorage.removeItem(refreshMarker);
        }
        if (!cancelled) setMessage("This invitation link is invalid, expired, or already used. If you have already accepted it, use password recovery to regain access.");
        return;
      }
      if (authError) {
        if (!cancelled) setMessage("This invitation link is invalid or has expired. Request a fresh invitation or use password recovery if the account already exists.");
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        if (!cancelled) setMessage("This invitation could not be verified. Ask your institution for a new invitation.");
        return;
      }

      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user?.email_confirmed_at) {
        await supabase.auth.signOut({ scope: "local" });
        if (!cancelled) setMessage("Your invitation could not be verified. Request a new invitation.");
        return;
      }

      window.sessionStorage.setItem(refreshMarker, "1");
      if (!cancelled) router.replace("/accept-invite");
    }

    void acceptInvite();
    return () => { cancelled = true; };
  }, [router]);

  return (
    <AuthPanel
      eyebrow="Secure invitation"
      title="Verifying your invitation"
      description={message}
    >
      <p className="text-sm text-zinc-500" role="status" aria-live="polite">
        Keep this page open while SEAAS verifies your one-time invitation link.
      </p>
      <Link href="/forgot-password" className="mt-5 inline-block text-sm font-medium text-orange-400 hover:text-orange-300">
        Already accepted this invitation? Recover your password
      </Link>
    </AuthPanel>
  );
}
