// Ứng dụng Express: middleware chung -> routes -> 404 -> xử lý lỗi tập trung. Không listen ở đây (xem server.ts).
//   config/       biến môi trường, PrismaClient
//   routes/       URL -> middleware + controller (routes/index.ts gom tất cả dưới /api)
//   middlewares/  xác thực, upload, kiểm tra dữ liệu, xử lý lỗi
//   validators/   schema zod cho body
//   controllers/  đọc request đã kiểm tra, gọi service, trả response
//   services/     nghiệp vụ (không biết HTTP), ném HttpError khi sai quyền / dữ liệu
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { config } from "@/config";
import { errorHandler, notFoundHandler } from "@/middlewares/error.middleware";
import { apiRoutes } from "@/routes";

export const app = express();

app.use(cors({ origin: config.webOrigins, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use("/api", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
