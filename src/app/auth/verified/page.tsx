import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth/auth-panel";

export const metadata: Metadata = { title: "Email verified" };

export default function EmailVerifiedPage() {
  return (
    <AuthPanel
      eyebrow="Verification complete"
      title="Email address verified"
      description="Your email verification was successful. SEAAS access is activated separately after an authorised institution administrator approves your account and assigns your membership."
      footer={<Link href="/login" className="font-medium text-orange-400 hover:text-orange-300">Continue to sign in</Link>}
    >
      <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm leading-6 text-emerald-200">
        Email verification does not grant a role or institutional access.
      </div>
    </AuthPanel>
  );
}
