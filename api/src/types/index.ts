// Kiểu dùng chung giữa các lớp.
import type { Role } from "@/constants";

/** Người dùng của request hiện tại: đọc từ DB mỗi request (không lấy từ token), nên luôn là giá trị mới nhất. */
export interface SessionUser {
  id: string; // UUID
  email: string;
  fullName: string;
  role: Role;
  mustChangePassword: boolean; // đang dùng mật khẩu tạm -> phải đổi trước khi dùng API khác
}
