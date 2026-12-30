import type { Metadata } from "next";
import Link from "next/link";
import { AuthPanel } from "@/components/auth/auth-panel";
import { signOutAction } from "@/lib/auth/actions";

export const metadata: Metadata = { title: "Unauthorised" };

export default function UnauthorizedPage() {
  return (
    <AuthPanel
      eyebrow="Permission denied"
      title="You do not have access"
      description="Your current role and institutional membership do not grant permission to access this resource."
      footer={<Link href="/app" className="text-orange-400 hover:text-orange-300">Return to your account</Link>}
    >
      <form action={signOutAction}>
        <button className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm text-zinc-300 hover:bg-white/5" type="submit">Sign out</button>
      </form>
    </AuthPanel>
  );
}
