import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  requestPasswordResetAction,
  signInAction,
  setInvitePasswordAction,
  signOutAction,
  updatePasswordAction,
  type AuthActionState,
} from "./actions";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getAppIdentity: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error("NEXT_REDIRECT:" + path);
  }),
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/auth/server", () => ({ getAppIdentity: mocks.getAppIdentity }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

const initialState: AuthActionState = { kind: "idle", message: "" };

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("authentication server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAppIdentity.mockResolvedValue({
      status: "active",
      user: { id: "test-user", email: "user@example.test" },
      profile: { id: "test-user", full_name: "", email: "user@example.test", account_status: "active" },
      memberships: [{ roleCode: "department_admin", institutionId: "institution-1", departmentId: "department-1", permissions: ["department.academic_configuration.manage"] }],
    });
    mocks.createClient.mockResolvedValue({
      auth: {
        signInWithPassword: mocks.signInWithPassword,
        resetPasswordForEmail: mocks.resetPasswordForEmail,
        getUser: mocks.getUser,
        updateUser: mocks.updateUser,
        signOut: mocks.signOut,
      },
    });
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "test-user", email_confirmed_at: "2026-12-30T00:00:00Z" } },
      error: null,
    });
    mocks.updateUser.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    process.env.APP_URL = "https://seaas.example.test";
  });

  it("signs in with valid credentials and preserves password whitespace", async () => {
    const data = form({ email: " USER@EXAMPLE.TEST ", password: "  correct horse battery staple  " });
    await expect(signInAction(initialState, data)).rejects.toThrow("NEXT_REDIRECT:/app/academic");
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({
      email: "user@example.test",
      password: "  correct horse battery staple  ",
    });
  });

  it("returns a generic error for invalid credentials", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const result = await signInAction(initialState, form({ email: "user@example.test", password: "incorrect" }));
    expect(result).toEqual({ kind: "error", message: "Unable to sign in with those details." });
  });

  it("does not disclose unverified-account state", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: "Email not confirmed" } });
    const result = await signInAction(initialState, form({ email: "user@example.test", password: "correct-password" }));
    expect(result.message).toBe("Unable to sign in with those details.");
  });

  it("returns an enumeration-resistant password recovery response", async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ error: { message: "User not found" } });
    const result = await requestPasswordResetAction(initialState, form({ email: "user@example.test" }));
    expect(result.kind).toBe("success");
    expect(result.message).toBe("If an eligible account exists, password recovery instructions will be sent.");
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("user@example.test", {
      redirectTo: "https://seaas.example.test/auth/confirm?next=%2Freset-password",
    });
  });

  it("rejects an expired or missing recovery session", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: "Auth session missing" } });
    const result = await updatePasswordAction(initialState, form({
      password: "a-long-secure-password",
      confirmPassword: "a-long-secure-password",
    }));
    expect(result.kind).toBe("error");
    expect(result.message).toMatch(/invalid or has expired/i);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("updates the password only for a verified recovery session", async () => {
    await expect(updatePasswordAction(initialState, form({
      password: "a-long-secure-password",
      confirmPassword: "a-long-secure-password",
    }))).rejects.toThrow("NEXT_REDIRECT:/app/academic");
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "a-long-secure-password" });
  });

  it("lets a verified invitee set an initial password and moves them to pending activation", async () => {
    mocks.getAppIdentity.mockResolvedValueOnce({ status: "pending", user: { id: "test-user", email: "user@example.test" }, profile: null });
    await expect(setInvitePasswordAction(initialState, form({
      password: "initial-invite-password",
      confirmPassword: "initial-invite-password",
    }))).rejects.toThrow("NEXT_REDIRECT:/pending");
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "initial-invite-password" });
  });

  it("does not allow an expired invitation session to set a password", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { message: "Auth session missing" } });
    const result = await setInvitePasswordAction(initialState, form({
      password: "initial-invite-password",
      confirmPassword: "initial-invite-password",
    }));
    expect(result.kind).toBe("error");
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("terminates the local session and redirects to login", async () => {
    await expect(signOutAction()).rejects.toThrow("NEXT_REDIRECT:/login");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});
