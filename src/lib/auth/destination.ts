import type { AppIdentity } from "./server";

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
      const hasAcademicAdministration = identity.memberships.some(
        (membership) => membership.roleCode === "institution_admin" || membership.roleCode === "department_admin",
      );
      return hasAcademicAdministration ? "/app/academic" : "/app";
    }
  }
}
