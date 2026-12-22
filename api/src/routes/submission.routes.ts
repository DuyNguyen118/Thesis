// /api/submissions  (mọi route cần đăng nhập; phạm vi xem do access.service quyết định)
import { Router } from "express";
import { Role } from "@/constants";
import * as submissions from "@/controllers/submission.controller";
import { requireAuth, requireRole } from "@/middlewares/auth.middleware";
import { uploadPdf } from "@/middlewares/upload.middleware";
import { validateBody } from "@/middlewares/validate.middleware";
import { reviewSchema, uploadSchema } from "@/validators/submission.validator";

export const submissionRoutes = Router();
submissionRoutes.use(requireAuth);

submissionRoutes.get("/queue", submissions.queue);
submissionRoutes.post("/", uploadPdf, validateBody(uploadSchema, "formType phải là M02 hoặc M03"), submissions.upload);
submissionRoutes.get("/", submissions.list);
submissionRoutes.get("/:id", submissions.detail);
submissionRoutes.patch(
  "/:id/review",
  requireRole(Role.LECTURER),
  validateBody(reviewSchema, "status phải là APPROVED hoặc REJECTED; REJECTED cần note"),
  submissions.review,
);
submissionRoutes.get("/:id/files/*path", submissions.file);
