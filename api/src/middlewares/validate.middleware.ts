// Kiểm tra req.body bằng schema zod. Sai -> 400 { error: message, details: [{ path, message }] } để giao diện
// chỉ ra đúng trường / dòng sai (ví dụ "students.236.email"); đúng -> req.body là dữ liệu đã chuẩn hóa.
import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import { badRequest } from "@/utils";

export function validateBody(schema: z.ZodType, message: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
      return next(badRequest(message, details));
    }
    req.body = parsed.data;
    next();
  };
}
