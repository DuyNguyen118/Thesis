// Middleware xác thực / phân quyền: đọc token từ cookie, nạp người dùng từ DB, gắn vào res.locals.user.
import type { NextFunction, Request, Response } from "express";
import type { Role } from "@/constants";
import { loadSessionUser } from "@/services/auth.service";
import type { SessionUser } from "@/types";
import { forbidden, readSessionCookie, unauthorized, verifySessionToken } from "@/utils";

/** Người dùng của request hiện tại (đặt bởi requireAuth). */
export function currentUser(res: Response): SessionUser {
  const user = res.locals.user;
  if (!user) throw unauthorized("Chưa đăng nhập");
  return user;
}

function authenticate(allowTempPassword: boolean) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const raw = readSessionCookie(req);
    if (!raw) return next(unauthorized("Chưa đăng nhập"));
    const token = verifySessionToken(raw);
    // token hết hạn / sai chữ ký / thuộc phiên bản cũ (đã đổi mật khẩu) / tài khoản bị khóa: cùng một câu trả lời
    const user = token && (await loadSessionUser(token));
    if (!user) return next(unauthorized("Phiên đăng nhập hết hạn, vui lòng đăng nhập lại"));
    if (user.mustChangePassword && !allowTempPassword)
      return next(forbidden("Cần đổi mật khẩu tạm trước khi tiếp tục"));
    res.locals.user = user;
    next();
  };
}

/** Bắt buộc đăng nhập; tài khoản còn dùng mật khẩu tạm bị chặn (403) cho tới khi đổi mật khẩu. */
export const requireAuth = authenticate(false);

/** Như requireAuth nhưng cho qua khi còn mật khẩu tạm: chỉ dùng cho /auth/me và /auth/change-password. */
export const requireAuthAllowTempPassword = authenticate(true);

export function requireRole(...roles: Role[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(res).role)) return next(forbidden());
    next();
  };
}
