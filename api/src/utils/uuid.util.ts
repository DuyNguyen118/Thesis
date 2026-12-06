import { z } from "zod";

const uuidSchema = z.uuid();

/**
 * Chuỗi có đúng dạng UUID không. Kiểm tra trước khi đưa id từ URL vào truy vấn:
 * Postgres báo lỗi nếu so cột uuid với chuỗi bất kỳ, nên id sai dạng xử lý như "không tìm thấy" (404).
 */
export function isUuid(value: string): boolean {
  return uuidSchema.safeParse(value).success;
}
