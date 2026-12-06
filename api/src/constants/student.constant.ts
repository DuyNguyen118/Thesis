// Hồ sơ sinh viên.

/** Khoa nhập tối đa 500 sinh viên / lần. */
export const MAX_STUDENTS_PER_REQUEST = 500;

/** Prisma `select` thông tin rút gọn của sinh viên (danh sách bản nộp, tài khoản khoa phát). */
export const STUDENT_BRIEF_SELECT = { id: true, studentCode: true, fullName: true } as const;
