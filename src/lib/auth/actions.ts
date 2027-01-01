"use server";

import { redirect } from "next/navigation";
import { getCanonicalAppOrigin } from "@/lib/auth/origin";
import { createClient } from "@/lib/supabase/server";
import { getAppIdentity } from "@/lib/auth/server";
import { resolveWorkspaceDestination } from "@/lib/auth/destination";

export type AuthActionState = { kind: "idle" | "error" | "success"; message: string };
function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}
function readRawString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}
function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

export async function signInAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();
  const password = readRawString(formData, "password");
  if (!validEmail(email) || password.length === 0 || password.length > 1024) {
    return { kind: "error", message: "Enter a valid email address and password." };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { kind: "error", message: "Unable to sign in with those details." };
  const identity = await getAppIdentity();
  redirect(resolveWorkspaceDestination(identity));
}

export async function requestPasswordResetAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readString(formData, "email").toLowerCase();
  const genericResponse = {
    kind: "success" as const,
    message: "If an eligible account exists, password recovery instructions will be sent.",
  };
  if (!validEmail(email)) return genericResponse;

  const appOrigin = getCanonicalAppOrigin();
  if (!appOrigin) return { kind: "error", message: "Password recovery is temporarily unavailable." };
  const callback = new URL("/auth/confirm", appOrigin);
  callback.searchParams.set("next", "/reset-password");
  const redirectTo = callback.toString();

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  return genericResponse;
}

export async function updatePasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readRawString(formData, "password");
  const confirmation = readRawString(formData, "confirmPassword");
  if (password.length < 12 || password.length > 128) return { kind: "error", message: "Use a password between 12 and 128 characters." };
  if (password !== confirmation) return { kind: "error", message: "The passwords do not match." };

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.email_confirmed_at) {
    return { kind: "error", message: "This recovery link is invalid or has expired. Request a new one." };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { kind: "error", message: "The password could not be updated. Request a new recovery link." };
  const identity = await getAppIdentity();
  redirect(resolveWorkspaceDestination(identity));
}

export async function setInvitePasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = readRawString(formData, "password");
  const confirmation = readRawString(formData, "confirmPassword");
  if (password.length < 12 || password.length > 128) {
    return { kind: "error", message: "Use a password between 12 and 128 characters." };
  }
  if (password !== confirmation) return { kind: "error", message: "The passwords do not match." };

  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user?.email_confirmed_at) {
    return { kind: "error", message: "This invitation is invalid or has expired. Ask your institution for a new invitation." };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { kind: "error", message: "The password could not be set. Ask your institution for a new invitation." };
  const identity = await getAppIdentity();
  redirect(resolveWorkspaceDestination(identity));
}

export async function signOutAction(): Promise<never> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
