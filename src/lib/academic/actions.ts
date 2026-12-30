"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { canAccessPermission, PERMISSIONS, type PermissionCode } from "@/lib/auth/permissions";
import { getAppIdentity, type ActiveAppIdentity } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

type DbError = { code?: string } | null;
function text(form: FormData, key: string, max = 500): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
function optionalText(form: FormData, key: string, max = 500): string | null {
  return text(form, key, max) || null;
}
function slugify(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}
function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "T00:00:00Z"));
}
function dateRange(start: string, end: string): boolean {
  return validDate(start) && validDate(end) && end > start;
}
function codeFor(error: DbError): string {
  if (error?.code === "23505") return "duplicate";
  if (error?.code === "23503" || error?.code === "23514" || error?.code === "22P02") return "invalid";
  return "failed";
}
function finish(error: DbError, path: string): never {
  if (error) redirect(path + "?error=" + codeFor(error));
  redirect(path + "?saved=1");
}
function deny(path: string): never {
  redirect(path + "?error=forbidden");
}
async function identityOrDeny(path: string): Promise<ActiveAppIdentity> {
  const identity = await getAppIdentity();
  if (identity.status !== "active") deny(path);
  return identity;
}
function hasPermission(identity: ActiveAppIdentity, permission: PermissionCode, institutionId: string, departmentId?: string): boolean {
  return canAccessPermission(identity.memberships, permission, {
    institutionId,
    ...(departmentId ? { departmentId } : {}),
  });
}
function hasDepartmentPermission(identity: ActiveAppIdentity, permission: PermissionCode, institutionId: string): boolean {
  return identity.memberships.some((membership) =>
    !!membership.departmentId &&
    membership.institutionId === institutionId &&
    membership.permissions.includes(permission) &&
    canAccessPermission([membership], permission, { institutionId, departmentId: membership.departmentId })
  );
}
function requireScoped(
  identity: ActiveAppIdentity,
  institutionId: string,
  institutionPermission: PermissionCode,
  departmentPermission?: PermissionCode,
  departmentId?: string,
  path = "/app/academic",
): void {
  const allowed = hasPermission(identity, institutionPermission, institutionId) ||
    (!!departmentPermission && (departmentId
      ? hasPermission(identity, departmentPermission, institutionId, departmentId)
      : hasDepartmentPermission(identity, departmentPermission, institutionId)));
  if (!allowed) deny(path);
}

