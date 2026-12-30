import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusIndicator } from "@/components/ui/status-indicator";

export default function HomePage() {
  return (
    <AppShell>
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-5 py-10 sm:px-8 sm:py-14">
        <section className="grid gap-8 border-b border-white/10 pb-12 lg:grid-cols-[1.4fr_0.6fr] lg:items-end">
          <div className="max-w-3xl">
            <p className="mb-5 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-orange-400"><span className="h-2 w-2 rounded-full bg-orange-500" aria-hidden="true" />Examination integrity infrastructure</p>
            <h1 className="text-4xl font-semibold tracking-tight text-zinc-50 sm:text-6xl">Every examination.<span className="block text-zinc-400">Accounted for.</span></h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">SEAAS is being built to strengthen examination access, accountability, and assessment workflows across higher education.</p>
            <div className="mt-8 flex flex-wrap gap-3"><Button href="#foundation">Explore the foundation</Button><Button href="https://github.com/spectredev25-star/SEAAS" variant="secondary" external>View project repository</Button></div>
          </div>
          <Card className="max-w-md lg:justify-self-end">
            <div className="flex items-center justify-between gap-4"><span className="text-sm font-medium text-zinc-300">Platform foundation</span><StatusIndicator label="In development" tone="progress" /></div>
            <p className="mt-6 text-3xl font-semibold tracking-tight">Build 01</p>
            <p className="mt-2 text-sm leading-6 text-zinc-400">Project structure, design system, integration boundaries, and automated quality checks.</p>
            <div className="mt-6 h-px bg-white/10" /><p className="mt-4 text-xs uppercase tracking-[0.18em] text-zinc-500">Foundation before features</p>
          </Card>
        </section>
        <section id="foundation" className="grid gap-4 sm:grid-cols-3">
          <FoundationCard number="01" title="Access with accountability" description="A clear foundation for controlled examination workflows." />
          <FoundationCard number="02" title="Auditable by design" description="Architecture decisions will preserve traceability as capabilities are added." />
          <FoundationCard number="03" title="Security first" description="Server boundaries, typed integrations, and secure defaults from the start." />
        </section>
        <footer className="flex flex-col gap-2 border-t border-white/10 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between"><span>SEAAS · Smart Examination Access and Assessment System</span><span>Build 01 · Project foundation</span></footer>
      </main>
    </AppShell>
  );
}

function FoundationCard({ number, title, description }: { number: string; title: string; description: string }) {
  return <Card className="h-full"><p className="text-xs font-semibold tracking-[0.2em] text-orange-400">{number}</p><h2 className="mt-5 text-lg font-semibold text-zinc-100">{title}</h2><p className="mt-3 text-sm leading-6 text-zinc-400">{description}</p></Card>;
}
