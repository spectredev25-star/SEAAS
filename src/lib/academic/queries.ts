import "server-only";

import { canAccessPermission, PERMISSIONS } from "@/lib/auth/permissions";
import { getAppIdentity } from "@/lib/auth/server";
import { createClient } from "@/lib/supabase/server";

export async function getStudentPhotoUrl(studentId: string): Promise<string | null> {
  const identity = await getAppIdentity();
  if (identity.status !== "active") return null;
  const supabase = await createClient();
  const { data: student } = await supabase.from("students")
    .select("id, institution_id, department_id, photo_path")
    .eq("id", studentId).maybeSingle();
  if (!student?.photo_path) return null;
  const allowed = canAccessPermission(identity.memberships, PERMISSIONS.institutionStudentsManage, {
    institutionId: student.institution_id,
  }) || canAccessPermission(identity.memberships, PERMISSIONS.departmentStudentsManage, {
    institutionId: student.institution_id,
    departmentId: student.department_id,
  });
  if (!allowed) return null;
  const { data } = await supabase.storage.from("student-photos").createSignedUrl(student.photo_path, 60);
  return data?.signedUrl ?? null;
}
