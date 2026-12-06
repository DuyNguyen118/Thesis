// Tình trạng server + database. Công khai nên chỉ trả có / không, không trả tên DB, user DB hay số tài khoản.
import { prisma } from "@/config/database";

export async function isDatabaseUp(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
