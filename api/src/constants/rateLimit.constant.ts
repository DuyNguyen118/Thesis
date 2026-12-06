// Giới hạn số lần thử sai (đăng nhập, đổi mật khẩu).

/** Sai quá số lần này thì khóa tạm. */
export const AUTH_MAX_FAILED_ATTEMPTS = 5;

/** Thời gian khóa, tính từ lần sai đầu tiên: 15 phút. */
export const AUTH_LOCK_WINDOW_MS = 15 * 60 * 1000;
