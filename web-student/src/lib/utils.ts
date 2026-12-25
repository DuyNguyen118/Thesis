import { createCn } from "cn/config"

// Khai báo cỡ chữ tự đặt, nếu không cn tưởng text-body-md là màu chữ và bỏ mất khi đi cùng text-primary...
// Thêm --text-<tên> mới trong styles/fonts.css thì thêm tên vào đây.
export const cn = createCn({
  extend: {
    theme: {
      text: ["heading-lg", "heading-md", "heading-sm","body-lg", "body-md", "body-sm", "caption-lg", "caption-md", "caption-sm"],
    },
  },
})

/** Thời điểm dạng "14:32 22/12/2026". */
export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
}

/** Dung lượng file dạng "2.4 MB". */
export function formatFileSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
