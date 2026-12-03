// Controller đăng nhập: body đã được validateBody kiểm tra; gọi service, đặt cookie, trả JSON.
import type { Request, Response } from "express";
import { config } from "../config";
import { currentUser } from "../middlewares/auth.middleware";
import { SESSION_MAX_AGE_MS, signToken, verifyCredentials } from "../services/auth.service";
import { unauthorized } from "../utils/httpError";
import type { LoginBody } from "../validators/auth.validator";

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as LoginBody;
  const user = await verifyCredentials(email, password);
  // cùng một thông báo cho "sai email" và "sai mật khẩu" để không lộ email nào tồn tại
  if (!user) throw unauthorized("Sai email hoặc mật khẩu");
  res.cookie(config.cookieName, signToken(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProd,
    maxAge: SESSION_MAX_AGE_MS,
  });
  res.json({ user });
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(config.cookieName);
  res.json({ ok: true });
}

export function me(_req: Request, res: Response) {
  res.json({ user: currentUser(res) });
}
