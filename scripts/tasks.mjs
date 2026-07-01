import { spawnSync } from "node:child_process";

const formatCommands = [
  ["pnpm", ["exec", "oxfmt"]],
  ["cargo", ["fmt", "--manifest-path", "src-tauri/Cargo.toml", "--all"]],
];

const formatCheckCommands = [
  ["pnpm", ["exec", "oxfmt", "--check"]],
  ["cargo", ["fmt", "--manifest-path", "src-tauri/Cargo.toml", "--all", "--", "--check"]],
];

const lintCommands = [["pnpm", ["exec", "oxlint"]]];

const desktopBuildCommands = [
  ["pnpm", ["exec", "vite", "build", "--config", "apps/desktop/vite.config.ts"]],
];

const licenseAdminFrontendBuildCommands = [
  ["pnpm", ["exec", "vite", "build", "--config", "apps/license-admin/vite.config.ts"]],
];

const landingBuildCommands = [["pnpm", ["--dir", "apps/landing", "build"]]];

const landingRunCommands = [["pnpm", ["--dir", "apps/landing", "dev"]]];

const licenseAdminFrontendRunCommands = [
  ["pnpm", ["exec", "vite", "--config", "apps/license-admin/vite.config.ts"]],
];

const licenseAdminServerBuildCommands = [
  [
    "go",
    [
      "build",
      "-o",
      "dist-license-admin/license-admin-server",
      "./packages/license-admin-server/cmd/server",
    ],
  ],
];

const licenseAdminBuildCommands = [
  ...licenseAdminFrontendBuildCommands,
  ...licenseAdminServerBuildCommands,
];

const licenseAdminServerRunCommands = [
  ["go", ["run", "./packages/license-admin-server/cmd/server"]],
];

const licenseAdminServerCheckCommands = [["go", ["test", "./packages/license-admin-server/..."]]];

const cargoCheckCommands = [["cargo", ["check", "--manifest-path", "src-tauri/Cargo.toml"]]];

const cargoTestCommands = [["cargo", ["test", "--manifest-path", "src-tauri/Cargo.toml"]]];

const testCommands = [...cargoTestCommands, ...licenseAdminServerCheckCommands];

const commandGroups = {
  format: formatCommands,
  "format-check": formatCheckCommands,
  lint: lintCommands,
  build: desktopBuildCommands,
  "landing:dev": landingRunCommands,
  "landing:build": landingBuildCommands,
  "license-admin-web": licenseAdminFrontendRunCommands,
  "license-admin-web-build": licenseAdminFrontendBuildCommands,
  "license-admin-server": licenseAdminServerRunCommands,
  "license-admin-server-build": licenseAdminServerBuildCommands,
  "license-admin-build": licenseAdminBuildCommands,
  "license-admin-server-check": licenseAdminServerCheckCommands,
  "rust-test": cargoTestCommands,
  test: testCommands,
  "ci-check": [
    ...formatCheckCommands,
    ...lintCommands,
    ...desktopBuildCommands,
    ...landingBuildCommands,
    ...licenseAdminBuildCommands,
    ...licenseAdminServerCheckCommands,
  ],
  check: [
    ...formatCheckCommands,
    ...lintCommands,
    ...desktopBuildCommands,
    ...landingBuildCommands,
    ...licenseAdminBuildCommands,
    ...licenseAdminServerCheckCommands,
    ...cargoCheckCommands,
  ],
  "release-check": [
    ["node", ["scripts/version.mjs", "check"]],
    ...formatCheckCommands,
    ...lintCommands,
    ...desktopBuildCommands,
    ...landingBuildCommands,
    ...licenseAdminBuildCommands,
    ...licenseAdminServerCheckCommands,
    ...cargoCheckCommands,
  ],
};

const task = process.argv[2];
const commands = commandGroups[task];

function shellArg(value) {
  const text = String(value);
  if (/^[\w./:=@+-]+$/.test(text)) {
    return text;
  }
  return `"${text.replaceAll('"', '\\"')}"`;
}

function commandInvocation(command, args) {
  if (process.platform !== "win32") {
    return { command, args };
  }
  if (command !== "pnpm") {
    return { command, args };
  }
  return {
    command: "cmd.exe",
    args: ["/d", "/s", "/c", [command, ...args].map(shellArg).join(" ")],
  };
}

if (!commands) {
  console.error(`Unknown task: ${task || "(empty)"}`);
  console.error(`Available tasks: ${Object.keys(commandGroups).join(", ")}`);
  process.exit(1);
}

for (const [command, args, options = {}] of commands) {
  const invocation = commandInvocation(command, args);
  const result = spawnSync(invocation.command, invocation.args, {
    stdio: "inherit",
    env: {
      ...process.env,
      ...options.env,
    },
  });

  if (result.status !== 0) {
    if (result.error) {
      console.error(result.error);
    }
    process.exit(result.status ?? 1);
  }
}
