"use client";

import { useState, type FormEvent } from "react";

export function InvitationForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    setError(false);
    try {
      const response = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email }),
      });
      const result: { message?: string; error?: string } = await response.json();
      if (!response.ok) {
        setError(true);
        setMessage(result.error ?? "The invitation could not be sent.");
        return;
      }
      setEmail("");
      setMessage(result.message ?? "Invitation sent.");
    } catch {
      setError(true);
      setMessage("The invitation service could not be reached. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="invite-email" className="block text-sm font-medium text-zinc-300">Recipient email address</label>
        <input
          id="invite-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="mt-2 w-full rounded-lg border border-white/10 bg-zinc-950 px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
          placeholder="person@institution.edu"
        />
      </div>
      <button
        type="submit"
        disabled={pending || !email.trim()}
        className="w-full rounded-lg bg-orange-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Sending invitation…" : "Send invitation"}
      </button>
      {message ? <p role="status" aria-live="polite" className={`text-sm ${error ? "text-red-300" : "text-emerald-300"}`}>{message}</p> : null}
    </form>
  );
}
