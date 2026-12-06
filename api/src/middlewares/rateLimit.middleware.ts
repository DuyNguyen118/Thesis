// Giới hạn số lần thử SAI (đăng nhập, đổi mật khẩu): sai AUTH_MAX_FAILED_ATTEMPTS lần trong AUTH_LOCK_WINDOW_MS
// -> 429 kèm Retry-After cho tới hết thời gian khóa. Thành công thì xóa bộ đếm.
// Lưu trong bộ nhớ tiến trình: API chạy 1 tiến trình (như hàng đợi quét); khởi động lại thì bộ đếm về 0.
// Chạy sau reverse proxy thì cần app.set("trust proxy", ...) để req.ip là IP thật của người dùng.
import type { NextFunction, Request, Response } from "express";
import { AUTH_LOCK_WINDOW_MS, AUTH_MAX_FAILED_ATTEMPTS } from "@/constants";
import { tooManyRequests } from "@/utils";

interface Bucket {
  failures: number;
  resetAt: number; // ms: hết khóa / xóa bộ đếm
}

/**
 * @param name   tên nhóm (để tách bộ đếm giữa các route)
 * @param keyOf  khóa đếm của request, ví dụ IP + email
 */
export function limitFailedAttempts(name: string, keyOf: (req: Request, res: Response) => string) {
  const buckets = new Map<string, Bucket>();

  // dọn bộ đếm hết hạn để Map không phình mãi (unref: không giữ tiến trình sống khi tắt server)
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }, AUTH_LOCK_WINDOW_MS).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${name}:${keyOf(req, res)}`;
    const now = Date.now();
    const bucket = buckets.get(key);
    if (bucket && bucket.resetAt <= now) buckets.delete(key);
    else if (bucket && bucket.failures >= AUTH_MAX_FAILED_ATTEMPTS) {
      const retryAfterS = Math.ceil((bucket.resetAt - now) / 1000);
      res.set("Retry-After", String(retryAfterS));
      return next(
        tooManyRequests(
          `Sai quá ${AUTH_MAX_FAILED_ATTEMPTS} lần, thử lại sau ${Math.ceil(retryAfterS / 60)} phút`,
        ),
      );
    }

    // đếm theo kết quả: 4xx (sai mật khẩu / sai dữ liệu) = 1 lần sai; 2xx = xóa bộ đếm; 5xx không tính
    res.on("finish", () => {
      if (res.statusCode < 400) return void buckets.delete(key);
      if (res.statusCode >= 500 || res.statusCode === 429) return;
      const b = buckets.get(key) ?? { failures: 0, resetAt: Date.now() + AUTH_LOCK_WINDOW_MS };
      b.failures += 1;
      buckets.set(key, b);
    });
    next();
  };
}
