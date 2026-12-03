// Controller bản nộp: đọc request (params, body, file), gọi service, trả response.
import type { Request, Response } from "express";
import { z } from "zod";
import { currentUser } from "../middleware/auth.middleware";
import { queueState } from "../services/scanQueue.service";
import {
  createSubmission,
  getSubmissionDetail,
  listSubmissions,
  resolveResultFile,
} from "../services/submission.service";

const uploadBody = z.object({
  formType: z.enum(["M02", "M03"]),
  studentId: z.coerce.number().int().positive().optional(), // bắt buộc khi khoa upload hộ
});

export async function upload(req: Request, res: Response) {
  if (!req.file) return res.status(400).json({ error: "Cần một file PDF (trường 'file')" });
  const body = uploadBody.safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: "formType phải là M02 hoặc M03" });
  const submission = await createSubmission(currentUser(res), {
    formType: body.data.formType,
    studentId: body.data.studentId,
    originalName: req.file.originalname,
    pdf: req.file.buffer,
  });
  res.status(201).json({ submission });
}

export async function list(_req: Request, res: Response) {
  res.json({ submissions: await listSubmissions(currentUser(res)) });
}

export async function detail(req: Request, res: Response) {
  res.json(await getSubmissionDetail(currentUser(res), Number(req.params.id)));
}

// GET /:id/files/pages/p1.jpg, /:id/files/crops/company_seal.png
export async function file(req: Request, res: Response) {
  const parts = (req.params as unknown as { path: string[] }).path;
  const abs = await resolveResultFile(currentUser(res), Number(req.params.id), parts);
  res.sendFile(abs, (err) => {
    if (err && !res.headersSent) res.status(404).json({ error: "Không có file" });
  });
}

export function queue(_req: Request, res: Response) {
  res.json(queueState());
}
