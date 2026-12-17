import { z } from "zod";
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from "@/constants";
import { fitsBcrypt } from "@/utils";

/** Web sinh viên: đăng nhập bằng MSSV. */
export const studentLoginSchema = z.object({
  studentId: z.string().trim().toUpperCase().min(1).max(32), // MSSV = students.student_code
  password: z.string().min(1),
});

export type StudentLoginBody = z.infer<typeof studentLoginSchema>;

/** Web giảng viên (và khoa): đăng nhập bằng email. */
export const lecturerLoginSchema = z.object({
  email: z.email().toLowerCase(),
  password: z.string().min(1),
});

export type LecturerLoginBody = z.infer<typeof lecturerLoginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(PASSWORD_MIN_LENGTH)
    .refine(fitsBcrypt, `Tối đa ${PASSWORD_MAX_BYTES} byte`),
});

export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;
