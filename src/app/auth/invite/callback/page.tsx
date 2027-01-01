"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthPanel } from "@/components/auth/auth-panel";

const REFRESH_MARKER = "seaas:verified-invitation-session";

export default function InviteCallbackPage() {
  const router = useRouter();
  const started = useRef(false);
  const [tokenHash, setTokenHash] = useState<string | null>(null);
  const [message, setMessage] = useState("Checking your invitation link…");
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let cancelled = false;

    async function inspectInvitation() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const hash = fragment.get("token_hash");
      const tokenType = fragment.get("type");
      const accessToken = fragment.get("access_token");
      const refreshToken = fragment.get("refresh_token");
      const authError = fragment.get("error");

      // New token-hash links are deliberately not verified on page load.
      // Email link scanners may GET this page, but only the recipient's explicit
      // button press below calls verifyOtp().
      if (authError) {
        if (!cancelled) setMessage("This invitation link is invalid or has expired. Request a fresh invitation or recover the existing account.");
        return;
      }
      if (hash && tokenType === "invite") {
        if (!cancelled) {
          setTokenHash(hash);
          setMessage("Your invitation is ready. Verify it to continue to password creation.");
        }
        return;
      }

      const supabase = createClient();

      // Compatibility for older Supabase default ConfirmationURL links.
      // Those links have already passed through Supabase /verify and return an
      // implicit-flow session in the fragment.
      if (!authError && tokenType === "invite" && accessToken && refreshToken) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (error) {
          if (!cancelled) setMessage("This invitation could not be verified. Request a fresh invitation or recover the existing account.");
          return;
        }
        const { data, error: userError } = await supabase.auth.getUser();
        if (userError || !data.user?.email_confirmed_at) {
          await supabase.auth.signOut({ scope: "local" });
          if (!cancelled) setMessage("This invitation could not be verified. Request a fresh invitation.");
          return;
        }
        try { window.sessionStorage.setItem(REFRESH_MARKER, "1"); } catch { /* Session navigation still proceeds. */ }
        if (!cancelled) router.replace("/accept-invite");
        return;
      }

      // A refresh after token verification but before navigation can safely
      // resume because the cookie-backed session is independently re-verified.
      if (!authError) {
        try {
          if (window.sessionStorage.getItem(REFRESH_MARKER) === "1") {
            const { data, error } = await supabase.auth.getUser();
            if (!error && data.user?.email_confirmed_at) {
              if (!cancelled) router.replace("/accept-invite");
              return;
            }
            window.sessionStorage.removeItem(REFRESH_MARKER);
          }
        } catch { /* Storage may be unavailable in restrictive browser contexts. */ }
      }

      if (!cancelled) {
        setMessage("This invitation link is invalid, expired, or already used. If the account already exists, recover access instead of creating another account.");
      }
    }

    void inspectInvitation();
    return () => { cancelled = true; };
  }, [router]);

  async function verifyInvitation() {
    if (!tokenHash || verifying) return;
    setVerifying(true);
    setMessage("Verifying your invitation…");
    // The token hash is in the URL fragment, so it is never sent to the server.
    // Remove it from browser history immediately before the one-time verification.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    const supabase = createClient();
    try {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "invite" });
      if (error) {
        setTokenHash(null);
        setMessage("This invitation is invalid, expired, or already used. Request a fresh invitation or recover the existing account.");
        return;
      }

      const { data, error: userError } = await supabase.auth.getUser();
      if (userError || !data.user?.email_confirmed_at) {
        await supabase.auth.signOut({ scope: "local" });
        setTokenHash(null);
        setMessage("The invitation could not be verified. Request a fresh invitation.");
        return;
      }

      setTokenHash(null);
      try { window.sessionStorage.setItem(REFRESH_MARKER, "1"); } catch { /* Session navigation still proceeds. */ }
      router.replace("/accept-invite");
    } catch {
      setMessage("SEAAS could not contact the verification service. Reopen the original invitation link and try again.");
    } finally {
      setVerifying(false);
    }
  }

  return (
    <AuthPanel
      eyebrow="Secure invitation"
      title={tokenHash ? "Review your invitation" : "Verify your invitation"}
      description={message}
    >
      {tokenHash ? (
        <button
          type="button"
          onClick={verifyInvitation}
          disabled={verifying}
          className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {verifying ? "Verifying invitation…" : "Verify invitation and continue"}
        </button>
      ) : (
        <p className="text-sm text-zinc-500" role="status" aria-live="polite">
          SEAAS will not consume a new invitation token until you explicitly confirm it here.
        </p>
      )}
      <Link href="/forgot-password" className="mt-5 inline-block text-sm font-medium text-orange-400 hover:text-orange-300">
        Already accepted this invitation? Recover your password
      </Link>
    </AuthPanel>
  );
}
