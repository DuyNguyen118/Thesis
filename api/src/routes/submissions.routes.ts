// /api/submissions  (mọi route cần đăng nhập; phạm vi xem do access.service quyết định)
import { Router } from "express";
import * as submissions from "../controllers/submissions.controller";
import { requireAuth } from "../middleware/auth.middleware";
import { uploadPdf } from "../middleware/upload.middleware";

export const submissionRoutes = Router();
submissionRoutes.use(requireAuth);

submissionRoutes.get("/queue", submissions.queue);
submissionRoutes.post("/", uploadPdf, submissions.upload);
submissionRoutes.get("/", submissions.list);
submissionRoutes.get("/:id", submissions.detail);
submissionRoutes.get("/:id/files/*path", submissions.file);
