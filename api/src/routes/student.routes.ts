// /api/students  (sinh viên: xem hồ sơ của mình; khoa: nhập danh sách sinh viên, tạo tài khoản, đặt lại mật khẩu)
import { Router } from "express";
import { MAX_STUDENTS_PER_REQUEST, Role } from "@/constants";
import * as students from "@/controllers/student.controller";
import { requireAuth, requireRole } from "@/middlewares/auth.middleware";
import { validateBody } from "@/middlewares/validate.middleware";
import { createStudentsSchema } from "@/validators/student.validator";

export const studentRoutes = Router();
studentRoutes.use(requireAuth);

studentRoutes.get("/me", requireRole(Role.STUDENT), students.me);

// Mọi route bên dưới chỉ dành cho khoa
studentRoutes.use(requireRole(Role.STAFF));

studentRoutes.post(
  "/",
  validateBody(
    createStudentsSchema,
    `Danh sách không hợp lệ: 1..${MAX_STUDENTS_PER_REQUEST} sinh viên, mỗi dòng cần studentCode, fullName, email`,
  ),
  students.create,
);
studentRoutes.post("/:id/reset-password", students.resetPassword);
