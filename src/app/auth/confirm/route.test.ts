import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  verifyOtp: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

import { GET } from "./route";

describe("email token confirmation route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.APP_URL = "https://seaas.example.test";
    mocks.createClient.mockResolvedValue({ auth: { verifyOtp: mocks.verifyOtp } });
    mocks.verifyOtp.mockResolvedValue({ error: null });
  });

  it("verifies recovery tokens and ignores caller-supplied redirect URLs", async () => {
    const request = new NextRequest(
      "https://attacker.example/auth/confirm?token_hash=one-time-secret&type=recovery&next=https%3A%2F%2Fevil.example",
    );
    const response = await GET(request);
    expect(mocks.verifyOtp).toHaveBeenCalledWith({ token_hash: "one-time-secret", type: "recovery" });
    expect(response.headers.get("location")).toBe("https://seaas.example.test/reset-password");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("sends invitation tokens only to the verified feedback page", async () => {
    const request = new NextRequest(
      "https://seaas.example.test/auth/confirm?token_hash=invite-secret&type=invite",
    );
    const response = await GET(request);
    expect(response.headers.get("location")).toBe("https://seaas.example.test/accept-invite");
  });

  it("rejects unsupported token types without calling Supabase Auth", async () => {
    const request = new NextRequest(
      "https://seaas.example.test/auth/confirm?token_hash=secret&type=magiclink",
    );
    const response = await GET(request);
    expect(response.headers.get("location")).toBe("https://seaas.example.test/auth/error?reason=verification");
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("returns a generic error when Supabase rejects a token", async () => {
    mocks.verifyOtp.mockResolvedValue({ error: { message: "Token expired" } });
    const request = new NextRequest(
      "https://seaas.example.test/auth/confirm?token_hash=expired&type=recovery",
    );
    const response = await GET(request);
    expect(response.headers.get("location")).toBe("https://seaas.example.test/auth/error?reason=recovery");
  });
});
