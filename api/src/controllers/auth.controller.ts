// Controller đăng nhập: body đã được validateBody kiểm tra; gọi service, đặt cookie, trả JSON.
import type { Request, Response } from "express";
import { currentUser } from "@/middlewares/auth.middleware";
import { changePassword as changeOwnPassword, verifyCredentials } from "@/services/auth.service";
import { clearSessionCookie, setSessionCookie, unauthorized } from "@/utils";
import type { ChangePasswordBody, LoginBody } from "@/validators/auth.validator";

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as LoginBody;
  const auth = await verifyCredentials(email, password);
  // cùng một thông báo cho "sai email" và "sai mật khẩu" để không lộ email nào tồn tại
  if (!auth) throw unauthorized("Sai email hoặc mật khẩu");
  setSessionCookie(res, auth.session);
  // user.mustChangePassword = true -> giao diện chuyển ngay sang trang đổi mật khẩu
  res.json({ user: auth.user });
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = req.body as ChangePasswordBody;
  const auth = await changeOwnPassword(currentUser(res).id, currentPassword, newPassword);
  setSessionCookie(res, auth.session); // phiên mới; mọi phiên cũ đã hết hiệu lực (sessionVersion tăng)
  res.json({ user: auth.user });
}

export function logout(_req: Request, res: Response) {
  clearSessionCookie(res);
  res.status(204).end();
}

export function me(_req: Request, res: Response) {
  res.json({ user: currentUser(res) });
}
