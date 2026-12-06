import { z } from "zod";
import { MAX_STUDENTS_PER_REQUEST } from "@/constants";

// .toUpperCase() / .toLowerCase() thay cho .transform(): vẫn chuẩn hóa giá trị nhưng Swagger (z.toJSONSchema) đọc được
const studentInput = z.object({
  studentCode: z.string().trim().toUpperCase().min(1).max(32), // MSSV, ví dụ ITITIU00001
  fullName: z.string().trim().min(1).max(200),
  email: z.email().toLowerCase().max(254), // email đăng nhập
  term: z.string().trim().max(32).optional(), // đợt thực tập, ví dụ "2026-HK1"
  company: z.string().trim().max(200).optional(),
  supervisorId: z.uuid().optional(), // users.id của giảng viên hướng dẫn (role LECTURER)
});

/** Khoa nhập danh sách sinh viên: 1..MAX_STUDENTS_PER_REQUEST sinh viên / lần. */
export const createStudentsSchema = z.object({
  students: z.array(studentInput).min(1).max(MAX_STUDENTS_PER_REQUEST),
});

export type StudentInput = z.infer<typeof studentInput>;
export type CreateStudentsBody = z.infer<typeof createStudentsSchema>;
