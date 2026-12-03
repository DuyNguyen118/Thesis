// Middleware xác thực / phân quyền: đọc JWT từ cookie, gắn người dùng vào res.locals.user.
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import { verifyToken } from "../services/auth.service";
import type { Role, SessionUser } from "../types";

/** Người dùng của request hiện tại (đặt bởi requireAuth). */
export function currentUser(res: Response): SessionUser {
  return res.locals.user as SessionUser;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.cookies?.[config.cookieName];
  if (!token) return res.status(401).json({ error: "Chưa đăng nhập" });
  try {
    res.locals.user = verifyToken(token);
    next();
  } catch {
    res.status(401).json({ error: "Phiên đăng nhập hết hạn" });
  }
}

export function requireRole(...roles: Role[]) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(currentUser(res).role)) return res.status(403).json({ error: "Không có quyền" });
    next();
  };
}
