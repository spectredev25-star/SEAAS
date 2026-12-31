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
  institutionStudentsManage: "institution.students.manage",
  institutionCoursesManage: "institution.courses.manage",
  institutionAcademicSessionsManage: "institution.academic_sessions.manage",
  institutionLecturersAssign: "institution.lecturers.assign",
  departmentStudentsManage: "department.students.manage",
  departmentCoursesManage: "department.courses.manage",
  departmentLecturersAssign: "department.lecturers.assign",
  departmentAcademicRecordsRead: "department.academic_records.read",
  departmentAcademicConfigurationManage: "department.academic_configuration.manage",
  departmentLecturerAssignmentsManage: "department.lecturer_assignments.manage",
  departmentExaminationsOversee: "department.examinations.oversee",
  departmentExceptionsManage: "department.exceptions.manage",
  departmentReportsRead: "department.reports.read",
  departmentMembershipsManage: "department.memberships.manage",
  institutionStudentImportManage: "institution.student_import.manage",
  departmentStudentImportManage: "department.student_import.manage",
  institutionRegistrationImportManage: "institution.registration_import.manage",
  departmentRegistrationImportManage: "department.registration_import.manage",
  departmentCourseRegistrationsRead: "department.course_registrations.read",
  departmentCourseRegistrationsManage: "department.course_registrations.manage",
  departmentImportHistoryRead: "department.import_history.read",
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
  // Resource-specific permission families cannot be granted from department membership alone.
  // They remain unavailable until course/examination assignments exist.
  if (["course.", "examination.", "assessment.", "student."].some((prefix) => permission.startsWith(prefix))) return false;
  if (permission.startsWith("department.") && !scope.departmentId) return false;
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
        permission.startsWith("institution.") &&
        membership.departmentId === null && membership.institutionId === scope.institutionId;
      if (!sameDepartment && !institutionWideAdmin) return false;
    }
    return true;
  });
}
