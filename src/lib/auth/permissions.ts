export const PERMISSIONS = {
  platformInstitutionRead: "platform.institutions.read",
  platformInstitutionManage: "platform.institutions.manage",
  platformConfigurationManage: "platform.configuration.manage",
  platformInstitutionAdminsManage: "platform.institution_admins.manage",
  platformOperationsRead: "platform.operations.read",
  institutionDepartmentsManage: "institution.departments.manage",
  institutionConfigurationRead: "institution.configuration.read",
  institutionConfigurationManage: "institution.configuration.manage",
  institutionDepartmentAdminsManage: "institution.department_admins.manage",
  departmentAcademicConfigurationManage: "department.academic_configuration.manage",
  departmentLecturerAssignmentsManage: "department.lecturer_assignments.manage",
  departmentExaminationsOversee: "department.examinations.oversee",
  departmentExceptionsManage: "department.exceptions.manage",
  departmentReportsRead: "department.reports.read",
  departmentMembershipsManage: "department.memberships.manage",
  courseAssessmentConfigure: "course.assessment.configure",
  courseLecturersAssign: "course.lecturers.assign",
  courseAssessmentProgressRead: "course.assessment.progress.read",
  courseResultsModerate: "course.results.moderate",
  courseResultsApprove: "course.results.approve",
  courseExaminationsAccess: "course.examinations.access",
  examinationIdentityVerify: "examination.identity.verify",
  examinationAttendanceRecord: "examination.attendance.record",
  examinationScriptsTrack: "examination.scripts.track",
  assessmentScoresEnter: "assessment.scores.enter",
  studentPortalAccess: "student.portal.access",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export const ROLE_CODES = ["platform_admin", "institution_admin", "department_admin", "course_coordinator", "lecturer", "student"] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export interface MembershipGrant {
  roleCode: RoleCode;
  institutionId: string | null;
  departmentId: string | null;
  permissions: readonly string[];
}
export interface PermissionScope {
  institutionId?: string;
  departmentId?: string;
}

export function canAccessPermission(
  memberships: readonly MembershipGrant[],
  permission: PermissionCode,
  scope: PermissionScope = {},
): boolean {
  // Department identifiers must always be paired with their institution scope.
  if (scope.departmentId && !scope.institutionId) return false;

  return memberships.some((membership) => {
    if (!membership.permissions.includes(permission)) return false;
    if (scope.institutionId) {
      const sameInstitution = membership.institutionId === scope.institutionId;
      const platformDirectoryRead = membership.roleCode === "platform_admin" &&
        membership.institutionId === null && permission === PERMISSIONS.platformInstitutionRead;
      if (!sameInstitution && !platformDirectoryRead) return false;
    }
    if (scope.departmentId) {
      const sameDepartment = membership.departmentId === scope.departmentId;
      const institutionWideAdmin = membership.roleCode === "institution_admin" &&
        membership.departmentId === null && membership.institutionId === scope.institutionId;
      if (!sameDepartment && !institutionWideAdmin) return false;
    }
    return true;
  });
}
