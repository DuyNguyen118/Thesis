// Kiểu dùng chung giữa các lớp.

export type Role = "STUDENT" | "LECTURER" | "STAFF";

/** Người dùng của phiên đăng nhập (nằm trong JWT). */
export interface SessionUser {
  id: string; // UUID
  email: string;
  fullName: string;
  role: Role;
}
