import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const root = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(root, "../..");
const env = loadDotEnv(path.join(workspaceRoot, ".env"));

const apiBind = envString(env, "LICENSE_ADMIN_API_BIND", "127.0.0.1");
const apiPort = envInt(env, "LICENSE_ADMIN_API_PORT", 17877);
const webHost = envString(env, "LICENSE_ADMIN_WEB_HOST", "127.0.0.1");
const webPort = envInt(env, "LICENSE_ADMIN_WEB_PORT", 17878);
const apiUrl = envString(env, "LICENSE_ADMIN_API_URL", `http://${hostForURL(apiBind)}:${apiPort}`);

export default defineConfig({
  root,
  plugins: [react()],
  define: {
    licenseAdminApiUrl: JSON.stringify(apiUrl),
  },
  build: {
    outDir: path.resolve(root, "../../dist-license-admin"),
    emptyOutDir: true,
  },
  clearScreen: false,
  server: {
    host: webHost,
    port: webPort,
    strictPort: true,
  },
});

function loadDotEnv(file: string) {
  if (!existsSync(file)) {
    throw new Error("缺少根目录 .env，请先复制 .env.example 为 .env");
  }
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .reduce<Record<string, string>>((values, line) => {
      const index = line.indexOf("=");
      if (index < 0) return values;
      const key = line.slice(0, index).trim();
      const value = line
        .slice(index + 1)
        .trim()
        .replace(/^['"]|['"]$/g, "");
      if (key) values[key] = value;
      return values;
    }, {});
}

function envString(values: Record<string, string>, key: string, fallback: string) {
  return process.env[key]?.trim() || values[key]?.trim() || fallback;
}

function envInt(values: Record<string, string>, key: string, fallback: number) {
  const parsed = Number.parseInt(envString(values, key, ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function hostForURL(host: string) {
  return host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
}
