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
