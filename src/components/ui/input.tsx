import type { InputHTMLAttributes } from "react";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  hint?: string;
};

export function Input({ id, label, hint, className = "", ...props }: InputProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium text-zinc-200">{label}</label>
      <input
        id={id}
        aria-describedby={hintId}
        className={[
          "min-h-11 w-full rounded-lg border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100",
          "placeholder:text-zinc-600 focus:border-orange-500 focus:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        ].join(" ")}
        {...props}
      />
      {hint && <p id={hintId} className="text-xs leading-5 text-zinc-500">{hint}</p>}
    </div>
  );
}
