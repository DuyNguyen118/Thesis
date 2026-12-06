import { z } from "zod";
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from "@/constants";
import { fitsBcrypt } from "@/utils";

export const loginSchema = z.object({
  email: z.email().toLowerCase(),
  password: z.string().min(1),
});

export type LoginBody = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(PASSWORD_MIN_LENGTH)
    .refine(fitsBcrypt, `Tối đa ${PASSWORD_MAX_BYTES} byte`),
});

export type ChangePasswordBody = z.infer<typeof changePasswordSchema>;
