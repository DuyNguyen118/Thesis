// Lỗi nghiệp vụ có mã HTTP: service / middleware ném ra, middlewares/error.middleware.ts chuyển thành
// response JSON { error, details? }.

/** Chi tiết lỗi theo trường, ví dụ { path: "students.3.email", message: "Invalid email address" }. */
export interface ErrorDetail {
  path: string;
  message: string;
}

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: ErrorDetail[],
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: ErrorDetail[]) => new HttpError(400, msg, details);
export const unauthorized = (msg: string) => new HttpError(401, msg);
export const forbidden = (msg = "Không có quyền") => new HttpError(403, msg);
export const notFound = (msg = "Không tìm thấy") => new HttpError(404, msg);
export const conflict = (msg: string) => new HttpError(409, msg);
export const tooManyRequests = (msg: string) => new HttpError(429, msg);
