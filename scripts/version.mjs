#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";

const VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const files = {
  packageJson: "package.json",
  landingPackageJson: "apps/landing/package.json",
  tauriConfig: "src-tauri/tauri.conf.json",
  cargoToml: "src-tauri/Cargo.toml",
};

function usage() {
  console.log(`Usage:
  pnpm version:set <version>
  pnpm version:check [v<version>]

Examples:
  pnpm version:set 0.2.0
  pnpm version:set 1.0.0-beta.1
  pnpm version:check v0.2.0`);
}

function parseArgs(argv) {
  const [command, value] = argv;
  if (!command || command === "--help" || command === "-h") {
    return { help: true };
  }
  if (command === "check") {
    return { command, tag: value };
  }
  if (command === "set") {
    return { command, version: value };
  }
  return { invalid: true };
}

async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function readVersions() {
  const packageJson = await readJson(files.packageJson);
  const landingPackageJson = await readJson(files.landingPackageJson);
  const tauriConfig = await readJson(files.tauriConfig);
  const cargoToml = await readFile(files.cargoToml, "utf8");
  const cargoMatch = cargoToml.match(/^version\s*=\s*"([^"]+)"/m);
  if (!cargoMatch) {
    throw new Error(`${files.cargoToml} missing package version`);
  }
  return {
    [files.packageJson]: packageJson.version,
    [files.landingPackageJson]: landingPackageJson.version,
    [files.tauriConfig]: tauriConfig.version,
    [files.cargoToml]: cargoMatch[1],
  };
}

async function checkVersions() {
  const versions = await readVersions();
  const unique = new Set(Object.values(versions));
  for (const [file, version] of Object.entries(versions)) {
    console.log(`${file}: ${version}`);
  }
  if (unique.size !== 1) {
    throw new Error("version mismatch");
  }
  const version = [...unique][0];
  console.log(`All versions match: ${version}`);
  return version;
}

function normalizeTag(value) {
  const tag = (value || "").trim();
  if (!tag) {
    return "";
  }
  return tag.startsWith("refs/tags/") ? tag.slice("refs/tags/".length) : tag;
}

function checkTagVersion(tagValue, version) {
  const tag = normalizeTag(tagValue);
  if (!tag) {
    return;
  }
  const expected = `v${version}`;
  if (tag !== expected) {
    throw new Error(`tag version mismatch: expected ${expected}, got ${tag}`);
  }
  console.log(`Tag matches version: ${tag}`);
}

async function setVersion(version) {
  if (!VERSION_RE.test(version)) {
    throw new Error(`Invalid semver version: ${version}`);
  }

  const packageJson = await readJson(files.packageJson);
  packageJson.version = version;
  await writeFile(files.packageJson, `${JSON.stringify(packageJson, null, 2)}\n`);

  const landingPackageJson = await readJson(files.landingPackageJson);
  landingPackageJson.version = version;
  await writeFile(files.landingPackageJson, `${JSON.stringify(landingPackageJson, null, 2)}\n`);

  const tauriConfig = await readJson(files.tauriConfig);
  tauriConfig.version = version;
  await writeFile(files.tauriConfig, `${JSON.stringify(tauriConfig, null, 2)}\n`);

  const cargoToml = await readFile(files.cargoToml, "utf8");
  const cargoVersionRe = /^version\s*=\s*"[^"]+"/m;
  if (!cargoVersionRe.test(cargoToml)) {
    throw new Error(`${files.cargoToml} missing package version`);
  }
  const nextCargoToml = cargoToml.replace(cargoVersionRe, `version = "${version}"`);
  await writeFile(files.cargoToml, nextCargoToml);

  console.log(`Version set to ${version}`);
}

const args = parseArgs(process.argv.slice(2));
try {
  if (args.help) {
    usage();
  } else if (args.invalid) {
    usage();
    process.exitCode = 1;
  } else if (args.command === "check") {
    const version = await checkVersions();
    checkTagVersion(args.tag || process.env.GITHUB_REF_NAME || "", version);
  } else if (args.command === "set") {
    if (!args.version) {
      throw new Error("Missing version");
    }
    await setVersion(args.version);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
