// Gom mọi route dưới /api (gắn ở app.ts).
import { Router } from "express";
import { config } from "../config";
import { authRoutes } from "./auth.routes";
import { docsRoutes } from "./docs.routes";
import { healthRoutes } from "./health.routes";
import { submissionRoutes } from "./submission.routes";

export const apiRoutes = Router();

// /docs, /docs.json: chỉ bật khi dev (NODE_ENV khác "production"), production trả 404
if (!config.isProd) apiRoutes.use(docsRoutes);

apiRoutes.use("/health", healthRoutes);
apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/submissions", submissionRoutes);
