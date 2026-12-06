import { z } from "zod";
import { FormType } from "@/constants";

export const uploadSchema = z.object({
  formType: z.enum(FormType),
  studentId: z.uuid().optional(), // chỉ dùng khi khoa upload hộ (UPLOAD_ROLES có STAFF)
});

export type UploadBody = z.infer<typeof uploadSchema>;
