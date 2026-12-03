// Middleware xác thực / phân quyền: đọc JWT từ cookie, gắn người dùng vào res.locals.user.
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import { verifyToken } from "../services/auth.service";
import type { Role, SessionUser } from "../types";
import { forbidden, unauthorized } from "../utils/httpError";

/** Người dùng của request hiện tại (đặt bởi requireAuth). */
export function currentUser(res: Response): SessionUser {
  const user = res.locals.user;
  if (!user) throw unauthorized("Chưa đăng nhập");
  return user;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[config.cookieName];
  if (!token) return next(unauthorized("Chưa đăng nhập"));
  try {
    res.locals.user = verifyToken(token);
  } catch {
    return next(unauthorized("Phiên đăng nhập hết hạn"));
  }
  next();
}

export function requireRole(...roles: Role[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(res).role)) return next(forbidden());
    next();
  };
}
