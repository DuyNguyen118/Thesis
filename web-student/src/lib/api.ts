// Gọi API backend. Phiên đăng nhập nằm trong cookie httpOnly nên mọi request phải có credentials: "include".
const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:4000/api"

/** Lỗi do API trả về; message hiển thị được cho người dùng. Không kết nối được máy chủ thì status = 0. */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { credentials: "include", ...options })
  } catch {
    throw new ApiError(0, "Không kết nối được máy chủ, vui lòng thử lại sau")
  }

  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.error ?? "Có lỗi xảy ra, vui lòng thử lại")
  return data as T
}

export function apiGet<T>(path: string) {
  return request<T>(path, { method: "GET" })
}

/** Gửi multipart (upload file): không tự đặt Content-Type, trình duyệt tự thêm kèm boundary. */
export function apiPostForm<T>(path: string, form: FormData) {
  return request<T>(path, { method: "POST", body: form })
}

export function apiPost<T>(path: string, body: object) {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}
