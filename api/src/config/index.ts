// Đọc và kiểm tra cấu hình từ api/.env một chỗ: sai / thiếu thì dừng ngay khi khởi động, báo rõ biến nào.
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { Role } from "@/constants";

/** Thư mục api/: đi ngược lên tới chỗ có package.json (đúng cả khi chạy src/ bằng tsx lẫn dist/src/ sau build). */
function findApiRoot(start: string): string {
  for (let dir = start; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, "package.json"))) return dir;
    if (path.dirname(dir) === dir) throw new Error(`Không tìm thấy package.json từ ${start}`);
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).optional(),
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(4000),
  // các web được gọi API, cách nhau bằng dấu phẩy: web-student (3000), web-lecturer (3001)
  WEB_ORIGIN: z
    .string()
    .default("http://localhost:3000,http://localhost:3001")
    .transform((s) => s.split(",").map((o) => o.trim()))
    .pipe(z.array(z.url()).min(1)),
  // ≥ 32 ký tự: khóa ký JWT ngắn có thể bị dò ngược. Tạo bằng:
  //   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  JWT_SECRET: z.string().min(32),
  PYTHON: z.string().default("../.venv/Scripts/python.exe"),
  // module Python của bộ quét, chạy bằng `python -m` từ thư mục gốc repo
  EXTRACT_MODULE: z.string().default("scanner.pipeline.extract"),
  STORAGE_DIR: z.string().default("../storage"),
  UPLOAD_ROLES: z
    .string()
    .default(Role.STUDENT)
    .transform((s) => s.split(",").map((r) => r.trim()))
    .pipe(z.array(z.enum(Role)).min(1)),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(30),
  SCAN_TIMEOUT_S: z.coerce.number().positive().default(300),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
  throw new Error(`Cấu hình api/.env không hợp lệ:\n${lines.join("\n")}`);
}
const env = parsed.data;
const apiRoot = findApiRoot(__dirname);

export const config = {
  databaseUrl: env.DATABASE_URL,
  port: env.PORT,
  webOrigins: env.WEB_ORIGIN,
  jwtSecret: env.JWT_SECRET,
  // Không đặt NODE_ENV: chạy bản build (dist/*.js) = production, chạy mã nguồn bằng tsx (*.ts) = dev.
  // Production: tắt Swagger, ẩn chi tiết lỗi 500, cookie Secure.
  isProd: env.NODE_ENV ? env.NODE_ENV === "production" : !__filename.endsWith(".ts"),
  // đường dẫn trong .env tính từ thư mục api/
  python: path.resolve(apiRoot, env.PYTHON),
  extractModule: env.EXTRACT_MODULE,
  storageDir: path.resolve(apiRoot, env.STORAGE_DIR),
  repoRoot: path.resolve(apiRoot, ".."),
  // Ai được upload: đã chốt với GVHD (2026-12-03) sinh viên tự nộp M02/M03 của mình.
  // Thêm STAFF vào UPLOAD_ROLES nếu sau này cần khoa upload hộ.
  uploadRoles: env.UPLOAD_ROLES,
  maxUploadMb: env.MAX_UPLOAD_MB,
  scanTimeoutMs: env.SCAN_TIMEOUT_S * 1000,
};
