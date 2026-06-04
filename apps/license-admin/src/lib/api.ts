declare const licenseAdminApiUrl: string;

const apiBase = licenseAdminApiUrl || "";
const tokenStorageKey = "license_admin_session";

/** 从 sessionStorage 读取后台登录 token，刷新页面后仍保持本次会话 */
export function getAdminToken() {
  return sessionStorage.getItem(tokenStorageKey) || "";
}

/** 保存后台登录 token，后续请求只通过请求头传递 */
export function setAdminToken(token: string) {
  sessionStorage.setItem(tokenStorageKey, token.trim());
}

/** 清理本地后台会话 */
export function clearAdminToken() {
  sessionStorage.removeItem(tokenStorageKey);
}

type Envelope<T> = {
  code: number;
  message: string;
  data?: T;
};

/** 统一请求授权后台 API，自动附带 token 并解包后端响应 */
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = new URL(path, apiBase || location.origin);
  const token = getAdminToken();
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "X-License-Admin-Token": token } : {}),
      ...options.headers,
    },
  });
  const payload = (await response.json()) as Envelope<T>;
  if (!response.ok || payload.code !== 0) {
    throw new Error(payload.message || "请求失败");
  }
  return payload.data as T;
}
