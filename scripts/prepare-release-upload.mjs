#!/usr/bin/env node
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";

const installSuffixes = [".AppImage", ".deb", ".dmg", ".exe", ".msi", ".pkg.tar.zst", ".rpm"];
const updaterSuffixes = [".app.tar.gz", ".AppImage", ".deb", ".exe", ".msi", ".rpm"];
const allPackageSuffixes = [...new Set([...updaterSuffixes, ...installSuffixes])].toSorted(
  (a, b) => b.length - a.length,
);

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function fileSuffix(path) {
  for (const suffix of allPackageSuffixes) {
    if (path.endsWith(suffix)) {
      return suffix;
    }
  }
  return extname(path);
}

function hasSuffix(path, suffixes) {
  return suffixes.some((suffix) => path.endsWith(suffix));
}

function artifactTarget(artifactName, tag) {
  const prefix = `kegel-reminder-${tag}-`;
  const value = artifactName.startsWith(prefix) ? artifactName.slice(prefix.length) : artifactName;
  const [platform, arch] = value.split("-");
  if (!platform || !arch) {
    throw new Error(`Invalid artifact name: ${artifactName}`);
  }
  return { platform, arch };
}

function uploadName(version, platform, arch, suffix, used) {
  let filename = `kegel-reminder-${version}-${platform}-${arch}${suffix}`;
  for (let index = 2; used.has(filename); index += 1) {
    filename = `kegel-reminder-${version}-${platform}-${arch}-${index}${suffix}`;
  }
  used.add(filename);
  return filename;
}

function copyReleaseFile(source, releaseDir, filename, publicUrl, tag) {
  const target = join(releaseDir, filename);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(source, target);
  const content = readFileSync(target);
  return {
    file: filename,
    size: statSync(target).size,
    sha256: createHash("sha256").update(content).digest("hex"),
    url: `${publicUrl}/releases/${tag}/${filename}`,
  };
}

function updaterOs(platform) {
  if (platform === "macos") return "darwin";
  if (platform === "windows") return "windows";
  if (platform === "linux") return "linux";
  throw new Error(`Unsupported updater platform: ${platform}`);
}

function updaterArch(arch) {
  if (arch === "x64") return "x86_64";
  if (arch === "arm64") return "aarch64";
  throw new Error(`Unsupported updater arch: ${arch}`);
}

function updaterInstaller(suffix) {
  switch (suffix) {
    case ".app.tar.gz":
      return "app";
    case ".AppImage":
      return "appimage";
    case ".deb":
      return "deb";
    case ".rpm":
      return "rpm";
    case ".exe":
      return "nsis";
    case ".msi":
      return "msi";
    default:
      return null;
  }
}

const tag = requiredEnv("TAG_NAME");
const version = tag.replace(/^v/, "");
const publicUrl = requiredEnv("PUBLIC_URL").replace(/\/+$/, "");
const artifactsDir = process.env.ARTIFACTS_DIR || "artifacts";
const uploadDir = process.env.RELEASE_UPLOAD_DIR || "release-upload";

if (!version) {
  throw new Error("Missing tag version");
}

const files = walk(artifactsDir).filter((path) => !basename(path).startsWith("."));
const installFiles = files.filter((path) => hasSuffix(path, installSuffixes));
if (installFiles.length === 0) {
  throw new Error("No release installer artifacts were found");
}

const releaseDir = join(uploadDir, "releases", tag);
mkdirSync(releaseDir, { recursive: true });

const used = new Set();
const copied = new Map();

function publishPackage(source) {
  const artifactName = relative(artifactsDir, source).split(/[\\/]/)[0] || "unknown";
  const { platform, arch } = artifactTarget(artifactName, tag);
  const suffix = fileSuffix(source);
  const filename = uploadName(version, platform, arch, suffix, used);
  const copiedAsset = copyReleaseFile(source, releaseDir, filename, publicUrl, tag);
  copied.set(source, { ...copiedAsset, platform, arch, suffix });
  return { ...copiedAsset, platform, arch, suffix };
}

const assets = installFiles
  .map(publishPackage)
  .map(({ suffix: _suffix, ...asset }) => asset)
  .toSorted((a, b) =>
    `${a.platform}-${a.arch}-${a.file}`.localeCompare(`${b.platform}-${b.arch}-${b.file}`),
  );

const platforms = {};
for (const source of files.filter((path) => hasSuffix(path, updaterSuffixes))) {
  const signaturePath = `${source}.sig`;
  if (!existsSync(signaturePath)) continue;

  const artifactName = relative(artifactsDir, source).split(/[\\/]/)[0] || "unknown";
  const { platform, arch } = artifactTarget(artifactName, tag);
  const suffix = fileSuffix(source);
  const installer = updaterInstaller(suffix);
  if (!installer) continue;

  const packageAsset = copied.get(source) || publishPackage(source);
  const target = `${updaterOs(platform)}-${updaterArch(arch)}-${installer}`;
  platforms[target] = {
    signature: readFileSync(signaturePath, "utf8").trim(),
    url: packageAsset.url,
  };
}

if (Object.keys(platforms).length === 0) {
  throw new Error("No signed updater artifacts were found. Check TAURI_SIGNING_PRIVATE_KEY.");
}

const releasedAt = new Date().toISOString();
const manifest = {
  version,
  tag,
  releasedAt,
  assets,
};
const updaterManifest = {
  version,
  pub_date: releasedAt,
  platforms: Object.fromEntries(
    Object.entries(platforms).toSorted(([a], [b]) => a.localeCompare(b)),
  ),
};

writeFileSync(join(releaseDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(join(uploadDir, "latest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(
  join(releaseDir, "latest-update.json"),
  `${JSON.stringify(updaterManifest, null, 2)}\n`,
);
writeFileSync(
  join(uploadDir, "latest-update.json"),
  `${JSON.stringify(updaterManifest, null, 2)}\n`,
);
writeFileSync(
  join(releaseDir, "checksums.txt"),
  `${assets.map((asset) => `${asset.sha256}  ${asset.file}`).join("\n")}\n`,
);
