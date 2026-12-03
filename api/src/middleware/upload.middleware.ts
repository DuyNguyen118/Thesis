// Nhận một file PDF (trường "file") vào bộ nhớ, giới hạn MAX_UPLOAD_MB. Kiểm tra nội dung %PDF ở service.
import multer from "multer";
import { config } from "../config";

export const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype === "application/pdf" || /\.pdf$/i.test(file.originalname)),
}).single("file");
