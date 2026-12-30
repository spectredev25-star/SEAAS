import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost";
type BaseProps = { children: ReactNode; variant?: ButtonVariant; className?: string };
type ButtonProps = BaseProps & (
  | (ButtonHTMLAttributes<HTMLButtonElement> & { href?: never; external?: never })
  | { href: string; external?: boolean; target?: string; rel?: string }
);

const variants: Record<ButtonVariant, string> = {
  primary: "bg-orange-500 text-zinc-950 hover:bg-orange-400 focus-visible:outline-orange-300",
  secondary: "border border-white/15 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.08]",
  ghost: "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
};

export function Button(props: ButtonProps) {
  const variant = props.variant ?? "primary";
  const className = [
    "inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2",
    "disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    props.className ?? ""
  ].join(" ");

  if ("href" in props && props.href) {
    const { href, external, target, rel, children } = props;
    if (external) {
      return <a href={href} target={target ?? "_blank"} rel={rel ?? "noopener noreferrer"} className={className}>{children}</a>;
    }
    return <Link href={href} className={className}>{children}</Link>;
  }

  const { children, variant: _variant, className: _className, ...buttonProps } = props;
  void _variant;
  void _className;
  return <button className={className} {...buttonProps}>{children}</button>;
}
