import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { InvitationForm } from "@/components/auth/invitation-form";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { requireAppIdentity } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Invite a SEAAS user" };

export default async function InvitationsPage() {
  const identity = await requireAppIdentity();
  const canInvite = canAccessPermission(identity.memberships, PERMISSIONS.platformInstitutionAdminsManage)
    || canAccessPermission(identity.memberships, PERMISSIONS.institutionDepartmentAdminsManage);
  if (!canInvite) redirect("/unauthorized");

  return (
    <AuthPanel
      eyebrow="Administrator tools"
      title="Invite a user"
      description="Send a secure SEAAS invitation. The recipient must verify their email and create a password before an authorised operator activates their institutional membership."
      footer={<Link href="/app" className="font-medium text-orange-400 hover:text-orange-300">Return to account</Link>}
    >
      <InvitationForm />
      <p className="mt-5 text-xs leading-5 text-zinc-500">
        Sending an invitation does not grant a role or institutional access. Membership activation remains a separate, authorised step.
      </p>
    </AuthPanel>
  );
}
