/** 将 Unix 秒级时间格式化为后台表格使用的中文时间 */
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

/** 生成默认的新密钥编号，作为新建密钥输入框的初始值 */
export function nextRotatingKeyId(): string {
  return `${new Date().getFullYear()}-main`;
}
