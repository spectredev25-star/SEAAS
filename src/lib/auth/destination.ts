import type { AppIdentity } from "./server";
import { PERMISSIONS } from "./permissions";

/** Resolve the first page from server-verified identity and membership data. */
export function resolveWorkspaceDestination(identity: AppIdentity): string {
  switch (identity.status) {
    case "unauthenticated":
      return "/login";
    case "unverified":
      return "/auth/verification-required";
    case "pending":
      return "/pending";
    case "unavailable":
      return "/auth/unavailable";
    case "active": {
      const hasAcademicAdministration = identity.memberships.some((membership) =>
        (membership.roleCode === "institution_admin" && membership.permissions.includes(PERMISSIONS.institutionDepartmentsManage)) ||
        (membership.roleCode === "department_admin" && membership.permissions.includes(PERMISSIONS.departmentAcademicConfigurationManage))
      );
      return hasAcademicAdministration ? "/app/academic" : "/app";
    }
  }
}
