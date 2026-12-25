// Giới hạn mật khẩu; khớp với kiểm tra của API (api/src/constants/password.constant.ts).

export const PASSWORD_MIN_LENGTH = 8

/** bcrypt chỉ dùng 72 byte đầu. */
export const PASSWORD_MAX_BYTES = 72
