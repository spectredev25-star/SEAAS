import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { signOutAction } from "@/lib/auth/actions";
import { getAppIdentity } from "@/lib/auth/server";
import { resolveWorkspaceDestination } from "@/lib/auth/destination";

export const metadata: Metadata = { title: "Account pending activation" };

export default async function PendingPage() {
  const identity = await getAppIdentity();
  if (identity.status === "unauthenticated" || identity.status === "unverified") redirect("/login");
  if (identity.status === "active") redirect(resolveWorkspaceDestination(identity));
  if (identity.status === "unavailable") redirect("/auth/unavailable");

  return (
    <AuthPanel
      eyebrow="Membership status"
      title="Access is not active yet"
      description="Your account does not currently have an active, approved SEAAS membership. Email verification alone does not grant institutional access."
      footer={<Link href="/" className="text-orange-400 hover:text-orange-300">Return to overview</Link>}
    >
      <div className="rounded-lg border border-orange-500/20 bg-orange-500/5 p-4 text-sm leading-6 text-orange-100">
        Contact your institution’s authorised SEAAS administrator to confirm your account status and assigned role.
      </div>
      <form action={signOutAction} className="mt-6">
        <button className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm text-zinc-300 hover:bg-white/5" type="submit">Sign out</button>
      </form>
    </AuthPanel>
  );
}
