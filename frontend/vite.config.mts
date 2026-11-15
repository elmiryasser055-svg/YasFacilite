// frontend/vite.config.mts
// YasFacilite — إعداد Vite للـ renderer (Electron).
// ESM (.mts) إلزامي كما في الـ STANDARDS.

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  // مسارات نسبية — ضرورية لـ Electron loadFile (لا يمكن استخدام /abs/)
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    port: 5173,
    host: "0.0.0.0",
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
  },
  // Electron renderer لا يحتاج polyfills للـ Node.
  optimizeDeps: {
    exclude: ["electron"],
  },
});
