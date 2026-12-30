"use client";

export default function AcademicError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="rounded-xl border border-red-500/20 bg-zinc-900 p-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-300">Academic workspace unavailable</p>
      <h2 className="mt-2 text-lg font-semibold text-zinc-100">We could not load this section.</h2>
      <p className="mt-2 text-sm text-zinc-400">The request failed. No database details or student information are shown here.</p>
      <button type="button" onClick={reset} className="mt-5 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-orange-400">Try again</button>
    </section>
  );
}
