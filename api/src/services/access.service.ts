// Ai được xem sinh viên / bản nộp nào.
//   STUDENT : chỉ hồ sơ của chính mình
//   LECTURER: sinh viên mình hướng dẫn (students.supervisor_id)
//   STAFF   : tất cả
import { config } from "../config";
import type { SessionUser } from "../types";

/** Điều kiện Prisma `where` trên bảng students theo người đang đăng nhập. */
export function studentScope(user: SessionUser) {
  if (user.role === "STUDENT") return { userId: user.id };
  if (user.role === "LECTURER") return { supervisorId: user.id };
  return {};
}

export function canSeeStudent(user: SessionUser, s: { userId: number | null; supervisorId: number | null }) {
  if (user.role === "STAFF") return true;
  if (user.role === "STUDENT") return s.userId === user.id;
  return s.supervisorId === user.id;
}

/** Ai được upload: CHƯA CHỐT (chờ ý kiến GVHD) -> cấu hình UPLOAD_ROLES trong api/.env. */
export function canUpload(user: SessionUser) {
  return config.uploadRoles.includes(user.role);
}
