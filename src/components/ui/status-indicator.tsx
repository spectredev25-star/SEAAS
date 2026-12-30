type StatusTone = "neutral" | "success" | "warning" | "progress";
const tones: Record<StatusTone, string> = { neutral: "bg-zinc-500", success: "bg-emerald-400", warning: "bg-amber-400", progress: "bg-orange-400" };
export function StatusIndicator({ label, tone = "neutral" }: { label: string; tone?: StatusTone }) {
  return <span className="inline-flex items-center gap-2 text-xs text-zinc-400"><span className={`h-1.5 w-1.5 rounded-full ${tones[tone]}`} aria-hidden="true" />{label}</span>;
}
