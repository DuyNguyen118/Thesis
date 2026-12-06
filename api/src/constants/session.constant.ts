// Phiên đăng nhập: JWT trong cookie httpOnly.

/** 8 giờ: dùng cho cả hạn JWT lẫn hạn cookie. */
export const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;

export const SESSION_COOKIE_NAME = "thesis_session";

/** Chỉ chấp nhận đúng thuật toán này khi đọc token (chặn tấn công đổi thuật toán). */
export const JWT_ALGORITHM = "HS256";
