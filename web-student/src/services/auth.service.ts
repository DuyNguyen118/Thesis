import { apiGet, apiPost } from "@/lib/api"
import type { User } from "@/types/user.type"

/** Đăng nhập bằng MSSV. Sai thông tin thì ném Error kèm câu báo lỗi của API. */
export function loginStudent(studentId: string, password: string) {
  return apiPost<{ user: User }>("/auth/login/student", { studentId, password })
}

/** Đăng xuất: API xóa cookie phiên. */
export function logout() {
  return apiPost<null>("/auth/logout", {})
}

/** Người dùng của phiên hiện tại. Chưa đăng nhập hoặc phiên hết hạn thì ném ApiError 401. */
export function getCurrentUser() {
  return apiGet<{ user: User }>("/auth/me")
}
