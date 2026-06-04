import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { AppConfig, LicenseStatus } from "./types";

export async function getConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_config");
}

export async function setConfig(config: AppConfig): Promise<void> {
  await invoke("set_config", { config });
}

export async function triggerNow(): Promise<void> {
  await invoke("trigger_now");
}

export async function setPaused(paused: boolean): Promise<void> {
  await invoke("set_paused", { paused });
}

export async function getNextFireSecs(): Promise<number> {
  return invoke<number>("get_next_fire_secs");
}

export async function getLicenseStatus(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("get_license_status");
}

export async function activateLicense(key: string): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("activate_license", { key });
}

export async function deactivateLicense(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("deactivate_license");
}

export async function setAutostart(enable: boolean): Promise<void> {
  await invoke("set_autostart", { enable });
}

/** 枚举当前运行的进程名（小写、去重、排序），供白名单挑选 */
export async function listProcesses(): Promise<string[]> {
  return invoke<string[]>("list_processes");
}

/** 读取本地图片并转为 data URI，用于预览与覆盖窗口显示 */
export async function loadImageDataUri(path: string): Promise<string> {
  return invoke<string>("load_image_data_uri", { path });
}

/** 覆盖窗口完成倒计时后调用，由后端关闭所有覆盖窗口 */
export async function overlayFinished(): Promise<void> {
  await invoke("overlay_finished");
}

export interface OverlayPayload {
  message: string;
  textColor: string;
  background: AppConfig["background"];
  holdSecs: number;
}

/** 覆盖窗口启动时主动拉取 payload，避免错过后端广播事件后黑屏 */
export async function getCurrentOverlayPayload(): Promise<OverlayPayload | null> {
  return invoke<OverlayPayload | null>("get_current_overlay_payload");
}

export async function onOverlayShow(cb: (p: OverlayPayload) => void): Promise<UnlistenFn> {
  return listen<OverlayPayload>("overlay:show", (e) => cb(e.payload));
}

export async function onConfigChanged(cb: (c: AppConfig) => void): Promise<UnlistenFn> {
  return listen<AppConfig>("config:changed", (e) => cb(e.payload));
}

export async function onLicenseChanged(cb: (s: LicenseStatus) => void): Promise<UnlistenFn> {
  return listen<LicenseStatus>("license:changed", (e) => cb(e.payload));
}
