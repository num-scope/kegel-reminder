export type Platform = "windows" | "macos" | "linux";

export type ReleaseAsset = {
  platform: Platform;
  arch: string;
  file: string;
  size: number;
  sha256: string;
  url: string;
};

export type ReleaseManifest = {
  version: string;
  tag: string;
  releasedAt: string;
  assets: ReleaseAsset[];
};

export const fallbackDownloadBaseUrl = "https://kegel-reminder-downloads.wu-clan.cc";
export const legacyDownloadBaseUrl = "https://pub-7bfc012d55b349fba6968555e34d5894.r2.dev";
export const releaseManifestUrl = "/api/latest";
export const qqUrl = "https://pd.qq.com/s/ckdyhy4vy?b=5";
export const contactUrl = qqUrl;
export const sponsorUrl = "https://wu-clan.github.io/sponsor/";
export const githubRepoUrl = "https://github.com/wu-clan/kegel-reminder";
export const qqChannelQrUrl = "/images/kegel/qq_channel.jpg";

export const platformNames: Record<Platform, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};

export const officialReleaseNotes = [
  "源码按 Apache-2.0 开放，可自行修改和自构建",
  "官方发行版继续保留授权和自动更新，以兼容既有授权用户",
  "赞助不是购买授权，只用于支持项目维护",
] as const;

export function normalizeReleaseManifest(manifest: ReleaseManifest): ReleaseManifest {
  return {
    ...manifest,
    assets: manifest.assets.map((asset) => ({
      ...asset,
      url: asset.url.replace(legacyDownloadBaseUrl, fallbackDownloadBaseUrl),
    })),
  };
}

export function manifestRequestUrl() {
  const url = new URL(releaseManifestUrl, window.location.origin);
  url.searchParams.set("_", String(Date.now()));
  return url.toString();
}

export function isReleaseManifest(value: unknown): value is ReleaseManifest {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<ReleaseManifest>;
  return (
    typeof item.version === "string" &&
    typeof item.tag === "string" &&
    typeof item.releasedAt === "string" &&
    Array.isArray(item.assets)
  );
}

export function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "windows";
  const userAgent = navigator.userAgent.toLowerCase();
  if (userAgent.includes("mac")) return "macos";
  if (userAgent.includes("linux")) return "linux";
  return "windows";
}

export function formatSize(size: number) {
  if (!size) return "安装包";
  const units = ["B", "KB", "MB", "GB"];
  let value = size;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

export function assetLabel(asset: ReleaseAsset) {
  if (asset.platform === "windows") return "Windows 安装程序";
  if (asset.platform === "macos" && asset.arch === "arm64") return "macOS Apple Silicon";
  if (asset.platform === "macos") return "macOS Intel";
  if (asset.file.endsWith(".deb")) return "Linux deb";
  if (asset.file.endsWith(".rpm")) return "Linux rpm";
  return "Linux AppImage";
}

export function externalLinkAttrs(url: string) {
  const external = url.startsWith("http");
  return {
    href: url,
    rel: external ? "noopener noreferrer" : undefined,
    target: external ? "_blank" : undefined,
  };
}
