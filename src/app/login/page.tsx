import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { LoginForm } from "@/components/auth/auth-forms";
import { getAppIdentity } from "@/lib/auth/server";
import { resolveWorkspaceDestination } from "@/lib/auth/destination";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const identity = await getAppIdentity();
  if (identity.status !== "unauthenticated") redirect(resolveWorkspaceDestination(identity));

  return (
    <AuthPanel
      title="Sign in to SEAAS"
      description="Use the account credentials provided by your institution. Access is limited by your verified membership and assigned permissions."
      footer={<>Need assistance? Contact your institution’s authorised SEAAS administrator.</>}
    >
      <LoginForm />
    </AuthPanel>
  );
}
