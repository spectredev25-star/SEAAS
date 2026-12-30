export default function AcademicLoading() {
  return (
    <div aria-busy="true" aria-label="Loading academic workspace" className="grid gap-6">
      <div className="grid gap-3 border-b border-white/10 pb-6">
        <div className="h-3 w-32 animate-pulse rounded bg-zinc-800" />
        <div className="h-8 w-64 animate-pulse rounded bg-zinc-800" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-zinc-900" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="h-36 animate-pulse rounded-xl border border-white/10 bg-zinc-900/70" />
        <div className="h-36 animate-pulse rounded-xl border border-white/10 bg-zinc-900/70" />
      </div>
      <div className="h-64 animate-pulse rounded-xl border border-white/10 bg-zinc-900/70" />
    </div>
  );
}
