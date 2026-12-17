export interface User {
  id: string
  email: string
  fullName: string
  role: "STUDENT" | "LECTURER" | "STAFF"
  mustChangePassword: boolean // đang dùng mật khẩu tạm, phải đổi trước khi dùng API khác
}
