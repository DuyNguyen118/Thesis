// Nghiệp vụ bản nộp: tạo (lưu PDF + đưa vào hàng đợi), danh sách, chi tiết, tìm file kết quả.
// Ném HttpError khi sai quyền / sai dữ liệu; không biết gì về request/response.
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "@/config";
import { prisma } from "@/config/database";
import { FormType, ReviewStatus, Role, ScanStatus, STUDENT_BRIEF_SELECT } from "@/constants";
import { canSeeStudent, canUpload, studentScope } from "@/services/access.service";
import { enqueue } from "@/services/scanQueue.service";
import type { SessionUser } from "@/types";
import { badRequest, conflict, forbidden, isUuid, notFound } from "@/utils";
import type { ReviewBody } from "@/validators/submission.validator";

export interface NewSubmission {
  formType: FormType;
  studentId?: string | undefined; // bắt buộc khi khoa upload hộ
  originalName: string;
  pdf: Buffer;
}

/** Cột nội bộ (đường dẫn file trên máy chủ): không bao giờ trả ra API. */
const PRIVATE_FIELDS = { pdfPath: true, outDir: true } as const;

function toPublic<T extends { pdfPath: string; outDir: string }>(sub: T): Omit<T, "pdfPath" | "outDir"> {
  const { pdfPath: _pdfPath, outDir: _outDir, ...rest } = sub;
  return rest;
}

/** Không nhận bản nộp mới khi bản mới nhất của biểu mẫu này đã được duyệt (báo cáo hoàn thành) hoặc chưa quét xong. */
async function assertCanSubmit(studentId: string, formType: FormType) {
  const latest = await prisma.submission.findFirst({
    where: { studentId, formType },
    orderBy: { createdAt: "desc" },
    select: { reviewStatus: true, scanStatus: true },
  });
  if (latest?.reviewStatus === ReviewStatus.APPROVED) {
    throw conflict(`Báo cáo ${formType} đã được giảng viên duyệt, không thể nộp lại`);
  }
  if (latest?.scanStatus === ScanStatus.QUEUED || latest?.scanStatus === ScanStatus.SCANNING) {
    throw conflict(`Bản nộp ${formType} trước đang được quét, vui lòng chờ quét xong rồi nộp lại`);
  }
}

export async function createSubmission(user: SessionUser, input: NewSubmission) {
  if (!canUpload(user)) throw forbidden("Vai trò này không được upload");
  if (!input.pdf.subarray(0, 5).toString("latin1").startsWith("%PDF")) throw badRequest("File không phải PDF");

  const student =
    user.role === Role.STUDENT
      ? await prisma.student.findUnique({ where: { userId: user.id } })
      : input.studentId
        ? await prisma.student.findUnique({ where: { id: input.studentId } })
        : null;
  if (!student) throw badRequest("Không tìm thấy hồ sơ sinh viên (khoa upload hộ cần studentId)");
  if (!canSeeStudent(user, student)) throw forbidden("Không có quyền với sinh viên này");
  await assertCanSubmit(student.id, input.formType);

  // id do Postgres sinh nên phải tạo dòng trước rồi mới biết thư mục lưu file
  const sub = await prisma.submission.create({
    data: {
      studentId: student.id,
      formType: input.formType,
      uploadedById: user.id,
      originalName: input.originalName,
      pdfPath: "",
      outDir: "",
    },
  });
  const rel = path.posix.join("submissions", sub.id); // lưu trong DB dạng "/", không phụ thuộc Windows
  const dir = path.join(config.storageDir, rel);
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "original.pdf"), input.pdf);
    const saved = await prisma.submission.update({
      where: { id: sub.id },
      data: { pdfPath: path.posix.join(rel, "original.pdf"), outDir: path.posix.join(rel, "out") },
    });
    enqueue(saved.id);
    return toPublic(saved);
  } catch (e) {
    // ghi file lỗi: xóa dòng vừa tạo để không còn bản nộp "mồ côi" (QUEUED nhưng không có PDF)
    await prisma.submission.delete({ where: { id: sub.id } }).catch(() => undefined);
    await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    throw e;
  }
}

/** Bản nộp người dùng được xem (không kèm result JSON cho nhẹ). */
export function listSubmissions(user: SessionUser) {
  return prisma.submission.findMany({
    where: { student: studentScope(user) },
    omit: { ...PRIVATE_FIELDS, result: true },
    include: { student: { select: STUDENT_BRIEF_SELECT } },
    orderBy: { createdAt: "desc" },
  });
}

/** Bản nộp kèm sinh viên; 404 nếu không có hoặc không được xem (không lộ là có tồn tại). */
async function getVisibleSubmission(user: SessionUser, id: string) {
  const sub = isUuid(id) ? await prisma.submission.findUnique({ where: { id }, include: { student: true } }) : null;
  if (!sub || !canSeeStudent(user, sub.student)) throw notFound();
  return sub;
}

export async function getSubmissionDetail(user: SessionUser, id: string) {
  const submission = await getVisibleSubmission(user, id);
  // 1 dòng câu trả lời theo loại biểu mẫu; null khi chưa quét xong
  const answers =
    submission.formType === FormType.M02
      ? await prisma.m02Answers.findUnique({ where: { submissionId: id } })
      : await prisma.m03Answers.findUnique({ where: { submissionId: id } });
  return { submission: toPublic(submission), answers };
}

/**
 * Giảng viên hướng dẫn duyệt / trả lại bản nộp. Chỉ duyệt bản mới nhất của (sinh viên, biểu mẫu) vì trạng thái
 * báo cáo sinh viên thấy lấy từ bản đó; bản quét lỗi (FAILED) chỉ có thể trả lại.
 */
export async function reviewSubmission(user: SessionUser, id: string, input: ReviewBody) {
  const sub = await getVisibleSubmission(user, id);
  if (sub.scanStatus === ScanStatus.QUEUED || sub.scanStatus === ScanStatus.SCANNING) {
    throw badRequest("Bản nộp chưa quét xong");
  }
  if (input.status === ReviewStatus.APPROVED && sub.scanStatus !== ScanStatus.DONE) {
    throw badRequest("Bản quét bị lỗi: chỉ có thể yêu cầu nộp lại");
  }

  const latest = await prisma.submission.findFirst({
    where: { studentId: sub.studentId, formType: sub.formType },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (latest?.id !== sub.id) throw conflict("Sinh viên đã nộp bản mới hơn: hãy duyệt bản mới nhất");

  return prisma.submission.update({
    where: { id: sub.id },
    data: {
      reviewStatus: input.status,
      reviewNote: input.note || null,
      reviewedById: user.id,
      reviewedAt: new Date(),
    },
    omit: { ...PRIVATE_FIELDS, result: true },
  });
}

/** Đường dẫn tuyệt đối của ảnh trang / ảnh cắt; chặn "../" thoát khỏi thư mục kết quả, chỉ cho .jpg/.png. */
export async function resolveResultFile(user: SessionUser, id: string, parts: string[]) {
  const sub = await getVisibleSubmission(user, id);
  const outDir = path.resolve(config.storageDir, sub.outDir);
  const file = path.resolve(outDir, ...parts);
  if (!file.startsWith(outDir + path.sep) || !/\.(jpg|png)$/i.test(file)) throw badRequest("Đường dẫn không hợp lệ");
  return file;
}
