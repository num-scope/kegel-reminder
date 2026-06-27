import { spawn, spawnSync } from "node:child_process";

const astroBin = process.platform === "win32" ? "astro.cmd" : "astro";
const children = new Set();
let shuttingDown = false;

function run(command, args, options = {}) {
  const child = spawn(command, args, {
    stdio: "inherit",
    ...options,
  });
  children.add(child);
  child.on("exit", () => children.delete(child));
  return child;
}

function stopChildren() {
  for (const child of children) {
    child.kill("SIGTERM");
  }
}

function cleanup(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  stopChildren();
  process.exit(exitCode);
}

process.on("SIGINT", () => cleanup(0));
process.on("SIGTERM", () => cleanup(0));
process.on("uncaughtException", (error) => {
  console.error(error);
  cleanup(1);
});

spawnSync(astroBin, ["dev", "stop"], { stdio: "ignore" });

const themeWatcher = run(process.execPath, ["scripts/themeGenerator.js", "--watch"]);
const astroDev = run(astroBin, ["dev", "--host", "127.0.0.1", "--port", "17879"], {
  env: {
    ...process.env,
    ASTRO_DEV_BACKGROUND: "1",
  },
});

themeWatcher.on("exit", (code) => {
  if (!shuttingDown) cleanup(code ?? 1);
});

astroDev.on("exit", (code, signal) => {
  if (!shuttingDown) cleanup(signal === "SIGTERM" ? 0 : (code ?? 1));
});
