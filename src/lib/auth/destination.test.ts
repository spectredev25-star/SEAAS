import { describe, expect, it } from "vitest";
import { resolveWorkspaceDestination } from "./destination";
import { PERMISSIONS } from "./permissions";
import type { AppIdentity } from "./server";

const user = { id: "user-1", email: "user@example.test" } as AppIdentity extends { status: "active"; user: infer U } ? U : never;
function active(roleCode: "platform_admin" | "institution_admin" | "department_admin" | "course_coordinator" | "lecturer" | "student"): AppIdentity {
  return { status: "active", user, profile: { id: "user-1", full_name: "", email: "user@example.test", account_status: "active" }, memberships: [{ roleCode, institutionId: "institution-1", departmentId: roleCode === "institution_admin" ? null : "department-1", permissions: roleCode === "institution_admin" ? [PERMISSIONS.institutionDepartmentsManage] : roleCode === "department_admin" ? [PERMISSIONS.departmentAcademicConfigurationManage] : [] }] };
}

describe("resolveWorkspaceDestination", () => {
  it("sends unauthenticated and unverified users to safe guidance", () => {
    expect(resolveWorkspaceDestination({ status: "unauthenticated" })).toBe("/login");
    expect(resolveWorkspaceDestination({ status: "unverified", user } as AppIdentity)).toBe("/auth/verification-required");
  });
  it("keeps verified users without active membership pending", () => {
    expect(resolveWorkspaceDestination({ status: "pending", user, profile: null })).toBe("/pending");
  });
  it("sends institution and department administrators to the academic workspace", () => {
    expect(resolveWorkspaceDestination(active("institution_admin"))).toBe("/app/academic");
    expect(resolveWorkspaceDestination(active("department_admin"))).toBe("/app/academic");
  });
  it("does not send lecturers, coordinators, students or platform admins into academic administration", () => {
    for (const role of ["lecturer", "course_coordinator", "student", "platform_admin"] as const) {
      expect(resolveWorkspaceDestination(active(role))).toBe("/app");
    }
  });
  it("fails closed when identity data is unavailable", () => {
    expect(resolveWorkspaceDestination({ status: "unavailable" })).toBe("/auth/unavailable");
  });
});
