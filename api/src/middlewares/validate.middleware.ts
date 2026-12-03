// Kiểm tra req.body bằng schema zod; sai -> 400 { error: message }, đúng -> req.body là dữ liệu đã chuẩn hóa.
import type { NextFunction, Request, Response } from "express";
import type { z } from "zod";
import { badRequest } from "../utils/httpError";

export function validateBody(schema: z.ZodType, message: string) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return next(badRequest(message));
    req.body = parsed.data;
    next();
  };
}
