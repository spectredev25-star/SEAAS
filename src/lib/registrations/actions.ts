"use server";

import { redirect } from "next/navigation";
import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { getAppIdentity, type ActiveAppIdentity } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

const PATH = "/app/academic/registrations";
const STATUSES = ["registered", "dropped", "withdrawn", "cancelled"] as const;

function value(form: FormData, key: string, max = 500): string {
  const raw = form.get(key);
  return typeof raw === "string" ? raw.trim().slice(0, max) : "";
}

async function identityOrDeny(): Promise<ActiveAppIdentity> {
  const identity = await getAppIdentity();
  if (identity.status !== "active") redirect(PATH + "?error=forbidden");
  return identity;
}

function canManage(identity: ActiveAppIdentity, institutionId: string, departmentId: string): boolean {
  return canAccessPermission(identity.memberships, PERMISSIONS.departmentCourseRegistrationsManage, {
    institutionId, departmentId,
  }) || canAccessPermission(identity.memberships, PERMISSIONS.institutionRegistrationImportManage, {
    institutionId,
  });
}

export async function createManualCourseRegistration(form: FormData): Promise<void> {
  const identity = await identityOrDeny();
  const institutionId = value(form, "institution_id", 64);
  const departmentId = value(form, "department_id", 64);
  const studentId = value(form, "student_id", 64);
  const courseId = value(form, "course_id", 64);
  const sessionId = value(form, "academic_session_id", 64);
  const semesterId = value(form, "semester_id", 64);
  const status = value(form, "status", 20);
  const reason = value(form, "reason", 1000);
  if (!canManage(identity, institutionId, departmentId)) redirect(PATH + "?error=forbidden");
  if (!STATUSES.includes(status as (typeof STATUSES)[number]) || reason.length < 3) redirect(PATH + "?error=invalid");

  const supabase = await createClient();
  const [student, course, session, semester] = await Promise.all([
    supabase.from("students").select("id,student_status").eq("id", studentId)
      .eq("institution_id", institutionId).eq("department_id", departmentId).maybeSingle(),
    supabase.from("courses").select("id,status").eq("id", courseId)
      .eq("institution_id", institutionId).eq("department_id", departmentId).maybeSingle(),
    supabase.from("academic_sessions").select("id").eq("id", sessionId)
      .eq("institution_id", institutionId).maybeSingle(),
    supabase.from("semesters").select("id,academic_session_id").eq("id", semesterId)
      .eq("institution_id", institutionId).eq("academic_session_id", sessionId).maybeSingle(),
  ]);
  if (student.error || course.error || session.error || semester.error ||
    !student.data || student.data.student_status !== "active" ||
    !course.data || course.data.status !== "active" || !session.data || !semester.data) {
    redirect(PATH + "?error=invalid");
  }

  const { error } = await supabase.from("course_registrations").insert({
    institution_id: institutionId,
    department_id: departmentId,
    student_id: studentId,
    course_id: courseId,
    academic_session_id: sessionId,
    semester_id: semesterId,
    status,
    status_reason: reason,
    created_by: identity.user.id,
    updated_by: identity.user.id,
  });
  if (error) redirect(PATH + "?error=" + (error.code === "23505" ? "duplicate" : "save"));
  redirect(PATH + "?saved=registration");
}

export async function changeCourseRegistrationStatus(form: FormData): Promise<void> {
  const identity = await identityOrDeny();
  const registrationId = value(form, "registration_id", 64);
  const status = value(form, "status", 20);
  const reason = value(form, "reason", 1000);
  if (!STATUSES.includes(status as (typeof STATUSES)[number]) || reason.length < 3) redirect(PATH + "?error=invalid");

  const supabase = await createClient();
  const { data: registration, error: lookupError } = await supabase.from("course_registrations")
    .select("id,institution_id,department_id").eq("id", registrationId).maybeSingle();
  if (lookupError || !registration || !canManage(identity, registration.institution_id, registration.department_id)) {
    redirect(PATH + "?error=forbidden");
  }
  const { error } = await supabase.from("course_registrations").update({
    status,
    status_reason: reason,
    updated_by: identity.user.id,
  }).eq("id", registrationId);
  if (error) redirect(PATH + "?error=save");
  redirect(PATH + "?saved=status");
}
