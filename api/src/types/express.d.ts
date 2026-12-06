// Kiểu cho res.locals: requireAuth gắn người dùng đăng nhập vào res.locals.user.
import type { SessionUser } from "@/types";

declare global {
  namespace Express {
    interface Locals {
      user?: SessionUser;
    }
  }
}

export {};
