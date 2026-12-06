// Ai được xem sinh viên / bản nộp nào.
//   STUDENT : chỉ hồ sơ của chính mình
//   LECTURER: sinh viên mình hướng dẫn (students.supervisor_id)
//   STAFF   : tất cả
import { config } from "@/config";
import { Role } from "@/constants";
import type { SessionUser } from "@/types";

/** Điều kiện Prisma `where` trên bảng students theo người đang đăng nhập. */
export function studentScope(user: SessionUser) {
  if (user.role === Role.STUDENT) return { userId: user.id };
  if (user.role === Role.LECTURER) return { supervisorId: user.id };
  return {};
}

export function canSeeStudent(user: SessionUser, s: { userId: string | null; supervisorId: string | null }) {
  if (user.role === Role.STAFF) return true;
  if (user.role === Role.STUDENT) return s.userId === user.id;
  return s.supervisorId === user.id;
}

/** Ai được upload: mặc định chỉ sinh viên (đã chốt 2026-12-03); đổi bằng UPLOAD_ROLES trong api/.env. */
export function canUpload(user: SessionUser) {
  return config.uploadRoles.includes(user.role);
}
