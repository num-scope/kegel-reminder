#!/usr/bin/env node
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";

const releaseSuffixes = [".AppImage", ".deb", ".dmg", ".exe", ".msi", ".pkg.tar.zst", ".rpm"];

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
  for (const suffix of releaseSuffixes) {
    if (path.endsWith(suffix)) {
      return suffix;
    }
  }
  return extname(path);
}

function isReleaseAsset(path) {
  return releaseSuffixes.some((suffix) => path.endsWith(suffix));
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

const tag = requiredEnv("TAG_NAME");
const version = tag.replace(/^v/, "");
const publicUrl = requiredEnv("PUBLIC_URL").replace(/\/+$/, "");
const artifactsDir = process.env.ARTIFACTS_DIR || "artifacts";
const uploadDir = process.env.RELEASE_UPLOAD_DIR || "release-upload";

if (!version) {
  throw new Error("Missing tag version");
}

const files = walk(artifactsDir).filter(
  (path) => !basename(path).startsWith(".") && isReleaseAsset(path),
);
if (files.length === 0) {
  throw new Error("No release artifacts were found");
}

const releaseDir = join(uploadDir, "releases", tag);
mkdirSync(releaseDir, { recursive: true });

const used = new Set();
const assets = files
  .map((source) => {
    const artifactName = relative(artifactsDir, source).split(/[\\/]/)[0] || "unknown";
    const { platform, arch } = artifactTarget(artifactName, tag);
    const suffix = fileSuffix(source);
    let filename = `kegel-reminder-${version}-${platform}-${arch}${suffix}`;
    for (let index = 2; used.has(filename); index += 1) {
      filename = `kegel-reminder-${version}-${platform}-${arch}-${index}${suffix}`;
    }
    used.add(filename);

    const target = join(releaseDir, filename);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    const content = readFileSync(target);
    const sha256 = createHash("sha256").update(content).digest("hex");
    const size = statSync(target).size;
    return {
      platform,
      arch,
      file: filename,
      size,
      sha256,
      url: `${publicUrl}/releases/${tag}/${filename}`,
    };
  })
  .toSorted((a, b) =>
    `${a.platform}-${a.arch}-${a.file}`.localeCompare(`${b.platform}-${b.arch}-${b.file}`),
  );

const manifest = {
  version,
  tag,
  releasedAt: new Date().toISOString(),
  assets,
};
writeFileSync(join(releaseDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(join(uploadDir, "latest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
writeFileSync(
  join(releaseDir, "checksums.txt"),
  `${assets.map((asset) => `${asset.sha256}  ${asset.file}`).join("\n")}\n`,
);
