import { apiGet } from "@/lib/api"
import type { StudentProfile } from "@/types/student.type"

/** Hồ sơ của sinh viên đang đăng nhập. */
export function getMyProfile() {
  return apiGet<{ student: StudentProfile }>("/students/me")
}
