// Gom mọi route dưới /api (gắn ở app.ts).
import { Router } from "express";
import { config } from "@/config";
import { authRoutes } from "@/routes/auth.routes";
import { docsRoutes } from "@/routes/docs.routes";
import { healthRoutes } from "@/routes/health.routes";
import { studentRoutes } from "@/routes/student.routes";
import { submissionRoutes } from "@/routes/submission.routes";

export const apiRoutes = Router();

// /docs, /docs.json: chỉ bật khi dev, production trả 404
if (!config.isProd) apiRoutes.use(docsRoutes);

apiRoutes.use("/health", healthRoutes);
apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/students", studentRoutes);
apiRoutes.use("/submissions", submissionRoutes);
