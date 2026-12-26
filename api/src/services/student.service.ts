// Nghiệp vụ hồ sơ sinh viên: khoa nhập danh sách theo MSSV, máy tạo tài khoản STUDENT với mật khẩu tạm;
// khoa đặt lại mật khẩu khi sinh viên quên. Không có đăng ký tự do: tài khoản sinh viên chỉ sinh ra từ đây (hoặc seed khi dev).
import { prisma } from "@/config/database";
import {
  FormType,
  REPORT_STATUS_BY_REVIEW,
  ReportStatus,
  ReviewStatus,
  Role,
  STUDENT_BRIEF_SELECT,
} from "@/constants";
import {
  badRequest,
  conflict,
  findDuplicates,
  hashPassword,
  isUniqueViolation,
  isUuid,
  notFound,
  randomPassword,
} from "@/utils";
import type { StudentInput } from "@/validators/student.validator";

/** Thông tin khoa phát cho sinh viên: tài khoản + mật khẩu tạm (chỉ trả về một lần, DB chỉ lưu hash). */
export interface StudentCredentials {
  id: string; // students.id
  studentCode: string;
  fullName: string;
  email: string; // email đăng nhập
  userId: string;
  password: string;
}

function toCredentials(
  student: { id: string; studentCode: string; fullName: string },
  user: { id: string; email: string },
  password: string,
): StudentCredentials {
  return { ...student, email: user.email, userId: user.id, password };
}

/** Trạng thái báo cáo của một biểu mẫu; note = lý do giảng viên ghi (khi yêu cầu nộp lại). */
export interface ReportInfo {
  status: ReportStatus;
  note: string | null;
  submittedAt: Date | null; // lúc nộp bản mới nhất
}

function toReportInfo(latest?: { reviewStatus: ReviewStatus; reviewNote: string | null; createdAt: Date }): ReportInfo {
  if (!latest) return { status: ReportStatus.NOT_SUBMITTED, note: null, submittedAt: null };
  return {
    status: REPORT_STATUS_BY_REVIEW[latest.reviewStatus],
    note: latest.reviewNote,
    submittedAt: latest.createdAt,
  };
}

export async function getStudentProfile(userId: string) {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: {
      ...STUDENT_BRIEF_SELECT,
      email: true,
      term: true,
      supervisor: { select: { fullName: true } },
      internship: { select: { companyName: true } },
      // bản mới nhất của mỗi biểu mẫu
      submissions: {
        distinct: ["formType"],
        orderBy: { createdAt: "desc" },
        select: { formType: true, reviewStatus: true, reviewNote: true, createdAt: true },
      },
    },
  });
  if (!student) throw notFound("Tài khoản chưa gắn với hồ sơ sinh viên");

  const { submissions, internship, ...profile } = student;
  const reports = Object.fromEntries(
    Object.values(FormType).map((form) => [form, toReportInfo(submissions.find((s) => s.formType === form))]),
  ) as Record<FormType, ReportInfo>;
  return { ...profile, company: internship?.companyName ?? null, reports };
}

/** Chặn trước khi ghi: trùng trong danh sách (400), đã có trong DB (409), supervisorId không phải giảng viên (400). */
async function assertCanCreate(inputs: StudentInput[]) {
  const codes = inputs.map((s) => s.studentCode);
  const emails = inputs.map((s) => s.email);

  const duplicated = [...findDuplicates(codes), ...findDuplicates(emails)];
  if (duplicated.length) throw badRequest(`Danh sách bị trùng: ${duplicated.join(", ")}`);

  const [takenCodes, takenEmails] = await Promise.all([
    prisma.student.findMany({ where: { studentCode: { in: codes } }, select: { studentCode: true } }),
    prisma.user.findMany({ where: { email: { in: emails } }, select: { email: true } }),
  ]);
  const taken = [...takenCodes.map((s) => s.studentCode), ...takenEmails.map((u) => u.email)];
  if (taken.length) throw conflict(`Đã tồn tại: ${taken.join(", ")}`);

  const supervisorIds = [...new Set(inputs.flatMap((s) => (s.supervisorId ? [s.supervisorId] : [])))];
  if (!supervisorIds.length) return;
  const lecturers = await prisma.user.findMany({
    where: { id: { in: supervisorIds }, role: Role.LECTURER },
    select: { id: true },
  });
  const found = new Set(lecturers.map((u) => u.id));
  const invalid = supervisorIds.filter((id) => !found.has(id));
  if (invalid.length) throw badRequest(`supervisorId không phải giảng viên: ${invalid.join(", ")}`);
}

/**
 * Tạo hồ sơ + tài khoản cho cả danh sách trong 1 transaction: một dòng lỗi thì không tạo dòng nào,
 * để khoa sửa file rồi nhập lại cả lô mà không lo trùng nửa chừng.
 */
export async function createStudents(inputs: StudentInput[]): Promise<StudentCredentials[]> {
  await assertCanCreate(inputs);

  // hash trước, ngoài transaction (bcrypt chạy trên thread pool, ~70 ms / mật khẩu)
  const passwords = inputs.map(() => randomPassword());
  const hashes = await Promise.all(passwords.map(hashPassword));

  try {
    const users = await prisma.$transaction(
      inputs.map((s, i) =>
        prisma.user.create({
          data: {
            email: s.email,
            fullName: s.fullName,
            role: Role.STUDENT,
            passwordHash: hashes[i]!,
            mustChangePassword: true, // mật khẩu tạm: phải đổi ở lần đăng nhập đầu
            student: {
              create: {
                studentCode: s.studentCode,
                fullName: s.fullName,
                email: s.email,
                term: s.term ?? null,
                supervisorId: s.supervisorId ?? null,
              },
            },
          },
          select: { id: true, email: true, student: { select: STUDENT_BRIEF_SELECT } },
        }),
      ),
    );
    return users.map((u, i) => toCredentials(u.student!, u, passwords[i]!));
  } catch (e) {
    // hai request nhập cùng MSSV / email chạy song song: lần kiểm tra ở trên không bắt được
    if (isUniqueViolation(e)) throw conflict("MSSV hoặc email đã tồn tại");
    throw e;
  }
}

/**
 * Khoa đặt lại mật khẩu cho sinh viên quên mật khẩu: sinh mật khẩu tạm mới, bật lại mustChangePassword
 * và tăng sessionVersion -> mật khẩu cũ và mọi phiên đang đăng nhập hết hiệu lực ngay.
 */
export async function resetStudentPassword(studentId: string): Promise<StudentCredentials> {
  const student = isUuid(studentId)
    ? await prisma.student.findUnique({ where: { id: studentId }, select: { ...STUDENT_BRIEF_SELECT, userId: true } })
    : null;
  if (!student) throw notFound("Không tìm thấy sinh viên");
  if (!student.userId) throw badRequest("Sinh viên này chưa có tài khoản đăng nhập");

  const password = randomPassword();
  const user = await prisma.user.update({
    where: { id: student.userId },
    data: {
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      passwordChangedAt: new Date(),
      sessionVersion: { increment: 1 },
    },
    select: { id: true, email: true },
  });
  const { userId: _userId, ...brief } = student;
  return toCredentials(brief, user, password);
}
