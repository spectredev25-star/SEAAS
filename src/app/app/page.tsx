import type { Metadata } from "next";
import { signOutAction } from "@/lib/auth/actions";
import { requireAppIdentity } from "@/lib/auth/server";
import Link from "next/link";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const identity = await requireAppIdentity();
  const canInvite = canAccessPermission(identity.memberships, PERMISSIONS.platformInstitutionAdminsManage)
    || canAccessPermission(identity.memberships, PERMISSIONS.institutionDepartmentAdminsManage);
  const canOpenAcademicWorkspace = identity.memberships.some((membership) =>
    (membership.roleCode === "institution_admin" && membership.permissions.includes(PERMISSIONS.institutionDepartmentsManage)) ||
    (membership.roleCode === "department_admin" && membership.permissions.includes(PERMISSIONS.departmentAcademicConfigurationManage))
  );
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-5 py-12 sm:px-8">
      <header className="flex flex-wrap items-start justify-between gap-5 border-b border-white/10 pb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">Authenticated workspace</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-100">Account access</h1>
          <p className="mt-2 text-sm text-zinc-400">Your session and active membership have been verified.</p>
        </div>
        <div className="flex items-center gap-3">
          {canOpenAcademicWorkspace ? <Link href="/app/academic" className="rounded-lg border border-orange-500/30 px-4 py-2 text-sm font-semibold text-orange-300 hover:bg-orange-500/10">Open academic workspace</Link> : null}
          {canInvite ? <Link href="/app/invitations" className="rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-orange-400">Invite user</Link> : null}
        <form action={signOutAction}>
          <button type="submit" className="rounded-lg border border-white/10 px-4 py-2 text-sm text-zinc-300 hover:bg-white/5">Sign out</button>
        </form>
        </div>
      </header>
      <section className="mt-8 rounded-xl border border-white/10 bg-zinc-900 p-6">
        <h2 className="text-sm font-semibold text-zinc-200">Signed-in identity</h2>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div><dt className="text-xs text-zinc-500">Name</dt><dd className="mt-1 text-sm text-zinc-200">{identity.profile.full_name || "Name not provided"}</dd></div>
          <div><dt className="text-xs text-zinc-500">Email</dt><dd className="mt-1 break-all text-sm text-zinc-200">{identity.user.email}</dd></div>
        </dl>
      </section>
      <section className="mt-6 rounded-xl border border-white/10 bg-zinc-900/60 p-6">
        <h2 className="text-sm font-semibold text-zinc-200">Active memberships</h2>
        <ul className="mt-4 space-y-3">
          {identity.memberships.map((membership, index) => (
            <li key={`${membership.roleCode}-${membership.institutionId ?? "platform"}-${membership.departmentId ?? "all"}-${index}`} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3 last:border-0 last:pb-0">
              <span className="text-sm text-zinc-300">{membership.roleCode.replaceAll("_", " ")}</span>
              <span className="text-xs text-zinc-500">{membership.departmentId ? "Department scoped" : membership.institutionId ? "Institution scoped" : "Platform scoped"}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-8 text-xs leading-5 text-zinc-600">This page confirms your authentication and active membership. Open the academic workspace to manage resources permitted by your role.</p>
    </main>
  );
}
