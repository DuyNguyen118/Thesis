// Ánh xạ câu trả lời trong result.json (scanner/pipeline/extract.py) -> cột của bảng m02_answers / m03_answers.
// Cột đánh số liên tục q1, q2, ... theo thứ tự câu; hàng bảng tính là một câu.
// `source` = id trong result.json: câu chọn 1 -> "<id câu>", hàng bảng -> "<id bảng>.<id hàng>" (xem forms/*.json).
// Đổi danh sách ở đây thì sửa cả model M02Answers / M03Answers trong prisma/schema.prisma.
import fs from "node:fs";
import path from "node:path";
import { config } from "@/config";

export const M02_QUESTIONS = [
  { column: "q1", source: "q1", title: "Fulfilment of internship objectives" },
  { column: "q2", source: "q2", title: "Academic preparation of the student" },
  { column: "q3", source: "q3", title: "Interest in work/research" },
  { column: "q4", source: "q4", title: "Ability to learn" },
  { column: "q5", source: "q5", title: "Initiative" },
  { column: "q6", source: "q6", title: "Independence" },
  { column: "q7", source: "q7", title: "Organization/planning" },
  { column: "q8", source: "q8", title: "Quality of work/research" },
  { column: "q9", source: "q9", title: "Analytical/problem solving skills" },
  { column: "q10", source: "q10", title: "Dependability" },
  { column: "q11", source: "q11", title: "Acceptance of suggestions and criticisms" },
  { column: "q12", source: "q12", title: "Relations with others" },
  { column: "q13", source: "q13.attendance", title: "Attendance (Poor..Excellent)" },
  { column: "q14", source: "q13.punctuality", title: "Punctuality (Poor..Excellent)" },
  { column: "q15", source: "overall", title: "Overall performance" },
] as const;

export const M03_QUESTIONS = [
  { column: "q1", source: "program.p1", title: "Educational goals and program outcomes are clear and appropriate" },
  { column: "q2", source: "program.p2", title: "Curriculum covers the profession in breadth and depth" },
  { column: "q3", source: "skills.s1", title: "Ability to apply professional knowledge in practice" },
  { column: "q4", source: "skills.s2", title: "Ability to plan, organize and manage a project" },
  { column: "q5", source: "skills.s3", title: "Ability in problem solving" },
  { column: "q6", source: "skills.s4", title: "Initiative-taking" },
  { column: "q7", source: "skills.s5", title: "Ability to function effectively on teams" },
  { column: "q8", source: "skills.s6", title: "Professional ethics and responsibility" },
  { column: "q9", source: "skills.s7", title: "Ability to communicate effectively" },
  { column: "q10", source: "skills.s8", title: "Ability to engage in continuing professional development" },
  { column: "q11", source: "skills.s9", title: "Independence" },
  { column: "q12", source: "skills.s10", title: "Relations with others" },
] as const;

export type M02Column = (typeof M02_QUESTIONS)[number]["column"];
export type M03Column = (typeof M03_QUESTIONS)[number]["column"];

interface MachineAnswer {
  label: string | null; // nhãn chữ của lựa chọn / cột được đánh dấu
  score: number | null; // điểm cột của hàng bảng (M03: 1..5)
}

// Nhãn đầy đủ của từng lựa chọn câu chọn 1 (M02): `labels` trong forms/M02.json (nguyên văn trên biểu mẫu)
// nếu có, không thì `options`. `options` chỉ là dòng in đầu tiên (dùng để ghép ô), nên câu dài bị cụt;
// máy đã chọn đúng thứ hạng (answer_rank) nên lấy nhãn theo thứ hạng thay cho result.answer.
const FULL_LABELS = new Map<string, string[]>();
for (const file of ["M02.json", "M03.json"]) {
  const form = JSON.parse(fs.readFileSync(path.join(config.repoRoot, "forms", file), "utf-8"));
  for (const q of form.questions ?? []) {
    if (q.type === "single") FULL_LABELS.set(q.id, q.labels ?? q.options ?? []);
  }
}

function fullLabel(q: any): string | null {
  const rank: number | null = q.answer_rank ?? null;
  return (rank !== null ? FULL_LABELS.get(q.id)?.[rank - 1] : undefined) ?? q.answer ?? null;
}

/** id câu trong result.json -> giá trị máy đọc. */
function machineAnswers(result: any): Map<string, MachineAnswer> {
  const out = new Map<string, MachineAnswer>();
  for (const q of result?.questions ?? []) {
    if (q.type === "single") {
      out.set(q.id, { label: fullLabel(q), score: q.answer_rank ?? null });
    } else {
      for (const r of q.rows ?? []) out.set(`${q.id}.${r.id}`, { label: r.value ?? null, score: r.score ?? null });
    }
  }
  return out;
}

/** result.json -> 1 dòng m02_answers (đủ mọi cột, câu không đọc được = null). */
export function toM02Row(result: any): Record<M02Column, string | null> {
  const found = machineAnswers(result);
  const row = {} as Record<M02Column, string | null>;
  for (const q of M02_QUESTIONS) row[q.column] = found.get(q.source)?.label ?? null;
  return row;
}

/** result.json -> 1 dòng m03_answers (điểm 1..5, câu không đọc được = null). */
export function toM03Row(result: any): Record<M03Column, number | null> {
  const found = machineAnswers(result);
  const row = {} as Record<M03Column, number | null>;
  for (const q of M03_QUESTIONS) row[q.column] = found.get(q.source)?.score ?? null;
  return row;
}
