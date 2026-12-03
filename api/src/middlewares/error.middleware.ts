// 404 cho URL không có route + xử lý lỗi tập trung (Express 5 tự chuyển lỗi của handler async về đây).
import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { config } from "../config";
import { HttpError } from "../utils/httpError";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: "Không tìm thấy" });
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof MulterError) {
    const msg = err.code === "LIMIT_FILE_SIZE" ? `File quá lớn (tối đa ${config.maxUploadMb} MB)` : err.message;
    return res.status(400).json({ error: msg });
  }
  console.error(err);
  res.status(500).json({ error: config.isProd ? "Lỗi máy chủ" : err.message });
}
