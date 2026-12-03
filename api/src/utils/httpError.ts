// Lỗi nghiệp vụ có mã HTTP: service / middleware ném ra, middlewares/error.middleware.ts chuyển thành response JSON { error }.
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg);
export const unauthorized = (msg: string) => new HttpError(401, msg);
export const forbidden = (msg = "Không có quyền") => new HttpError(403, msg);
export const notFound = (msg = "Không tìm thấy") => new HttpError(404, msg);
