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
export const qqChannelQrUrl = "/images/kegel/qq_channel.jpg";
export const weixinPayUrl = "/images/kegel/pay/weixin.jpg";
export const alipayPayUrl = "/images/kegel/pay/zfb.jpg";

export const platformNames: Record<Platform, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
};

export const purchasePlans = [
  {
    id: "annual",
    name: "个人年度授权",
    price: "9.9",
    originalPrice: undefined,
    desc: "适合先长期使用一年",
  },
  {
    id: "lifetime",
    name: "长期授权",
    price: "19.9",
    originalPrice: "29.9",
    desc: "适合同一台电脑长期使用",
  },
] as const;

export const emptyPurchaseForm = {
  plan: "lifetime",
  email: "",
  contact: "",
  machineCode: "",
  paymentMethod: "",
  paymentNo: "",
  note: "",
};

export const paymentOptions = [
  { id: "微信", label: "微信", image: weixinPayUrl, hint: "微信扫一扫" },
  { id: "支付宝", label: "支付宝", image: alipayPayUrl, hint: "支付宝扫一扫" },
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
