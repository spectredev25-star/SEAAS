import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth/auth-panel";

export const metadata: Metadata = { title: "Authentication link error" };

export default async function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const { reason } = await searchParams;
  const recovery = reason === "recovery";
  const verification = reason === "verification";
  const title = recovery ? "Recovery link expired or invalid" : verification ? "Verification could not be completed" : "Authentication link could not be verified";
  const description = recovery
    ? "This password recovery link is invalid, expired, or has already been used. Request a new recovery email and open the latest link."
    : verification
      ? "The email verification could not be confirmed. Use the latest verification email or contact your institution administrator."
      : "The authentication link could not be verified. It may have expired or already been used. Return to sign in and request a fresh link if needed.";

  return (
    <AuthPanel
      eyebrow="Authentication issue"
      title={title}
      description={description}
      footer={<Link href={recovery ? "/forgot-password" : "/login"} className="font-medium text-orange-400 hover:text-orange-300">{recovery ? "Request another recovery link" : "Return to sign in"}</Link>}
    >
      <p className="text-sm text-zinc-500">For security, SEAAS does not disclose token details or account-existence information.</p>
      {!recovery ? <p className="mt-4 text-sm text-zinc-400">If you have already accepted an invitation, you can recover access to the existing account instead of requesting another invitation.</p> : null}
      {!recovery ? <Link href="/forgot-password" className="mt-3 inline-block text-sm font-medium text-orange-400 hover:text-orange-300">Recover an existing account</Link> : null}
    </AuthPanel>
  );
}
