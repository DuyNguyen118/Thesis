// Nghiệp vụ đăng nhập: kiểm tra mật khẩu, đổi mật khẩu, nạp người dùng của phiên. Không biết gì về HTTP.
import { prisma } from "@/config/database";
import { Role } from "@/constants";
import type { SessionUser } from "@/types";
import { badRequest, hashPassword, type SessionToken, unauthorized, verifyPassword } from "@/utils";
import type { LecturerLoginBody, StudentLoginBody } from "@/validators/auth.validator";
import type { Prisma } from "../../generated/prisma/client";

/** Người dùng + phiên bản phiên: đủ để trả về client và cấp cookie. */
export interface AuthResult {
  user: SessionUser;
  session: SessionToken;
}

const SESSION_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  mustChangePassword: true,
  sessionVersion: true,
  isActive: true,
} as const;

interface SessionUserRow extends SessionUser {
  sessionVersion: number;
}

function toAuthResult({ id, email, fullName, role, mustChangePassword, sessionVersion }: SessionUserRow): AuthResult {
  return {
    user: { id, email, fullName, role, mustChangePassword },
    session: { userId: id, version: sessionVersion },
  };
}

/** Sinh viên: MSSV (students.student_code) + mật khẩu. Sai hoặc tài khoản bị khóa -> null. */
export function verifyStudent({ studentId, password }: StudentLoginBody): Promise<AuthResult | null> {
  return verifyCredentials({ role: Role.STUDENT, student: { studentCode: studentId } }, password);
}

/** Giảng viên / khoa: email + mật khẩu. Sai hoặc tài khoản bị khóa -> null. */
export function verifyLecturer({ email, password }: LecturerLoginBody): Promise<AuthResult | null> {
  return verifyCredentials({ role: { not: Role.STUDENT }, email }, password);
}

async function verifyCredentials(where: Prisma.UserWhereInput, password: string): Promise<AuthResult | null> {
  const user = await prisma.user.findFirst({ where, select: { ...SESSION_USER_SELECT, passwordHash: true } });
  // luôn chạy bcrypt (kể cả khi không có tài khoản) để thời gian phản hồi không lộ MSSV / email nào tồn tại
  const ok = await verifyPassword(password, user?.passwordHash ?? null);
  if (!user || !ok || !user.isActive) return null;
  return toAuthResult(user);
}

/**
 * Người dùng của một token: null nếu tài khoản không còn, bị khóa, hoặc token thuộc phiên bản cũ
 * (mật khẩu đã đổi / đã được khoa đặt lại sau khi cấp token).
 */
export async function loadSessionUser(token: SessionToken): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({ where: { id: token.userId }, select: SESSION_USER_SELECT });
  if (!user || !user.isActive || user.sessionVersion !== token.version) return null;
  return toAuthResult(user).user;
}

/**
 * Đổi mật khẩu của chính người dùng. Tăng sessionVersion: mọi phiên cũ (mọi máy) hết hiệu lực,
 * chỉ phiên mới trả về ở đây dùng được. Sai mật khẩu hiện tại -> 400 (không dùng 401 để giao diện
 * không hiểu nhầm là hết phiên).
 */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true, isActive: true } });
  if (!user || !user.isActive) throw unauthorized("Tài khoản không còn hoạt động");
  if (!(await verifyPassword(currentPassword, user.passwordHash))) throw badRequest("Mật khẩu hiện tại không đúng");
  if (await verifyPassword(newPassword, user.passwordHash))
    throw badRequest("Mật khẩu mới phải khác mật khẩu hiện tại");

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      passwordChangedAt: new Date(),
      sessionVersion: { increment: 1 },
    },
    select: SESSION_USER_SELECT,
  });
  return toAuthResult(updated);
}
