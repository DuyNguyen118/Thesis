import { z } from "zod";
import { FormType, ReviewStatus } from "@/constants";

export const uploadSchema = z.object({
  formType: z.enum(FormType),
  studentId: z.uuid().optional(), // chỉ dùng khi khoa upload hộ (UPLOAD_ROLES có STAFF)
});

/** Giảng viên duyệt (APPROVED) hoặc trả lại (REJECTED, bắt buộc ghi lý do để sinh viên biết cần sửa gì). */
export const reviewSchema = z
  .object({
    status: z.enum([ReviewStatus.APPROVED, ReviewStatus.REJECTED]),
    note: z.string().trim().optional(),
  })
  .refine((b) => b.status !== ReviewStatus.REJECTED || !!b.note, {
    path: ["note"],
    message: "Cần ghi lý do khi yêu cầu nộp lại",
  });

export type UploadBody = z.infer<typeof uploadSchema>;
export type ReviewBody = z.infer<typeof reviewSchema>;
