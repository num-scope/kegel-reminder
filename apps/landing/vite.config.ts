import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: resolve(import.meta.dirname),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "src"),
    },
  },
  build: {
    outDir: resolve(import.meta.dirname, "../../dist-landing"),
    emptyOutDir: true,
    sourcemap: true,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        purchase: resolve(import.meta.dirname, "purchase/index.html"),
      },
    },
  },
  server: {
    host: "127.0.0.1",
    port: 17879,
  },
  preview: {
    host: "127.0.0.1",
    port: 17879,
  },
});
