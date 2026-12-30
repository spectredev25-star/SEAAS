import Link from "next/link";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export type AcademicRow = {
  id: string;
  title: string;
  subtitle: string;
  meta?: string;
  status?: string;
  href?: string;
};

export function AcademicHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">Academic management</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">{description}</p>
      </div>
      {action}
    </header>
  );
}

export function AcademicNotice({ saved, error }: { saved?: string; error?: string }) {
  if (!saved && !error) return null;
  const message = saved === "template" ? "Reusable mapping template saved for this department and import type." :
    saved === "registration" ? "Manual course registration created." :
    saved === "status" ? "Registration status updated and recorded in the audit trail." :
    saved ? "Changes saved successfully." :
    error === "duplicate" ? "A registration with this student, course, session and semester already exists." :
    error === "duplicate-file" ? "This exact file has already been imported in this department." :
    error === "invalid" ? "Some fields are invalid or violate an academic relationship." :
    error === "photo" ? "The image could not be uploaded. Use JPEG, PNG or WebP up to 5 MB." :
    error === "forbidden" ? "You are not authorised to perform that operation." :
    error === "file" ? "The file is invalid. Upload a UTF-8 CSV or a valid .xlsx workbook up to 10 MiB." :
    error === "upload" ? "The private file upload failed. The batch was closed without processing." :
    error === "staging" ? "The import rows could not be staged completely. The batch was closed." :
    error === "mapping" ? "Choose a valid source column for every required field; do not map one column to multiple fields." :
    error === "template" ? "The mapping template could not be saved. Check the name and required column mappings." :
    error === "validation" ? "Server-side validation could not finish. No records were written." :
    error === "approval" ? "The approval decision could not be recorded." :
    error === "commit" ? "The approved batch could not be committed. The database transaction was rolled back." :
    error === "no-valid-rows" ? "No rows passed validation. This batch cannot be approved." :
    error === "save" ? "The database rejected the requested change. Check the scope and record state." :
    "The operation could not be completed. Please verify the record and try again.";
  return <p role="status" className="rounded-lg border border-white/10 bg-zinc-900 px-4 py-3 text-sm text-zinc-300">{message}</p>;
}

export function AcademicPanel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-white/10 bg-zinc-900/70 p-4 sm:p-6">
      <div className="mb-5">
        <h2 className="text-base font-semibold text-zinc-100">{title}</h2>
        {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function AcademicField({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return <label className={"grid gap-2 text-sm font-medium text-zinc-200 " + className}>{label}{children}</label>;
}

export function AcademicInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={"min-h-11 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none disabled:opacity-50 " + className} />;
}

export function AcademicSelect({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={"min-h-11 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-orange-500 focus:outline-none " + className}>{children}</select>;
}

export function AcademicSubmit({ children = "Save changes" }: { children?: ReactNode }) {
  return <button type="submit" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-300">{children}</button>;
}

export function AcademicRows({ rows, empty = "No records found." }: { rows: AcademicRow[]; empty?: string }) {
  if (rows.length === 0) return <p className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center text-sm text-zinc-500">{empty}</p>;
  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border border-white/10 md:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-white/[0.03] text-xs uppercase tracking-wide text-zinc-500">
            <tr><th className="px-4 py-3 font-medium">Record</th><th className="px-4 py-3 font-medium">Details</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium"> </th></tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rows.map((row) => <tr key={row.id}>
              <td className="px-4 py-3 font-medium text-zinc-200">{row.title}</td>
              <td className="px-4 py-3 text-zinc-400">{row.subtitle}{row.meta ? <span className="mt-1 block text-xs text-zinc-600">{row.meta}</span> : null}</td>
              <td className="px-4 py-3"><Status value={row.status} /></td>
              <td className="px-4 py-3 text-right">{row.href ? <Link className="text-xs font-semibold text-orange-400 hover:text-orange-300" href={row.href}>Open</Link> : null}</td>
            </tr>)}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:hidden">
        {rows.map((row) => <article key={row.id} className="rounded-lg border border-white/10 bg-zinc-950/60 p-4">
          <div className="flex items-start justify-between gap-3"><h3 className="font-medium text-zinc-100">{row.title}</h3><Status value={row.status} /></div>
          <p className="mt-2 text-sm text-zinc-400">{row.subtitle}</p>
          {row.meta ? <p className="mt-1 text-xs text-zinc-600">{row.meta}</p> : null}
          {row.href ? <Link className="mt-3 inline-flex text-sm font-semibold text-orange-400" href={row.href}>View details</Link> : null}
        </article>)}
      </div>
    </>
  );
}

function Status({ value }: { value?: string }) {
  if (!value) return <span className="text-xs text-zinc-600">—</span>;
  const tone = value === "active" ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300" :
    value === "suspended" || value === "withdrawn" ? "border-red-500/20 bg-red-500/10 text-red-300" :
    "border-white/10 bg-white/[0.04] text-zinc-400";
  return <span className={"inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize " + tone}>{value.replaceAll("_", " ")}</span>;
}
