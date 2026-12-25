import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist/**", "generated/**"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // Tên bắt đầu bằng "_" = cố ý không dùng (tham số bắt buộc của Express, trường bị loại khi destructuring)
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  {
    // Đọc result.json / forms/*.json của bộ quét Python: JSON chưa có kiểu
    files: ["src/services/answers.mapping.ts", "src/services/scanQueue.service.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
]);
