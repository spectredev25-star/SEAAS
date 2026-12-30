import Link from "next/link";

const navigation = [{ href: "/", label: "Overview" }];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <a href="#main-content" className="sr-only z-50 rounded-md bg-orange-500 px-4 py-2 text-zinc-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <header className="border-b border-white/10 bg-zinc-950/70 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3" aria-label="SEAAS home"><span className="grid h-9 w-9 place-items-center rounded-lg border border-orange-500/30 bg-orange-500/10 text-sm font-bold text-orange-400">S</span><span className="text-sm font-semibold tracking-[0.16em] text-zinc-100">SEAAS</span></Link>
          <nav aria-label="Main navigation" className="flex items-center gap-5">{navigation.map((item) => <Link key={item.href} href={item.href} className="text-sm text-zinc-400 transition-colors hover:text-zinc-100">{item.label}</Link>)}<span className="hidden rounded-full border border-white/10 px-3 py-1 text-[11px] text-zinc-500 sm:inline-flex">Foundation build</span></nav>
        </div>
      </header>
      <div id="main-content">{children}</div>
    </div>
  );
}
