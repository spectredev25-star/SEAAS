"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("SEAAS root error boundary caught an error.", error.digest);
  }, [error]);

  return (
    <html lang="en">
      <body className="bg-zinc-950 text-zinc-100">
        <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center gap-5 px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">
            Application error
          </p>
          <h1 className="text-3xl font-semibold">SEAAS is temporarily unavailable.</h1>
          <p className="text-sm leading-6 text-zinc-400">
            Try again. Internal error details are not exposed to visitors.
          </p>
          <Button onClick={reset}>Try again</Button>
        </main>
      </body>
    </html>
  );
}
