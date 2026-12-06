// Băm / kiểm tra / sinh mật khẩu: mọi chỗ cần bcrypt đi qua đây để dùng chung độ khó và giới hạn.
import { randomInt } from "node:crypto";
import bcrypt from "bcrypt";
import { BCRYPT_COST, PASSWORD_ALPHABET, PASSWORD_LENGTH, PASSWORD_MAX_BYTES } from "@/constants";

/** Hash giả để so khi không có tài khoản: thời gian phản hồi như nhau, không lộ email nào tồn tại. */
const DUMMY_HASH = bcrypt.hashSync("dummy-password-for-timing", BCRYPT_COST);

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

/** So mật khẩu với hash đã lưu; hash = null (không có tài khoản) vẫn chạy bcrypt rồi trả false. */
export async function verifyPassword(plain: string, hash: string | null): Promise<boolean> {
  const ok = await bcrypt.compare(plain, hash ?? DUMMY_HASH);
  return hash !== null && ok;
}

/** Mật khẩu vừa giới hạn của bcrypt (dài hơn thì phần thừa bị bỏ qua). */
export function fitsBcrypt(plain: string): boolean {
  return Buffer.byteLength(plain, "utf8") <= PASSWORD_MAX_BYTES;
}

/** Mật khẩu tạm ngẫu nhiên (CSPRNG), 12 ký tự ≈ 70 bit, không có ký tự dễ nhầm. */
export function randomPassword(length = PASSWORD_LENGTH): string {
  let s = "";
  for (let i = 0; i < length; i++) s += PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)];
  return s;
}
