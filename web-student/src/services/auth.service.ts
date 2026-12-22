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

/**
 * Đổi mật khẩu của chính mình (dùng được cả khi còn mật khẩu tạm). Thành công: API cấp cookie phiên mới,
 * mọi phiên cũ hết hiệu lực, user trả về đã có mustChangePassword = false.
 */
export function changePassword(currentPassword: string, newPassword: string) {
  return apiPost<{ user: User }>("/auth/change-password", { currentPassword, newPassword })
}

/** Người dùng của phiên hiện tại. Chưa đăng nhập hoặc phiên hết hạn thì ném ApiError 401. */
export function getCurrentUser() {
  return apiGet<{ user: User }>("/auth/me")
}
