// Tạo tài khoản mẫu cho môi trường dev. Chạy lại nhiều lần không bị trùng (upsert theo email / MSSV).
//   npm run db:seed
import { config } from "@/config";
import { prisma } from "@/config/database";
import { Role } from "@/constants";
import { hashPassword } from "@/utils";

const DEV_PASSWORD = "Thesis@123";

// mật khẩu mẫu ai cũng biết: không bao giờ tạo trên máy chủ thật
if (config.isProd) {
  console.error("Không chạy seed ở production (NODE_ENV=production).");
  process.exit(1);
}

async function upsertUser(email: string, fullName: string, role: Role) {
  const passwordHash = await hashPassword(DEV_PASSWORD);
  return prisma.user.upsert({
    where: { email },
    update: { fullName, role },
    create: { email, fullName, role, passwordHash },
  });
}

async function main() {
  const lecturer = await upsertUser("lecturer@test.local", "Giảng viên Mẫu", Role.LECTURER);
  await upsertUser("staff@test.local", "Cán bộ Khoa", Role.STAFF);
  const studentUser = await upsertUser("student@test.local", "Sinh viên Mẫu", Role.STUDENT);

  await prisma.student.upsert({
    where: { studentCode: "ITITIU00001" },
    update: { userId: studentUser.id, supervisorId: lecturer.id },
    create: {
      studentCode: "ITITIU00001",
      fullName: "Sinh viên Mẫu",
      email: studentUser.email,
      term: "2026-HK1",
      userId: studentUser.id,
      supervisorId: lecturer.id,
    },
  });

  console.log("Đã tạo tài khoản mẫu (mật khẩu chung: %s):", DEV_PASSWORD);
  console.log("  lecturer@test.local  (LECTURER)");
  console.log("  staff@test.local     (STAFF)");
  console.log("  student@test.local   (STUDENT, MSSV ITITIU00001, GVHD = lecturer)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
