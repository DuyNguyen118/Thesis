// Tình trạng kết nối database: tên DB, user đang dùng, số tài khoản.
import { prisma } from "../config/database";

export async function getHealth() {
  const rows = await prisma.$queryRaw<{ db: string; user: string }[]>`
    SELECT current_database() AS db, current_user AS "user"`;
  const users = await prisma.user.count();
  return { ok: true, db: rows[0]?.db, dbUser: rows[0]?.user, users };
}
