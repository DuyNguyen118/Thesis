// /api/auth
import { Router } from "express";
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from "@/constants";
import * as auth from "@/controllers/auth.controller";
import { currentUser, requireAuthAllowTempPassword } from "@/middlewares/auth.middleware";
import { limitFailedAttempts } from "@/middlewares/rateLimit.middleware";
import { validateBody } from "@/middlewares/validate.middleware";
import { changePasswordSchema, lecturerLoginSchema, studentLoginSchema } from "@/validators/auth.validator";

export const authRoutes = Router();

// Sai 5 lần -> khóa 15 phút. Login đếm theo IP + MSSV / email (sinh viên chung mạng trường không khóa lẫn nhau);
// đổi mật khẩu đếm theo tài khoản.
const loginLimit = (name: string, field: "studentId" | "email") =>
  limitFailedAttempts(name, (req) => {
    const account = req.body?.[field];
    return `${req.ip ?? "?"}:${typeof account === "string" ? account.trim().toLowerCase() : ""}`;
  });
const changePasswordLimit = limitFailedAttempts("change-password", (_req, res) => currentUser(res).id);

// 2 web riêng: web sinh viên và web giảng viên (khoa dùng chung với giảng viên)
authRoutes.post(
  "/login/student",
  loginLimit("login-student", "studentId"),
  validateBody(studentLoginSchema, "Vui lòng nhập MSSV và mật khẩu"),
  auth.loginStudent,
);
authRoutes.post(
  "/login/lecturer",
  loginLimit("login-lecturer", "email"),
  validateBody(lecturerLoginSchema, "Vui lòng nhập đúng email và mật khẩu"),
  auth.loginLecturer,
);
authRoutes.post("/logout", auth.logout);
// 2 route này vẫn dùng được khi còn mật khẩu tạm (giao diện đọc user.mustChangePassword để chuyển sang trang đổi mật khẩu)
authRoutes.get("/me", requireAuthAllowTempPassword, auth.me);
authRoutes.post(
  "/change-password",
  requireAuthAllowTempPassword,
  changePasswordLimit,
  validateBody(changePasswordSchema, `Mật khẩu mới cần từ ${PASSWORD_MIN_LENGTH} ký tự, tối đa ${PASSWORD_MAX_BYTES} byte`),
  auth.changePassword,
);