export async function createInstitution(form: FormData): Promise<void> {
  const path = "/app/academic/institutions";
  const identity = await identityOrDeny(path);
  if (!canAccessPermission(identity.memberships, PERMISSIONS.platformInstitutionManage)) deny(path);
  const name = text(form, "name", 180);
  const slug = slugify(text(form, "slug", 100) || name);
  if (name.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) redirect(path + "?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.from("institutions").insert({ name, slug, status: "pending" });
  finish(error, path);
}

export async function updateInstitution(form: FormData): Promise<void> {
  const path = "/app/academic/institutions";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("institutions").select("id").eq("id", id).maybeSingle();
  if (readError || !current) deny(path);
  const platform = canAccessPermission(identity.memberships, PERMISSIONS.platformInstitutionManage);
  if (!platform && !hasPermission(identity, PERMISSIONS.institutionConfigurationManage, id)) deny(path);
  const name = text(form, "name", 180);
  if (name.length < 2) redirect(path + "?error=invalid");
  const update = platform
    ? { name, slug: slugify(text(form, "slug", 100) || name), status: text(form, "status", 20) }
    : { name };
  const { error } = await supabase.from("institutions").update(update).eq("id", id);
  finish(error, path);
}

export async function createDepartment(form: FormData): Promise<void> {
  const path = "/app/academic/departments";
  const identity = await identityOrDeny(path);
  const institutionId = text(form, "institution_id", 64);
  requireScoped(identity, institutionId, PERMISSIONS.institutionDepartmentsManage, undefined, undefined, path);
  const name = text(form, "name", 180);
  const slug = slugify(text(form, "slug", 100) || name);
  if (name.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) redirect(path + "?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.from("departments").insert({ institution_id: institutionId, name, slug, status: "pending" });
  finish(error, path);
}

export async function updateDepartment(form: FormData): Promise<void> {
  const path = "/app/academic/departments";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("departments").select("id, institution_id").eq("id", id).maybeSingle();
  if (readError || !current) deny(path);
  requireScoped(identity, current.institution_id, PERMISSIONS.institutionDepartmentsManage, undefined, undefined, path);
  const name = text(form, "name", 180);
  const slug = slugify(text(form, "slug", 100) || name);
  const status = text(form, "status", 20);
  if (name.length < 2 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !["pending", "active", "suspended", "archived"].includes(status)) redirect(path + "?error=invalid");
  const { error } = await supabase.from("departments").update({ name, slug, status }).eq("id", id);
  finish(error, path);
}

export async function createAcademicSession(form: FormData): Promise<void> {
  const path = "/app/academic/sessions";
  const identity = await identityOrDeny(path);
  const institutionId = text(form, "institution_id", 64);
  const departmentId = text(form, "department_id", 64) || undefined;
  requireScoped(identity, institutionId, PERMISSIONS.institutionAcademicSessionsManage, PERMISSIONS.departmentAcademicSessionsManage, departmentId, path);
  const name = text(form, "name", 80);
  const start = text(form, "start_date", 10);
  const end = text(form, "end_date", 10);
  if (name.length < 2 || !dateRange(start, end)) redirect(path + "?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.from("academic_sessions").insert({ institution_id: institutionId, name, start_date: start, end_date: end, status: "planned", is_current: false });
  finish(error, path);
}

export async function updateAcademicSession(form: FormData): Promise<void> {
  const path = "/app/academic/sessions";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("academic_sessions").select("id, institution_id").eq("id", id).maybeSingle();
  if (readError || !current) deny(path);
  requireScoped(identity, current.institution_id, PERMISSIONS.institutionAcademicSessionsManage, PERMISSIONS.departmentAcademicSessionsManage, undefined, path);
  const name = text(form, "name", 80);
  const start = text(form, "start_date", 10);
  const end = text(form, "end_date", 10);
  const status = text(form, "status", 20);
  const isCurrent = form.get("is_current") === "on";
  if (name.length < 2 || !dateRange(start, end) || !["planned", "active", "archived"].includes(status) || (isCurrent && status !== "active")) redirect(path + "?error=invalid");
  const { error } = await supabase.from("academic_sessions").update({ name, start_date: start, end_date: end, status, is_current: isCurrent }).eq("id", id);
  finish(error, path);
}

export async function createSemester(form: FormData): Promise<void> {
  const path = "/app/academic/semesters";
  const identity = await identityOrDeny(path);
  const sessionId = text(form, "academic_session_id", 64);
  const supabase = await createClient();
  const { data: session, error: sessionError } = await supabase.from("academic_sessions").select("id, institution_id").eq("id", sessionId).maybeSingle();
  if (sessionError || !session) deny(path);
  requireScoped(identity, session.institution_id, PERMISSIONS.institutionAcademicSessionsManage, PERMISSIONS.departmentAcademicSessionsManage, undefined, path);
  const name = text(form, "name", 80);
  const numberText = text(form, "semester_number", 4);
  const number = numberText ? Number(numberText) : null;
  const start = text(form, "start_date", 10);
  const end = text(form, "end_date", 10);
  if (name.length < 2 || !dateRange(start, end) || (number !== null && (!Number.isInteger(number) || number < 1 || number > 99))) redirect(path + "?error=invalid");
  const { error } = await supabase.from("semesters").insert({ institution_id: session.institution_id, academic_session_id: sessionId, name, semester_number: number, start_date: start, end_date: end, status: "planned" });
  finish(error, path);
}

export async function updateSemester(form: FormData): Promise<void> {
  const path = "/app/academic/semesters";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("semesters").select("id, institution_id").eq("id", id).maybeSingle();
  if (readError || !current) deny(path);
  requireScoped(identity, current.institution_id, PERMISSIONS.institutionAcademicSessionsManage, PERMISSIONS.departmentAcademicSessionsManage, undefined, path);
  const name = text(form, "name", 80);
  const numberText = text(form, "semester_number", 4);
  const number = numberText ? Number(numberText) : null;
  const start = text(form, "start_date", 10);
  const end = text(form, "end_date", 10);
  const status = text(form, "status", 20);
  if (name.length < 2 || !dateRange(start, end) || (number !== null && (!Number.isInteger(number) || number < 1 || number > 99)) || !["planned", "active", "archived"].includes(status)) redirect(path + "?error=invalid");
  const { error } = await supabase.from("semesters").update({ name, semester_number: number, start_date: start, end_date: end, status }).eq("id", id);
  finish(error, path);
}

export async function createCourse(form: FormData): Promise<void> {
  const path = "/app/academic/courses";
  const identity = await identityOrDeny(path);
  const institutionId = text(form, "institution_id", 64);
  const departmentId = text(form, "department_id", 64);
  requireScoped(identity, institutionId, PERMISSIONS.institutionCoursesManage, PERMISSIONS.departmentCoursesManage, departmentId, path);
  const courseCode = text(form, "course_code", 24).toUpperCase();
  const courseTitle = text(form, "course_title", 180);
  const creditUnits = Number(text(form, "credit_units", 3));
  const courseLevel = text(form, "course_level", 24);
  if (!/^[A-Z0-9][A-Z0-9._/-]{1,23}$/.test(courseCode) || courseTitle.length < 2 || !Number.isInteger(creditUnits) || creditUnits < 1 || creditUnits > 30 || !/^[A-Za-z0-9][A-Za-z0-9 /-]{0,23}$/.test(courseLevel)) redirect(path + "?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.from("courses").insert({ institution_id: institutionId, department_id: departmentId, course_code: courseCode, course_title: courseTitle, course_description: optionalText(form, "course_description", 4000), credit_units: creditUnits, course_level: courseLevel, status: "active" });
  finish(error, path);
}

export async function updateCourse(form: FormData): Promise<void> {
  const path = "/app/academic/courses";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("courses").select("id, institution_id, department_id").eq("id", id).maybeSingle();
  if (readError || !current) deny(path);
  requireScoped(identity, current.institution_id, PERMISSIONS.institutionCoursesManage, PERMISSIONS.departmentCoursesManage, current.department_id, path);
  const courseCode = text(form, "course_code", 24).toUpperCase();
  const courseTitle = text(form, "course_title", 180);
  const creditUnits = Number(text(form, "credit_units", 3));
  const courseLevel = text(form, "course_level", 24);
  const status = text(form, "status", 20);
  if (!/^[A-Z0-9][A-Z0-9._/-]{1,23}$/.test(courseCode) || courseTitle.length < 2 || !Number.isInteger(creditUnits) || creditUnits < 1 || creditUnits > 30 || !/^[A-Za-z0-9][A-Za-z0-9 /-]{0,23}$/.test(courseLevel) || !["active", "archived"].includes(status)) redirect(path + "?error=invalid");
  const { error } = await supabase.from("courses").update({ course_code: courseCode, course_title: courseTitle, course_description: optionalText(form, "course_description", 4000), credit_units: creditUnits, course_level: courseLevel, status }).eq("id", id);
  finish(error, path);
}

export async function createStudent(form: FormData): Promise<void> {
  const path = "/app/academic/students";
  const identity = await identityOrDeny(path);
  const institutionId = text(form, "institution_id", 64);
  const departmentId = text(form, "department_id", 64);
  requireScoped(identity, institutionId, PERMISSIONS.institutionStudentsManage, PERMISSIONS.departmentStudentsManage, departmentId, path);
  const matricNumber = text(form, "matric_number", 40).toUpperCase();
  const firstName = text(form, "first_name", 100);
  const lastName = text(form, "last_name", 100);
  const programme = text(form, "programme", 160);
  const currentLevel = text(form, "current_level", 24);
  const admissionYear = Number(text(form, "admission_year", 4));
  if (!/^[A-Z0-9][A-Z0-9./_-]{1,39}$/.test(matricNumber) || firstName.length < 1 || lastName.length < 1 || programme.length < 1 || !/^[A-Za-z0-9][A-Za-z0-9 /-]{0,23}$/.test(currentLevel) || !Number.isInteger(admissionYear) || admissionYear < 1900 || admissionYear > new Date().getUTCFullYear() + 1) redirect(path + "?error=invalid");
  const supabase = await createClient();
  const { error } = await supabase.from("students").insert({ institution_id: institutionId, department_id: departmentId, matric_number: matricNumber, first_name: firstName, middle_name: optionalText(form, "middle_name", 100), last_name: lastName, gender: optionalText(form, "gender", 40), programme, current_level: currentLevel, admission_year: admissionYear, student_status: "active" });
  finish(error, path);
}

export async function updateStudent(form: FormData): Promise<void> {
  const path = "/app/academic/students";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("students").select("id, institution_id, department_id").eq("id", id).maybeSingle();
  if (readError || !current) deny(path);
  requireScoped(identity, current.institution_id, PERMISSIONS.institutionStudentsManage, PERMISSIONS.departmentStudentsManage, current.department_id, path);
  const matricNumber = text(form, "matric_number", 40).toUpperCase();
  const firstName = text(form, "first_name", 100);
  const lastName = text(form, "last_name", 100);
  const programme = text(form, "programme", 160);
  const currentLevel = text(form, "current_level", 24);
  const admissionYear = Number(text(form, "admission_year", 4));
  const status = text(form, "student_status", 20);
  if (!/^[A-Z0-9][A-Z0-9./_-]{1,39}$/.test(matricNumber) || firstName.length < 1 || lastName.length < 1 || programme.length < 1 || !/^[A-Za-z0-9][A-Za-z0-9 /-]{0,23}$/.test(currentLevel) || !Number.isInteger(admissionYear) || admissionYear < 1900 || admissionYear > new Date().getUTCFullYear() + 1 || !["active", "graduated", "withdrawn", "suspended", "deferred"].includes(status)) redirect(path + "?error=invalid");
  const { error } = await supabase.from("students").update({ matric_number: matricNumber, first_name: firstName, middle_name: optionalText(form, "middle_name", 100), last_name: lastName, gender: optionalText(form, "gender", 40), programme, current_level: currentLevel, admission_year: admissionYear, student_status: status }).eq("id", id);
  finish(error, path);
}

export async function assignLecturer(form: FormData): Promise<void> {
  const path = "/app/academic/lecturers";
  const identity = await identityOrDeny(path);
  const courseId = text(form, "course_id", 64);
  const sessionId = text(form, "academic_session_id", 64);
  const semesterId = text(form, "semester_id", 64) || null;
  const lecturerUserId = text(form, "lecturer_user_id", 64);
  const supabase = await createClient();
  const [courseResult, sessionResult] = await Promise.all([
    supabase.from("courses").select("id, institution_id, department_id").eq("id", courseId).maybeSingle(),
    supabase.from("academic_sessions").select("id, institution_id").eq("id", sessionId).maybeSingle(),
  ]);
  const course = courseResult.data;
  const session = sessionResult.data;
  if (courseResult.error || sessionResult.error || !course || !session || session.institution_id !== course.institution_id) deny(path);
  requireScoped(identity, course.institution_id, PERMISSIONS.institutionLecturersAssign, PERMISSIONS.departmentLecturersAssign, course.department_id, path);
  const { error } = await supabase.from("lecturer_assignments").insert({ institution_id: course.institution_id, department_id: course.department_id, lecturer_user_id: lecturerUserId, course_id: course.id, academic_session_id: session.id, semester_id: semesterId, assigned_by: identity.user.id, assignment_status: "active" });
  finish(error, path);
}

export async function revokeLecturerAssignment(form: FormData): Promise<void> {
  const path = "/app/academic/lecturers";
  const identity = await identityOrDeny(path);
  const id = text(form, "id", 64);
  const supabase = await createClient();
  const { data: assignment, error: readError } = await supabase.from("lecturer_assignments").select("id, institution_id, department_id").eq("id", id).maybeSingle();
  if (readError || !assignment) deny(path);
  requireScoped(identity, assignment.institution_id, PERMISSIONS.institutionLecturersAssign, PERMISSIONS.departmentLecturersAssign, assignment.department_id, path);
  const { error } = await supabase.from("lecturer_assignments").update({ assignment_status: "revoked" }).eq("id", id).eq("assignment_status", "active");
  finish(error, path);
}

function imageMime(bytes: Uint8Array): { mime: string; extension: string } | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: "image/jpeg", extension: "jpg" };
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return { mime: "image/png", extension: "png" };
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP") return { mime: "image/webp", extension: "webp" };
  return null;
}

export async function uploadStudentPhoto(form: FormData): Promise<void> {
  const path = "/app/academic/students";
  const identity = await identityOrDeny(path);
  const studentId = text(form, "student_id", 64);
  const file = form.get("photo");
  if (!(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) redirect(path + "?error=photo");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const detected = imageMime(bytes);
  if (!detected || (file.type && file.type !== detected.mime)) redirect(path + "?error=photo");
  const supabase = await createClient();
  const { data: student, error: readError } = await supabase.from("students").select("id, institution_id, department_id, photo_path").eq("id", studentId).maybeSingle();
  if (readError || !student) deny(path);
  requireScoped(identity, student.institution_id, PERMISSIONS.institutionStudentsManage, PERMISSIONS.departmentStudentsManage, student.department_id, path);
  const objectPath = student.institution_id + "/" + student.department_id + "/" + student.id + "/" + randomUUID() + "." + detected.extension;
  const upload = await supabase.storage.from("student-photos").upload(objectPath, bytes, { contentType: detected.mime, upsert: false });
  if (upload.error) redirect(path + "?error=photo");
  const { error } = await supabase.from("students").update({ photo_path: objectPath }).eq("id", student.id);
  if (error) {
    await supabase.storage.from("student-photos").remove([objectPath]);
    finish(error, path);
  }
  if (student.photo_path) await supabase.storage.from("student-photos").remove([student.photo_path]);
  finish(null, path);
}

export async function getStudentPhotoUrl(studentId: string): Promise<string | null> {
  const identity = await getAppIdentity();
  if (identity.status !== "active") return null;
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("id, institution_id, department_id, photo_path").eq("id", studentId).maybeSingle();
  if (!student?.photo_path) return null;
  const allowed = hasPermission(identity, PERMISSIONS.institutionStudentsManage, student.institution_id) ||
    hasPermission(identity, PERMISSIONS.departmentStudentsManage, student.institution_id, student.department_id);
  if (!allowed) return null;
  const { data } = await supabase.storage.from("student-photos").createSignedUrl(student.photo_path, 60);
  return data?.signedUrl ?? null;
}
