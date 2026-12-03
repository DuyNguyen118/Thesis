import { z } from "zod";

export const uploadSchema = z.object({
  formType: z.enum(["M02", "M03"]),
  studentId: z.coerce.number().int().positive().optional(), // chỉ dùng khi khoa upload hộ (UPLOAD_ROLES có STAFF)
});
export type UploadBody = z.infer<typeof uploadSchema>;
