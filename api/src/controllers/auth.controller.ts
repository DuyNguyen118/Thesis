// Controller đăng nhập: đọc / kiểm tra body, gọi service, đặt cookie, trả JSON.
import type { Request, Response } from "express";
import { z } from "zod";
import { config } from "../config";
import { currentUser } from "../middleware/auth.middleware";
import { SESSION_MAX_AGE_MS, signToken, verifyCredentials } from "../services/auth.service";

const loginBody = z.object({ email: z.email(), password: z.string().min(1) });

export async function login(req: Request, res: Response) {
  const body = loginBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "Email hoặc mật khẩu không hợp lệ" });
  const user = await verifyCredentials(body.data.email, body.data.password);
  // cùng một thông báo cho "sai email" và "sai mật khẩu" để không lộ email nào tồn tại
  if (!user) return res.status(401).json({ error: "Sai email hoặc mật khẩu" });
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
