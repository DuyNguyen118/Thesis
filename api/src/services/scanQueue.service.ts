// Hàng đợi quét trong tiến trình: mỗi lần MỘT file (laptop 8GB, mỗi file ~10-30 giây).
// Gọi: python scanner/extract.py <pdf> --out <dir> --form M02|M03  (xem docstring của extract.py)
// Mã thoát extract.py: 0 xong, 2 lỗi đầu vào, 3 không nhận ra biểu mẫu (result.json vẫn có).
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "@/config";
import { prisma } from "@/config/database";
import { FormType } from "@/constants";
import { toM02Row, toM03Row } from "@/services/answers.mapping";

const queue: string[] = []; // id bản nộp (UUID)
let running = false;

// scanError được trả cho sinh viên / giảng viên: chỉ lưu câu dành cho người dùng, không lưu traceback / đường dẫn
// trên máy chủ (chi tiết ghi ra console của server).
const SCAN_ERROR_SYSTEM = "Lỗi hệ thống khi quét, vui lòng thử lại sau hoặc báo khoa";
const SCAN_ERROR_BAD_PDF = "Không đọc được file PDF (file hỏng hoặc không đúng định dạng), vui lòng scan và nộp lại";
const SCAN_ERROR_UNKNOWN_FORM = "Không nhận ra loại biểu mẫu";
const EXIT_BAD_INPUT = 2; // extract.py: lỗi đầu vào (PDF hỏng / không mở được)

export function enqueue(submissionId: string) {
  if (!queue.includes(submissionId)) queue.push(submissionId);
  void pump();
}

/** Khi server khởi động: quét tiếp các bản còn dở (server bị tắt giữa chừng). */
export async function resumePending() {
  await prisma.submission.updateMany({ where: { scanStatus: "SCANNING" }, data: { scanStatus: "QUEUED" } });
  const pending = await prisma.submission.findMany({
    where: { scanStatus: "QUEUED" },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  pending.forEach((p) => enqueue(p.id));
  if (pending.length) console.log(`Hàng đợi: quét tiếp ${pending.length} bản nộp`);
}

export function queueState() {
  return { running, waiting: queue.length };
}

async function pump() {
  if (running) return;
  running = true;
  try {
    while (queue.length) {
      const id = queue.shift()!;
      try {
        await scanOne(id);
      } catch (e) {
        console.error(`Quét bản nộp ${id} lỗi:`, e);
        await prisma.submission
          .update({ where: { id }, data: { scanStatus: "FAILED", scanError: SCAN_ERROR_SYSTEM } })
          .catch(() => undefined);
      }
    }
  } finally {
    running = false;
  }
}

function runExtract(args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(config.python, [config.extractScript, ...args], {
      cwd: config.repoRoot,
      env: { ...process.env, PYTHONIOENCODING: "utf-8", OMP_THREAD_LIMIT: "1" },
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const timer = setTimeout(() => child.kill(), config.scanTimeoutMs);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(new Error(`Không chạy được Python (${config.python}): ${e.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

async function scanOne(id: string) {
  const sub = await prisma.submission.findUnique({ where: { id } });
  if (!sub || sub.scanStatus === "DONE") return;
  await prisma.submission.update({ where: { id }, data: { scanStatus: "SCANNING", scanError: null } });

  const pdf = path.join(config.storageDir, sub.pdfPath);
  const outDir = path.join(config.storageDir, sub.outDir);
  console.log(`Quét bản nộp ${id} (${sub.formType}) ...`);
  const { code, stdout, stderr } = await runExtract([pdf, "--out", outDir, "--form", sub.formType]);

  let result: any = null;
  try {
    result = JSON.parse(await fs.readFile(path.join(outDir, "result.json"), "utf-8"));
  } catch {
    /* không có result.json: lỗi đầu vào / Python hỏng */
  }
  if (!result) {
    // Chi tiết (dòng JSON {"error"} của extract.py, traceback) có đường dẫn trên máy chủ -> chỉ ghi log
    const userMsg = code === EXIT_BAD_INPUT ? SCAN_ERROR_BAD_PDF : SCAN_ERROR_SYSTEM;
    await prisma.submission.update({ where: { id }, data: { scanStatus: "FAILED", scanError: userMsg } });
    const detail = [stdout.trim().split("\n").pop(), ...stderr.trim().split("\n").slice(-10)].filter(Boolean);
    console.error(`Bản nộp ${id}: THẤT BẠI (mã thoát ${code})\n${detail.join("\n")}`);
    return;
  }

  // 1 dòng câu trả lời cho bản nộp (quét lại thì ghi đè; chỉ quét lại bản chưa DONE nên không mất phần giảng viên đã sửa)
  let answers: Record<string, string | number | null>;
  let saveAnswers;
  if (sub.formType === FormType.M02) {
    const row = toM02Row(result);
    answers = row;
    saveAnswers = prisma.m02Answers.upsert({ where: { submissionId: id }, create: { submissionId: id, ...row }, update: row });
  } else {
    const row = toM03Row(result);
    answers = row;
    saveAnswers = prisma.m03Answers.upsert({ where: { submissionId: id }, create: { submissionId: id, ...row }, update: row });
  }
  const read = Object.values(answers).filter((v) => v !== null).length;

  await prisma.$transaction([
    saveAnswers,
    prisma.submission.update({
      where: { id },
      data: {
        scanStatus: result.status === "failed" ? "FAILED" : "DONE",
        scanError: result.status === "failed" ? SCAN_ERROR_UNKNOWN_FORM : null,
        result,
        detectedForm: result.detected_form ?? null,
        needsReview: result.status !== "ok",
        toReview: result.summary?.questions_to_review ?? 0,
        scanSeconds: result.elapsed_s ?? null,
        scannedAt: new Date(),
      },
    }),
  ]);
  console.log(
    `Bản nộp ${id}: ${result.status}, đọc được ${read}/${Object.keys(answers).length} câu, ${result.elapsed_s}s`,
  );
}
