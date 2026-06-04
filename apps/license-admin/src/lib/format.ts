export function formatUnix(seconds?: number | null): string {
  if (!seconds) return "永久";
  return new Date(seconds * 1000).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function nextRotatingKeyId(): string {
  return `${new Date().getFullYear()}-main`;
}
