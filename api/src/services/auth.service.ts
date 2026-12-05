// Nghiệp vụ đăng nhập: kiểm tra mật khẩu, tạo / đọc token. Không biết gì về HTTP.
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { prisma } from "../config/database";
import type { SessionUser } from "../types";

export const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

/** Trả về người dùng nếu email + mật khẩu đúng và tài khoản còn hoạt động, ngược lại null. */
export async function verifyCredentials(email: string, password: string): Promise<SessionUser | null> {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) return null;
  return { id: user.id, email: user.email, fullName: user.fullName, role: user.role };
}

export function signToken(user: SessionUser): string {
  return jwt.sign(user, config.jwtSecret, { expiresIn: "8h" });
}

/** Đọc token; ném lỗi nếu sai chữ ký, hết hạn, hoặc token cũ từ khi id còn là số. */
export function verifyToken(token: string): SessionUser {
  const p = jwt.verify(token, config.jwtSecret) as SessionUser;
  if (typeof p.id !== "string") throw new Error("Token cũ (id không phải UUID)");
  return { id: p.id, email: p.email, fullName: p.fullName, role: p.role };
}
