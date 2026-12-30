import Link from "next/link";

const navigation = [{ href: "/", label: "Overview" }];

function NavigationLinks() {
  return navigation.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      className="rounded-lg px-3 py-2 text-sm text-zinc-400 transition-colors hover:bg-white/[0.05] hover:text-zinc-100"
    >
      {item.label}
    </Link>
  ));
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-orange-500 px-4 py-2 text-zinc-950 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <header className="border-b border-white/10 bg-zinc-950/70 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-[90rem] items-center justify-between gap-6 px-5 sm:px-8">
          <Link href="/" className="flex items-center gap-3" aria-label="SEAAS home">
            <span className="grid h-9 w-9 place-items-center rounded-lg border border-orange-500/30 bg-orange-500/10 text-sm font-bold text-orange-400">S</span>
            <span className="text-sm font-semibold tracking-[0.16em] text-zinc-100">SEAAS</span>
          </Link>
          <nav aria-label="Mobile navigation" className="flex items-center gap-2 lg:hidden">
            <NavigationLinks />
          </nav>
          <span className="hidden rounded-full border border-white/10 px-3 py-1 text-[11px] text-zinc-500 sm:inline-flex">Foundation build</span>
        </div>
      </header>
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-[90rem]">
        <aside className="hidden w-60 shrink-0 border-r border-white/10 px-5 py-8 lg:block" aria-label="Application sidebar">
          <p className="mb-4 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-600">Workspace</p>
          <nav aria-label="Sidebar navigation" className="grid gap-1">
            <NavigationLinks />
          </nav>
        </aside>
        <div id="main-content" className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
