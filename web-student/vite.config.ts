import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Cổng phải khớp WEB_ORIGIN trong api/.env, nếu không API sẽ chặn (CORS)
  server: { port: 3000, strictPort: true },
});
