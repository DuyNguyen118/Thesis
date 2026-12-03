// Nhận một file PDF (trường "file") vào bộ nhớ, giới hạn MAX_UPLOAD_MB. Kiểm tra nội dung %PDF ở service.
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { config } from "../config";
import { badRequest } from "../utils/httpError";

const singlePdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype === "application/pdf" || /\.pdf$/i.test(file.originalname)),
}).single("file");

function requireFile(req: Request, _res: Response, next: NextFunction) {
  if (!req.file) return next(badRequest("Cần một file PDF (trường 'file')"));
  next();
}

export const uploadPdf = [singlePdf, requireFile];
