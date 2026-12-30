import Link from "next/link";
import type { ReactNode } from "react";

export function AuthPanel({
  eyebrow = "Secure access",
  title,
  description,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-zinc-950 px-5 py-12 text-zinc-100">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.12),transparent_48%)]" />
      <div className="relative w-full max-w-md">
        <Link href="/" className="mb-8 inline-flex items-center gap-3" aria-label="SEAAS home">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-orange-500/30 bg-orange-500/10 font-bold text-orange-400">S</span>
          <span className="text-sm font-semibold tracking-[0.2em]">SEAAS</span>
        </Link>
        <section className="rounded-2xl border border-white/10 bg-zinc-900/90 p-6 shadow-2xl shadow-black/30 sm:p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-orange-400">{eyebrow}</p>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-3 text-sm leading-6 text-zinc-400">{description}</p>
          <div className="mt-8">{children}</div>
          {footer ? <div className="mt-6 border-t border-white/10 pt-5 text-sm text-zinc-400">{footer}</div> : null}
        </section>
        <p className="mt-6 text-center text-xs text-zinc-600">Smart Examination Access and Assessment System</p>
      </div>
    </main>
  );
}
