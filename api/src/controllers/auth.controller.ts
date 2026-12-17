// Controller đăng nhập: body đã được validateBody kiểm tra; gọi service, đặt cookie, trả JSON.
import type { Request, Response } from "express";
import { currentUser } from "@/middlewares/auth.middleware";
import {
  type AuthResult,
  changePassword as changeOwnPassword,
  verifyLecturer,
  verifyStudent,
} from "@/services/auth.service";
import { clearSessionCookie, setSessionCookie, unauthorized } from "@/utils";
import type { ChangePasswordBody, LecturerLoginBody, StudentLoginBody } from "@/validators/auth.validator";

// Cùng một thông báo cho "sai tài khoản" và "sai mật khẩu" để không lộ MSSV / email nào tồn tại
export async function loginStudent(req: Request, res: Response) {
  const auth = await verifyStudent(req.body as StudentLoginBody);
  if (!auth) throw unauthorized("Sai MSSV hoặc mật khẩu");
  startSession(res, auth);
}

export async function loginLecturer(req: Request, res: Response) {
  const auth = await verifyLecturer(req.body as LecturerLoginBody);
  if (!auth) throw unauthorized("Sai email hoặc mật khẩu");
  startSession(res, auth);
}

function startSession(res: Response, auth: AuthResult) {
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
