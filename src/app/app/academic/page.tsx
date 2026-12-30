import Link from "next/link";
import { requireAppIdentity } from "@/lib/auth/server";
import { AcademicHeading, AcademicPanel } from "@/components/academic/academic-ui";

const sections = [
  ["Institutions", "Institution directory and registration.", "/app/academic/institutions"],
  ["Departments", "Department structure and status.", "/app/academic/departments"],
  ["Academic sessions", "Institution-specific academic calendars.", "/app/academic/sessions"],
  ["Semesters", "Semesters within each academic session.", "/app/academic/semesters"],
  ["Courses", "Department course catalogue.", "/app/academic/courses"],
  ["Students", "Institutional student records and profiles.", "/app/academic/students"],
  ["Lecturer assignments", "Course and semester lecturer assignments.", "/app/academic/lecturers"],
] as const;

export default async function AcademicOverview() {
  await requireAppIdentity();
  return <>
    <AcademicHeading title="Academic workspace" description="Manage institutional academic structures, course catalogues, student records and lecturer assignments." />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {sections.map(([title, description, href]) => <Link key={href} href={href} className="group rounded-xl border border-white/10 bg-zinc-900/60 p-5 transition hover:border-orange-500/40 hover:bg-zinc-900">
        <p className="text-base font-semibold text-zinc-100 group-hover:text-orange-300">{title}</p>
        <p className="mt-2 text-sm leading-6 text-zinc-500">{description}</p>
        <span className="mt-5 inline-flex text-xs font-semibold text-orange-400">Open workspace →</span>
      </Link>)}
    </div>
    <AcademicPanel title="Build 03 scope" description="Academic administration only. No course registration, examination creation, attendance, grading, imports or student portal is enabled.">
      <p className="text-sm leading-6 text-zinc-400">All records are protected by institution and department scope checks in PostgreSQL. Student photographs are stored in a private bucket and served through short-lived signed URLs.</p>
    </AcademicPanel>
  </>;
}
