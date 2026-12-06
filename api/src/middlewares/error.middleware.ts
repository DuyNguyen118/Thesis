// 404 cho URL không có route + xử lý lỗi tập trung (Express 5 tự chuyển lỗi của handler async về đây).
// Response lỗi luôn có dạng { error, details? }; lỗi 500 ở production không trả chi tiết (tránh lộ thông tin DB / đường dẫn).
import type { NextFunction, Request, Response } from "express";
import { MulterError } from "multer";
import { config } from "@/config";
import { HttpError } from "@/utils";

// Lỗi đọc body của express.json() (body-parser): có `type`, không phải HttpError
const BODY_PARSER_ERRORS: Record<string, { status: number; message: string }> = {
  "entity.parse.failed": { status: 400, message: "Body không phải JSON hợp lệ" },
  "entity.too.large": { status: 413, message: "Body quá lớn" },
  "encoding.unsupported": { status: 415, message: "Bảng mã của body không được hỗ trợ" },
};

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: "Không tìm thấy" });
}

export function errorHandler(err: Error, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });

  if (err instanceof MulterError) {
    const msg = err.code === "LIMIT_FILE_SIZE" ? `File quá lớn (tối đa ${config.maxUploadMb} MB)` : err.message;
    return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: msg });
  }

  const bodyError = BODY_PARSER_ERRORS[(err as { type?: string }).type ?? ""];
  if (bodyError) return res.status(bodyError.status).json({ error: bodyError.message });

  console.error(err);
  res.status(500).json({ error: config.isProd ? "Lỗi máy chủ" : err.message });
}
