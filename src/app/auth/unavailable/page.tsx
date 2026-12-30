import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth/auth-panel";

export const metadata: Metadata = { title: "Access temporarily unavailable" };

export default function AuthUnavailablePage() {
  return (
    <AuthPanel
      eyebrow="Service unavailable"
      title="Access could not be verified"
      description="SEAAS could not verify your account and membership at this time. No protected content has been released. Please try again shortly."
      footer={<Link href="/login" className="font-medium text-orange-400 hover:text-orange-300">Return to sign in</Link>}
    >
      <p className="text-sm text-zinc-500">If the problem continues, contact your institution's SEAAS administrator.</p>
    </AuthPanel>
  );
}
