// Controller hồ sơ sinh viên: body đã được validateBody kiểm tra; gọi service, trả JSON.
import type { Request, Response } from "express";
import { createStudents, resetStudentPassword } from "@/services/student.service";
import type { CreateStudentsBody } from "@/validators/student.validator";

/** Response có mật khẩu tạm: không cho trình duyệt / proxy lưu lại. */
function noStore(res: Response) {
  res.set("Cache-Control", "no-store");
}

export async function create(req: Request, res: Response) {
  const { students } = req.body as CreateStudentsBody;
  const created = await createStudents(students);
  noStore(res);
  res.status(201).json({ students: created });
}

export async function resetPassword(req: Request, res: Response) {
  const student = await resetStudentPassword(String(req.params.id));
  noStore(res);
  res.json({ student });
}
