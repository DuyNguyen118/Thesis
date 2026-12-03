// Đọc cấu hình từ api/.env một chỗ, báo lỗi sớm nếu thiếu.
import "dotenv/config";
import path from "node:path";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Thiếu biến môi trường ${name} trong api/.env`);
  return v;
}

const apiRoot = path.resolve(__dirname, "../..");

export const config = {
  port: Number(process.env.PORT ?? 4000),
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
  jwtSecret: required("JWT_SECRET"),
  jwtExpires: "8h",
  cookieName: "thesis_session",
  isProd: process.env.NODE_ENV === "production",
  // đường dẫn trong .env tính từ thư mục api/
  python: path.resolve(apiRoot, process.env.PYTHON ?? "../.venv/Scripts/python.exe"),
  extractScript: path.resolve(apiRoot, process.env.EXTRACT_SCRIPT ?? "../scanner/extract.py"),
  storageDir: path.resolve(apiRoot, process.env.STORAGE_DIR ?? "../storage"),
  repoRoot: path.resolve(apiRoot, ".."),
  // Ai được upload: đã chốt với GVHD (2026-12-03) sinh viên tự nộp M02/M03 của mình.
  // Thêm STAFF vào UPLOAD_ROLES nếu sau này cần khoa upload hộ.
  uploadRoles: (process.env.UPLOAD_ROLES ?? "STUDENT").split(",").map((s) => s.trim()),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 30),
  scanTimeoutMs: Number(process.env.SCAN_TIMEOUT_S ?? 300) * 1000,
};
