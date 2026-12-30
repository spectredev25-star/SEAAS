import type { Metadata } from "next";
import { AuthPanel } from "@/components/auth/auth-panel";
import { PasswordResetRequestForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Password recovery" };

export default function ForgotPasswordPage() {
  return (
    <AuthPanel
      eyebrow="Account recovery"
      title="Reset your password"
      description="Enter the email address associated with your SEAAS account. If recovery is available, instructions will be sent to that address."
    >
      <PasswordResetRequestForm />
    </AuthPanel>
  );
}
