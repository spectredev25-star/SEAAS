import Link from "next/link";

export default function NotFound() {
  return <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-4 px-6"><p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">404 · Not found</p><h1 className="text-3xl font-semibold">This page does not exist.</h1><p className="text-sm text-zinc-400">The requested SEAAS page could not be found.</p><Link className="text-sm font-semibold text-orange-400 hover:text-orange-300" href="/">Return to SEAAS</Link></main>;
}
