import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const root = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(root, "../..");

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, workspaceRoot, "");
  const manifestUrl =
    env.LANDING_RELEASE_MANIFEST_URL ||
    env.VITE_LANDING_RELEASE_MANIFEST_URL ||
    "https://kegel-reminder-downloads.wu-clan.cc/latest.json";

  return {
    root,
    plugins: [react()],
    define: {
      landingReleaseManifestUrl: JSON.stringify(manifestUrl),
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
