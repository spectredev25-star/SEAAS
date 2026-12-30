import type { HTMLAttributes } from "react";

export function Card({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={["rounded-2xl border border-white/10 bg-zinc-900/70 p-6 shadow-[0_18px_60px_rgba(0,0,0,0.16)]", className].join(" ")} {...props}>{children}</div>;
}
