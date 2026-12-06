// Mật khẩu: băm bcrypt, giới hạn độ dài, mật khẩu tạm do máy sinh.

export const BCRYPT_COST = 10;

/** Mật khẩu người dùng tự đặt: tối thiểu 8 ký tự. */
export const PASSWORD_MIN_LENGTH = 8;

/** bcrypt chỉ dùng 72 byte đầu, phần thừa bị bỏ qua âm thầm -> chặn mật khẩu dài hơn. */
export const PASSWORD_MAX_BYTES = 72;

/** Độ dài mật khẩu tạm (khoa tạo tài khoản / đặt lại mật khẩu). */
export const PASSWORD_LENGTH = 12;

/** Bảng chữ của mật khẩu tạm: bỏ ký tự dễ nhầm khi đọc / gõ lại (0 O o 1 l I). */
export const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
