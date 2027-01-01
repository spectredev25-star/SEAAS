import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { AcceptInviteForm } from "@/components/auth/auth-forms";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Accept institution invitation" };
export const dynamic = "force-dynamic";

export default async function AcceptInvitePage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/auth/error?reason=verification");
  if (!data.user.email_confirmed_at) redirect("/auth/error?reason=verification");

  return (
    <AuthPanel
      eyebrow="Invitation accepted"
      title="Create your SEAAS password"
      description="Your invitation has been verified. Set a password to finish creating your account. Your institutional access remains pending until an authorised operator activates your membership."
    >
      <AcceptInviteForm />
    </AuthPanel>
  );
}
