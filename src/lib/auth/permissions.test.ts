import { describe, expect, it } from "vitest";
import { canAccessPermission, PERMISSIONS, type MembershipGrant } from "./permissions";

const lecturer: MembershipGrant = {
  roleCode: "lecturer",
  institutionId: "institution-a",
  departmentId: "department-a",
  permissions: [PERMISSIONS.examinationAttendanceRecord, PERMISSIONS.assessmentScoresEnter],
};
const departmentAdmin: MembershipGrant = {
  roleCode: "department_admin",
  institutionId: "institution-a",
  departmentId: "department-a",
  permissions: [PERMISSIONS.departmentAcademicConfigurationManage, PERMISSIONS.departmentMembershipsManage],
};

describe("scoped permission evaluation", () => {
  it("does not give lecturers departmental administration privileges", () => {
    expect(canAccessPermission([lecturer], PERMISSIONS.departmentMembershipsManage, { institutionId: "institution-a", departmentId: "department-a" })).toBe(false);
  });
  it("denies department administrators access to another department or institution", () => {
    expect(canAccessPermission([departmentAdmin], PERMISSIONS.departmentAcademicConfigurationManage, { institutionId: "institution-a", departmentId: "department-b" })).toBe(false);
    expect(canAccessPermission([departmentAdmin], PERMISSIONS.departmentAcademicConfigurationManage, { institutionId: "institution-b", departmentId: "department-a" })).toBe(false);
  });
  it("allows a permission within the exact assigned department", () => {
    expect(canAccessPermission([departmentAdmin], PERMISSIONS.departmentAcademicConfigurationManage, { institutionId: "institution-a", departmentId: "department-a" })).toBe(true);
  });
  it("rejects department checks when the institution scope is omitted", () => {
    expect(canAccessPermission([departmentAdmin], PERMISSIONS.departmentAcademicConfigurationManage, { departmentId: "department-a" })).toBe(false);
  });
  it("limits platform administrators to explicit platform permissions", () => {
    const platformAdmin: MembershipGrant = {
      roleCode: "platform_admin", institutionId: null, departmentId: null,
      permissions: [PERMISSIONS.platformInstitutionRead, PERMISSIONS.platformOperationsRead],
    };
    expect(canAccessPermission([platformAdmin], PERMISSIONS.platformInstitutionRead, { institutionId: "institution-a" })).toBe(true);
    expect(canAccessPermission([platformAdmin], PERMISSIONS.departmentReportsRead, { institutionId: "institution-a", departmentId: "department-a" })).toBe(false);
  });
  it("allows institution administrators within their institution only", () => {
    const institutionAdmin: MembershipGrant = {
      roleCode: "institution_admin", institutionId: "institution-a", departmentId: null,
      permissions: [PERMISSIONS.institutionDepartmentsManage, PERMISSIONS.departmentReportsRead],
    };
    expect(canAccessPermission([institutionAdmin], PERMISSIONS.institutionDepartmentsManage, { institutionId: "institution-a", departmentId: "department-a" })).toBe(true);
    expect(canAccessPermission([institutionAdmin], PERMISSIONS.institutionDepartmentsManage, { institutionId: "institution-b", departmentId: "department-a" })).toBe(false);
    expect(canAccessPermission([institutionAdmin], PERMISSIONS.departmentReportsRead, { institutionId: "institution-a", departmentId: "department-a" })).toBe(false);
  });
  it("does not grant course, examination, assessment or student access before resource assignments exist", () => {
    const coordinator: MembershipGrant = {
      roleCode: "course_coordinator", institutionId: "institution-a", departmentId: "department-a",
      permissions: [PERMISSIONS.courseAssessmentConfigure],
    };
    expect(canAccessPermission([coordinator], PERMISSIONS.courseAssessmentConfigure, {
      institutionId: "institution-a", departmentId: "department-a",
    })).toBe(false);
    expect(canAccessPermission([lecturer], PERMISSIONS.examinationIdentityVerify, {
      institutionId: "institution-a", departmentId: "department-a",
    })).toBe(false);
  });
  it("supports multiple memberships without merging their scopes", () => {
    const otherDepartment: MembershipGrant = { ...departmentAdmin, departmentId: "department-b" };
    expect(canAccessPermission([departmentAdmin, otherDepartment], PERMISSIONS.departmentAcademicConfigurationManage, { institutionId: "institution-a", departmentId: "department-b" })).toBe(true);
  });
});
