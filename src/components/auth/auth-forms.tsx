"use client";

import Link from "next/link";
import { useActionState, useEffect } from "react";
import {
  requestPasswordResetAction,
  signInAction,
  setInvitePasswordAction,
  updatePasswordAction,
  type AuthActionState,
} from "@/lib/auth/actions";

const initialState: AuthActionState = { kind: "idle", message: "" };
const fieldClass = "mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20";
const labelClass = "text-sm font-medium text-zinc-300";

function ActionMessage({ state }: { state: AuthActionState }) {
  if (!state.message) return null;
  const color = state.kind === "error" ? "text-red-300" : "text-emerald-300";
  return <p role="status" aria-live="polite" className={`mt-4 text-sm ${color}`}>{state.message}</p>;
}

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, initialState);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label className={labelClass} htmlFor="email">Institutional email</label>
        <input className={fieldClass} id="email" name="email" type="email" autoComplete="username" required maxLength={254} />
      </div>
      <div>
        <div className="flex items-center justify-between gap-3">
          <label className={labelClass} htmlFor="password">Password</label>
          <Link className="text-xs text-orange-400 hover:text-orange-300" href="/forgot-password">Forgot password?</Link>
        </div>
        <input className={fieldClass} id="password" name="password" type="password" autoComplete="current-password" required maxLength={1024} />
      </div>
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in securely"}
      </button>
      <ActionMessage state={state} />
      <p className="text-center text-xs text-zinc-500">Accounts are provisioned by authorised institution personnel. Public registration is not available.</p>
    </form>
  );
}

export function PasswordResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, initialState);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label className={labelClass} htmlFor="email">Account email</label>
        <input className={fieldClass} id="email" name="email" type="email" autoComplete="email" required maxLength={254} />
      </div>
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:opacity-60" type="submit" disabled={pending}>
        {pending ? "Sending request…" : "Send recovery instructions"}
      </button>
      <ActionMessage state={state} />
      <Link href="/login" className="block text-center text-sm text-zinc-400 hover:text-zinc-200">Return to sign in</Link>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, initialState);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label className={labelClass} htmlFor="password">New password</label>
        <input className={fieldClass} id="password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </div>
      <div>
        <label className={labelClass} htmlFor="confirmPassword">Confirm new password</label>
        <input className={fieldClass} id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </div>
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:opacity-60" type="submit" disabled={pending}>
        {pending ? "Updating password…" : "Set new password"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}


export function AcceptInviteForm() {
  const [state, action, pending] = useActionState(setInvitePasswordAction, initialState);
  useEffect(() => {
    window.sessionStorage.removeItem("seaas:verified-invitation-session");
  }, []);
  return (
    <form action={action} className="space-y-5">
      <div>
        <label className={labelClass} htmlFor="password">Create password</label>
        <input className={fieldClass} id="password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </div>
      <div>
        <label className={labelClass} htmlFor="confirmPassword">Confirm password</label>
        <input className={fieldClass} id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
      </div>
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:opacity-60" type="submit" disabled={pending}>
        {pending ? "Setting password…" : "Set password and continue"}
      </button>
      <ActionMessage state={state} />
    </form>
  );
}
