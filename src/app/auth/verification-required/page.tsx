import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth/auth-panel";

export const metadata: Metadata = { title: "Verify your email" };

export default function VerificationRequiredPage() {
  return (
    <AuthPanel
      eyebrow="Email verification required"
      title="Verify your email address"
      description="Your email address must be verified before SEAAS can determine your institutional access. Open the latest verification email or ask an authorised administrator to issue a fresh link."
      footer={<Link href="/forgot-password" className="font-medium text-orange-400 hover:text-orange-300">Already accepted your invitation? Recover account access</Link>}
    >
      <Link href="/login" className="text-sm text-orange-400 hover:text-orange-300">Return to sign in</Link>
    </AuthPanel>
  );
}
