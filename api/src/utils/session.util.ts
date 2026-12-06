// Phiên đăng nhập = JWT trong cookie httpOnly. Tạo / đọc token và đặt / xóa cookie ở một chỗ.
// Token chỉ mang id người dùng + sessionVersion; thông tin người dùng đọc lại từ DB mỗi request
// (middlewares/auth.middleware.ts), nên đổi role / khóa tài khoản / đổi mật khẩu có hiệu lực ngay.
import type { CookieOptions, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "@/config";
import { JWT_ALGORITHM, SESSION_COOKIE_NAME, SESSION_MAX_AGE_MS } from "@/constants";

export interface SessionToken {
  userId: string;
  version: number; // users.session_version lúc cấp token
}

export function signSessionToken({ userId, version }: SessionToken): string {
  return jwt.sign({ ver: version }, config.jwtSecret, {
    subject: userId,
    algorithm: JWT_ALGORITHM,
    expiresIn: SESSION_MAX_AGE_MS / 1000,
  });
}

/** Đọc token; null nếu sai chữ ký, hết hạn hoặc sai dạng (kể cả token dạng cũ trước khi có sessionVersion). */
export function verifySessionToken(token: string): SessionToken | null {
  try {
    const p = jwt.verify(token, config.jwtSecret, { algorithms: [JWT_ALGORITHM] });
    if (typeof p !== "object" || typeof p.sub !== "string" || typeof p.ver !== "number") return null;
    return { userId: p.sub, version: p.ver };
  } catch {
    return null;
  }
}

// clearCookie phải dùng cùng path / sameSite / secure với lúc đặt thì trình duyệt mới xóa
const cookieOptions: CookieOptions = { httpOnly: true, sameSite: "lax", secure: config.isProd, path: "/" };

export function readSessionCookie(req: Request): string | undefined {
  return req.cookies?.[SESSION_COOKIE_NAME];
}

export function setSessionCookie(res: Response, session: SessionToken) {
  res.cookie(SESSION_COOKIE_NAME, signSessionToken(session), { ...cookieOptions, maxAge: SESSION_MAX_AGE_MS });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
}
