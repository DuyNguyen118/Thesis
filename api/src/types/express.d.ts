// Kiểu cho res.locals: requireAuth gắn người dùng đăng nhập vào res.locals.user.
import type { SessionUser } from "./index";

declare global {
  namespace Express {
    interface Locals {
      user?: SessionUser;
    }
  }
}

export {};
