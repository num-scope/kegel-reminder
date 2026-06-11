import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const root = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig(() => {
  return {
    root,
    plugins: [react()],
    define: {
      landingReleaseManifestUrl: JSON.stringify("/api/latest"),
    },
    build: {
      outDir: path.resolve(root, "../../dist-landing"),
      emptyOutDir: true,
    },
    clearScreen: false,
    server: {
      host: "127.0.0.1",
      port: 17879,
      strictPort: true,
    },
  };
});
