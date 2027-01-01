import "server-only";

import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import {
  canAccessPermission,
  PERMISSIONS,
  type MembershipGrant,
  type PermissionCode,
  type PermissionScope,
  type RoleCode,
} from "./permissions";

type ProfileSummary = Pick<Tables<"profiles">, "id" | "full_name" | "email" | "account_status">;

export type ActiveAppIdentity = {
  status: "active";
  user: User;
  profile: ProfileSummary;
  memberships: MembershipGrant[];
};

export type AppIdentity =
  | { status: "unauthenticated" }
  | { status: "unverified"; user: User }
  | { status: "pending"; user: User; profile: ProfileSummary | null }
  | { status: "unavailable" }
  | ActiveAppIdentity;

export type AuthorizationResult =
  | { ok: true; identity: ActiveAppIdentity }
  | { ok: false; reason: "unauthenticated" | "pending" | "forbidden" | "unavailable" };

export async function getAppIdentity(): Promise<AppIdentity> {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;
  if (userError || !user) return { status: "unauthenticated" };
  if (!user.email_confirmed_at) return { status: "unverified", user };

  const profileResult = await supabase.from("profiles")
    .select("id, full_name, email, account_status").eq("id", user.id).maybeSingle();
  if (profileResult.error) return { status: "unavailable" };
  const profile = profileResult.data;
  if (!profile || profile.account_status !== "active") return { status: "pending", user, profile };

  const membershipResult = await supabase.from("user_memberships")
    .select("institution_id, department_id, role_id")
    .eq("user_id", user.id).eq("membership_status", "active");
  if (membershipResult.error) return { status: "unavailable" };
  if (membershipResult.data.length === 0) return { status: "pending", user, profile };

  const roleIds = [...new Set(membershipResult.data.map((membership) => membership.role_id))];
  const [rolesResult, permissionResult] = await Promise.all([
    supabase.from("roles").select("id, code").in("id", roleIds),
    supabase.from("role_permissions").select("role_id, permissions!inner(code)").in("role_id", roleIds),
  ]);
  if (rolesResult.error || permissionResult.error) return { status: "unavailable" };

  const rolesById = new Map((rolesResult.data ?? []).map((role) => [role.id, role.code as RoleCode]));
  const permissionsByRole = new Map<string, Set<string>>();
  const permissionRows = permissionResult.data as unknown as Array<{
    role_id: string;
    permissions: { code: string } | null;
  }>;
  for (const row of permissionRows) {
    if (!row.permissions) continue;
    const current = permissionsByRole.get(row.role_id) ?? new Set<string>();
    current.add(row.permissions.code);
    permissionsByRole.set(row.role_id, current);
  }

  const memberships: MembershipGrant[] = membershipResult.data.flatMap((membership) => {
    const roleCode = rolesById.get(membership.role_id);
    if (!roleCode) return [];
    return [{
      roleCode,
      institutionId: membership.institution_id,
      departmentId: membership.department_id,
      permissions: [...(permissionsByRole.get(membership.role_id) ?? new Set<string>())],
    }];
  });

  if (memberships.length === 0) return { status: "unavailable" };
  return { status: "active", user, profile, memberships };
}

export async function authorizePermission(
  permission: PermissionCode,
  scope: PermissionScope = {},
): Promise<AuthorizationResult> {
  const identity = await getAppIdentity();
  if (identity.status === "unauthenticated" || identity.status === "unverified") return { ok: false, reason: "unauthenticated" };
  if (identity.status === "pending") return { ok: false, reason: "pending" };
  if (identity.status === "unavailable") return { ok: false, reason: "unavailable" };
  if (!canAccessPermission(identity.memberships, permission, scope)) return { ok: false, reason: "forbidden" };
  return { ok: true, identity };
}

export async function requireAppIdentity(): Promise<ActiveAppIdentity> {
  const identity = await getAppIdentity();
  if (identity.status === "unauthenticated" || identity.status === "unverified") redirect("/login");
  if (identity.status === "pending") redirect("/pending");
  if (identity.status === "unavailable") redirect("/auth/unavailable");
  return identity;
}

/** Academic administration is limited to institution and department administrators. */
export async function requireAcademicWorkspaceIdentity(): Promise<ActiveAppIdentity> {
  const identity = await requireAppIdentity();
  const allowed = identity.memberships.some((membership) =>
    (membership.roleCode === "institution_admin" && membership.permissions.includes(PERMISSIONS.institutionDepartmentsManage)) ||
    (membership.roleCode === "department_admin" && membership.permissions.includes(PERMISSIONS.departmentAcademicConfigurationManage))
  );
  if (!allowed) redirect("/unauthorized");
  return identity;
}

export async function requirePermission(
  permission: PermissionCode,
  scope: PermissionScope = {},
): Promise<ActiveAppIdentity> {
  const result = await authorizePermission(permission, scope);
  if (!result.ok) {
    if (result.reason === "unauthenticated") redirect("/login");
    if (result.reason === "pending") redirect("/pending");
    if (result.reason === "unavailable") redirect("/auth/unavailable");
    redirect("/unauthorized");
  }
  return result.identity;
}


export async function authorizeAssignedCoursePermission(
  permission: PermissionCode,
  courseId: string,
): Promise<AuthorizationResult> {
  const identity = await getAppIdentity();
  if (identity.status === "unauthenticated" || identity.status === "unverified") return { ok: false, reason: "unauthenticated" };
  if (identity.status === "pending") return { ok: false, reason: "pending" };
  if (identity.status === "unavailable") return { ok: false, reason: "unavailable" };
  if (!permission.startsWith("course.")) return { ok: false, reason: "forbidden" };

  const supabase = await createClient();
  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, institution_id, department_id")
    .eq("id", courseId)
    .maybeSingle();
  if (courseError) return { ok: false, reason: "unavailable" };
  if (!course) return { ok: false, reason: "forbidden" };

  const eligibleMembership = identity.memberships.some((membership) =>
    (membership.roleCode === "lecturer" || membership.roleCode === "course_coordinator") &&
    membership.institutionId === course.institution_id &&
    membership.departmentId === course.department_id &&
    membership.permissions.includes(permission)
  );
  if (!eligibleMembership) return { ok: false, reason: "forbidden" };

  const { data: assignment, error: assignmentError } = await supabase
    .from("lecturer_assignments")
    .select("id")
    .eq("course_id", course.id)
    .eq("lecturer_user_id", identity.user.id)
    .eq("assignment_status", "active")
    .limit(1)
    .maybeSingle();
  if (assignmentError) return { ok: false, reason: "unavailable" };
  if (!assignment) return { ok: false, reason: "forbidden" };
  return { ok: true, identity };
}

export async function requireAssignedCoursePermission(
  permission: PermissionCode,
  courseId: string,
): Promise<ActiveAppIdentity> {
  const result = await authorizeAssignedCoursePermission(permission, courseId);
  if (!result.ok) {
    if (result.reason === "unauthenticated") redirect("/login");
    if (result.reason === "pending") redirect("/pending");
    if (result.reason === "unavailable") redirect("/auth/unavailable");
    redirect("/unauthorized");
  }
  return result.identity;
}
