// Điểm vào backend: middleware chung -> routes -> xử lý lỗi tập trung.
//   routes/      URL -> middleware + controller
//   controllers/ đọc request, kiểm tra dữ liệu, trả response
//   services/    nghiệp vụ (không biết HTTP), ném HttpError khi sai quyền / dữ liệu
//   middleware/  xác thực, upload
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { MulterError } from "multer";
import { config } from "./config";
import { prisma } from "./db";
import { authRoutes } from "./routes/auth.routes";
import { submissionRoutes } from "./routes/submissions.routes";
import { resumePending } from "./services/scanQueue.service";
import { HttpError } from "./utils/httpError";

const app = express();
app.use(cors({ origin: config.webOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Kiểm tra server + kết nối database (chỉ đọc)
app.get("/api/health", async (_req, res) => {
  const rows = await prisma.$queryRaw<{ db: string; user: string }[]>`
    SELECT current_database() AS db, current_user AS "user"`;
  const users = await prisma.user.count();
  res.json({ ok: true, db: rows[0]?.db, dbUser: rows[0]?.user, users });
});

app.use("/api/auth", authRoutes);
app.use("/api/submissions", submissionRoutes);

app.use((_req, res) => res.status(404).json({ error: "Không tìm thấy" }));

// Express 5 tự chuyển lỗi của handler async về đây
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err instanceof MulterError) {
    const msg = err.code === "LIMIT_FILE_SIZE" ? `File quá lớn (tối đa ${config.maxUploadMb} MB)` : err.message;
    return res.status(400).json({ error: msg });
  }
  console.error(err);
  res.status(500).json({ error: config.isProd ? "Lỗi máy chủ" : err.message });
});

app.listen(config.port, () => {
  console.log(`API chạy tại http://localhost:${config.port}`);
  void resumePending();
});
