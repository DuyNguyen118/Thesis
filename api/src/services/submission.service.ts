// Nghiệp vụ bản nộp: tạo (lưu PDF + đưa vào hàng đợi), danh sách, chi tiết, tìm file kết quả.
// Ném HttpError khi sai quyền / sai dữ liệu; không biết gì về request/response.
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { config } from "../config";
import { prisma } from "../config/database";
import type { SessionUser } from "../types";
import { badRequest, forbidden, notFound } from "../utils/httpError";
import { canSeeStudent, canUpload, studentScope } from "./access.service";
import { enqueue } from "./scanQueue.service";

export interface NewSubmission {
  formType: "M02" | "M03";
  studentId?: string | undefined; // bắt buộc khi khoa upload hộ
  originalName: string;
  pdf: Buffer;
}

export async function createSubmission(user: SessionUser, input: NewSubmission) {
  if (!canUpload(user)) throw forbidden("Vai trò này không được upload");
  if (!input.pdf.subarray(0, 5).toString("latin1").startsWith("%PDF")) throw badRequest("File không phải PDF");

  const student =
    user.role === "STUDENT"
      ? await prisma.student.findUnique({ where: { userId: user.id } })
      : input.studentId
        ? await prisma.student.findUnique({ where: { id: input.studentId } })
        : null;
  if (!student) throw badRequest("Không tìm thấy hồ sơ sinh viên (khoa upload hộ cần studentId)");
  if (!canSeeStudent(user, student)) throw forbidden("Không có quyền với sinh viên này");

  const sub = await prisma.submission.create({
    data: {
      studentId: student.id,
      formType: input.formType,
      uploadedById: user.id,
      originalName: input.originalName,
      pdfPath: "", // cập nhật ngay sau khi có id
      outDir: "",
    },
  });
  const rel = path.posix.join("submissions", String(sub.id)); // lưu trong DB dạng "/", không phụ thuộc Windows
  await fs.mkdir(path.join(config.storageDir, rel), { recursive: true });
  await fs.writeFile(path.join(config.storageDir, rel, "original.pdf"), input.pdf);
  const saved = await prisma.submission.update({
    where: { id: sub.id },
    data: { pdfPath: path.posix.join(rel, "original.pdf"), outDir: path.posix.join(rel, "out") },
  });
  enqueue(saved.id);
  return saved;
}

/** Bản nộp người dùng được xem (không kèm result JSON cho nhẹ). */
export function listSubmissions(user: SessionUser) {
  return prisma.submission.findMany({
    where: { student: studentScope(user) },
    omit: { result: true },
    include: { student: { select: { id: true, studentCode: true, fullName: true } } },
    orderBy: { createdAt: "desc" },
  });
}

/** Bản nộp kèm sinh viên; 404 nếu không có hoặc không được xem (không lộ là có tồn tại). */
export async function getVisibleSubmission(user: SessionUser, id: string) {
  // id sai định dạng UUID -> 404 như không tồn tại (Postgres sẽ báo lỗi nếu đưa chuỗi bất kỳ vào cột uuid)
  const sub = z.uuid().safeParse(id).success
    ? await prisma.submission.findUnique({ where: { id }, include: { student: true } })
    : null;
  if (!sub || !canSeeStudent(user, sub.student)) throw notFound();
  return sub;
}

export async function getSubmissionDetail(user: SessionUser, id: string) {
  const submission = await getVisibleSubmission(user, id);
  // 1 dòng câu trả lời theo loại biểu mẫu; null khi chưa quét xong
  const answers =
    submission.formType === "M02"
      ? await prisma.m02Answers.findUnique({ where: { submissionId: id } })
      : await prisma.m03Answers.findUnique({ where: { submissionId: id } });
  return { submission, answers };
}

/** Đường dẫn tuyệt đối của ảnh trang / ảnh cắt; chặn "../" thoát khỏi thư mục kết quả, chỉ cho .jpg/.png. */
export async function resolveResultFile(user: SessionUser, id: string, parts: string[]) {
  const sub = await getVisibleSubmission(user, id);
  const outDir = path.resolve(config.storageDir, sub.outDir);
  const file = path.resolve(outDir, ...parts);
  if (!file.startsWith(outDir + path.sep) || !/\.(jpg|png)$/i.test(file)) throw badRequest("Đường dẫn không hợp lệ");
  return file;
}
