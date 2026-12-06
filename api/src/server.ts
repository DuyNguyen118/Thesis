// Điểm vào backend: mở cổng, quét tiếp các bản nộp còn dở, đóng kết nối DB khi tắt.
import { app } from "@/app";
import { config } from "@/config";
import { prisma } from "@/config/database";
import { resumePending } from "@/services/scanQueue.service";

const server = app.listen(config.port, () => {
  console.log(`API chạy tại http://localhost:${config.port} (${config.isProd ? "production" : "development"})`);
  console.log(
    config.isProd ? "Swagger: tắt (production)" : `Swagger: http://localhost:${config.port}/api/docs`,
  );
  void resumePending();
});

function shutdown() {
  server.close(() => void prisma.$disconnect().finally(() => process.exit(0)));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
