// Controller bản nộp: file và body đã được uploadPdf + validateBody kiểm tra; gọi service, trả response.
import type { Request, Response } from "express";
import { currentUser } from "@/middlewares/auth.middleware";
import { queueState } from "@/services/scanQueue.service";
import {
  createSubmission,
  getSubmissionDetail,
  listSubmissions,
  resolveResultFile,
  reviewSubmission,
} from "@/services/submission.service";
import type { ReviewBody, UploadBody } from "@/validators/submission.validator";

export async function upload(req: Request, res: Response) {
  const body = req.body as UploadBody;
  const file = req.file!; // uploadPdf đã bảo đảm có file
  const submission = await createSubmission(currentUser(res), {
    formType: body.formType,
    studentId: body.studentId,
    originalName: file.originalname,
    pdf: file.buffer,
  });
  res.status(201).json({ submission });
}

export async function list(_req: Request, res: Response) {
  res.json({ submissions: await listSubmissions(currentUser(res)) });
}

export async function detail(req: Request, res: Response) {
  res.json(await getSubmissionDetail(currentUser(res), String(req.params.id)));
}

export async function review(req: Request, res: Response) {
  const submission = await reviewSubmission(currentUser(res), String(req.params.id), req.body as ReviewBody);
  res.json({ submission });
}

// GET /:id/files/pages/p1.jpg, /:id/files/crops/company_seal.png
export async function file(req: Request, res: Response) {
  const parts = (req.params as unknown as { path: string[] }).path;
  const abs = await resolveResultFile(currentUser(res), String(req.params.id), parts);
  res.sendFile(abs, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: "Không có file" });
  });
}

export function queue(_req: Request, res: Response) {
  res.json(queueState());
}
