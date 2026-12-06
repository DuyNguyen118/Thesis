// Nhận diện lỗi Prisma theo mã (https://www.prisma.io/docs/orm/reference/error-reference).

/** Vi phạm ràng buộc unique (P2002), ví dụ hai request cùng tạo một email. */
export function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: unknown } | null)?.code === "P2002";
}
