/** Các giá trị xuất hiện từ 2 lần trở lên (mỗi giá trị trả về một lần, theo thứ tự gặp lần 2). */
export function findDuplicates<T>(values: readonly T[]): T[] {
  const seen = new Set<T>();
  const dup = new Set<T>();
  for (const v of values) (seen.has(v) ? dup : seen).add(v);
  return [...dup];
}
