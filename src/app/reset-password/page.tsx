import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { UpdatePasswordForm } from "@/components/auth/auth-forms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Set a new password" };

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email_confirmed_at) redirect("/auth/error?reason=recovery");

  return (
    <AuthPanel eyebrow="Account recovery" title="Choose a new password" description="Your recovery link has been verified. Set a new password to continue.">
      <UpdatePasswordForm />
    </AuthPanel>
  );
}
