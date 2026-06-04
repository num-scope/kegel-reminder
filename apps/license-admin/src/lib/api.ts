declare const licenseAdminApiUrl: string;

const apiBase = licenseAdminApiUrl || "";
const tokenStorageKey = "license_admin_session";

export function getAdminToken() {
  return sessionStorage.getItem(tokenStorageKey) || "";
}

export function setAdminToken(token: string) {
  sessionStorage.setItem(tokenStorageKey, token.trim());
}

export function clearAdminToken() {
  sessionStorage.removeItem(tokenStorageKey);
}

type Envelope<T> = {
  code: number;
  message: string;
  data?: T;
};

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
