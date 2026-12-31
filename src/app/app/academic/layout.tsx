import Link from "next/link";
import type { ReactNode } from "react";
import { requireAppIdentity } from "@/lib/auth/server";

const links = [
  ["Overview", "/app/academic"],
  ["Institutions", "/app/academic/institutions"],
  ["Departments", "/app/academic/departments"],
  ["Academic sessions", "/app/academic/sessions"],
  ["Semesters", "/app/academic/semesters"],
  ["Courses", "/app/academic/courses"],
  ["Students", "/app/academic/students"],
  ["Course registrations", "/app/academic/registrations"],
  ["Imports", "/app/academic/imports"],
  ["Lecturer assignments", "/app/academic/lecturers"],
] as const;

export default async function AcademicLayout({ children }: Readonly<{ children: ReactNode }>) {
  await requireAppIdentity();
  return (
    <div className="min-h-screen">
      <div className="border-b border-white/10 bg-zinc-950/80 px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-4">
          <Link href="/app/academic" className="text-sm font-semibold tracking-[0.16em] text-zinc-100">SEAAS <span className="ml-2 text-xs font-normal tracking-normal text-zinc-500">Academic workspace</span></Link>
          <Link href="/app" className="text-xs text-zinc-400 hover:text-zinc-100">Account</Link>
        </div>
      </div>
      <div className="mx-auto flex max-w-[90rem]">
        <aside className="hidden min-h-[calc(100vh-3.5rem)] w-64 shrink-0 border-r border-white/10 px-4 py-7 lg:block">
          <p className="mb-4 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-600">Workspace</p>
          <nav className="grid gap-1">
            {links.map(([label, href]) => <Link key={href} href={href} className="rounded-lg px-3 py-2.5 text-sm text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100">{label}</Link>)}
          </nav>
        </aside>
        <div className="min-w-0 flex-1">
          <nav aria-label="Academic sections" className="flex gap-2 overflow-x-auto border-b border-white/10 px-4 py-3 lg:hidden">
            {links.map(([label, href]) => <Link key={href} href={href} className="shrink-0 rounded-md border border-white/10 px-3 py-2 text-xs text-zinc-400">{label}</Link>)}
          </nav>
          <main className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-7 sm:px-7 sm:py-9">{children}</main>
        </div>
      </div>
    </div>
  );
}
