import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  authorizePermission: vi.fn(),
  inviteUserByEmail: vi.fn(),
  createAdminClient: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ authorizePermission: mocks.authorizePermission }));
vi.mock("@/lib/auth/permissions", () => ({
  PERMISSIONS: {
    platformInstitutionAdminsManage: "platform.institution_admins.manage",
    institutionDepartmentAdminsManage: "institution.department_admins.manage",
  },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: mocks.createAdminClient,
}));

import { POST } from "./route";

function request(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("https://seaas.vercel.app/api/admin/invitations", {
    method: "POST",
    headers: {
      origin: "https://seaas.vercel.app",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/invitations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.APP_URL = "https://seaas.vercel.app";
    process.env.NODE_ENV = "production";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.supabase.co";
    process.env.SUPABASE_SECRET_KEY = "sb_secret_test_only";
    mocks.authorizePermission
      .mockResolvedValueOnce({ ok: false, reason: "forbidden" })
      .mockResolvedValueOnce({ ok: true, identity: { status: "active" } });
    mocks.inviteUserByEmail.mockResolvedValue({ data: { user: { id: "new-user" } }, error: null });
    mocks.createAdminClient.mockReturnValue({
      auth: { admin: { inviteUserByEmail: mocks.inviteUserByEmail } },
    });
  });

  it("sends an invite through the server-only Admin API with the exact application callback", async () => {
    const response = await POST(request({ email: " Person@Example.com " }));
    expect(response.status).toBe(200);
    expect(mocks.inviteUserByEmail).toHaveBeenCalledWith("person@example.com", {
      redirectTo: "https://seaas.vercel.app/auth/invite/callback?next=%2Faccept-invite",
    });
  });

  it("rejects cross-origin requests before authorization or Admin API use", async () => {
    const response = await POST(request({ email: "person@example.com" }, { origin: "https://attacker.example" }));
    expect(response.status).toBe(403);
    expect(mocks.authorizePermission).not.toHaveBeenCalled();
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("rejects invalid email input", async () => {
    const response = await POST(request({ email: "not-an-email" }));
    expect(response.status).toBe(400);
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("does not invoke the Admin API for unauthorised users", async () => {
    mocks.authorizePermission.mockReset().mockResolvedValue({ ok: false, reason: "forbidden" });
    const response = await POST(request({ email: "person@example.com" }));
    expect(response.status).toBe(403);
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("fails closed when the server secret is missing", async () => {
    delete process.env.SUPABASE_SECRET_KEY;
    const response = await POST(request({ email: "person@example.com" }));
    expect(response.status).toBe(503);
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });
});
