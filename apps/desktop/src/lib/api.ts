import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { AppConfig, LicenseStatus, ReminderStats } from "./types";

export async function getConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_config");
}

export interface AppInfo {
  name: string;
  version: string;
}

export type RunningApp = {
  name: string;
  processName: string;
};

/** 读取应用名称、版本和标识，用于关于页 */
export async function getAppInfo(): Promise<AppInfo> {
  return invoke<AppInfo>("get_app_info");
}

/** 使用系统默认浏览器打开应用内允许的外部链接 */
export async function openExternalUrl(url: string): Promise<void> {
  await invoke("open_external_url", { url });
}

export type DesktopPlatform = "macos" | "windows" | "linux" | "unknown";

/** 读取当前运行平台，用于隐藏平台专属设置 */
export async function getPlatform(): Promise<DesktopPlatform> {
  return invoke<DesktopPlatform>("get_platform");
}

/** 保存完整配置并让后端重新计算提醒节奏 */
export async function setConfig(config: AppConfig): Promise<AppConfig> {
  return invoke<AppConfig>("set_config", { config });
}

/** 手动触发一次提醒，用于托盘菜单和设置页 */
export async function triggerNow(): Promise<void> {
  await invoke("trigger_now");
}

/** 使用尚未保存的配置打开全屏静态预览 */
export async function previewOverlay(config: AppConfig): Promise<void> {
  await invoke("preview_overlay", { config });
}

/** 切换提醒暂停状态，后端会同步刷新调度器 */
export async function setPaused(paused: boolean): Promise<void> {
  await invoke("set_paused", { paused });
}

/** 获取下一次提醒倒计时；后端禁用态会返回 u64::MAX */
export async function getNextFireSecs(): Promise<number> {
  return invoke<number>("get_next_fire_secs");
}

export type ReminderTimingStatus = "scheduled" | "waitingWorkingWindow" | "paused" | "disabled";

export interface ReminderTiming {
  status: ReminderTimingStatus;
  nextFireSecs: number | null;
}

/** 获取下一次提醒状态，区分非提醒时段、暂停、未授权和正常倒计时 */
export async function getReminderTiming(): Promise<ReminderTiming> {
  return invoke<ReminderTiming>("get_reminder_timing");
}

/** 读取本机授权状态，包含试用期、机器码和已激活授权 */
export async function getLicenseStatus(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("get_license_status");
}

/** 读取本地提醒完成统计 */
export async function getStats(): Promise<ReminderStats> {
  return invoke<ReminderStats>("get_stats");
}

/** 清空本地提醒完成统计 */
export async function resetStats(): Promise<ReminderStats> {
  return invoke<ReminderStats>("reset_stats");
}

/** 激活授权码，并返回后端重新计算后的授权状态 */
export async function activateLicense(key: string): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("activate_license", { key });
}

/** 移除当前设备保存的授权码，不影响试用记录 */
export async function deactivateLicense(): Promise<LicenseStatus> {
  return invoke<LicenseStatus>("deactivate_license");
}

/** 同步系统开机启动开关 */
export async function setAutostart(enable: boolean): Promise<void> {
  await invoke("set_autostart", { enable });
}

/** 枚举当前正在运行的用户应用，供白名单挑选 */
export async function listApps(): Promise<RunningApp[]> {
  return invoke<RunningApp[]>("list_apps");
}

/** 读取本地图片并转为 data URI，用于预览与覆盖窗口显示 */
export async function loadImageDataUri(path: string): Promise<string> {
  return invoke<string>("load_image_data_uri", { path });
}

/** 覆盖窗口完成倒计时后调用，由后端关闭所有覆盖窗口 */
export async function overlayFinished(): Promise<void> {
  await invoke("overlay_finished");
}

/** 覆盖窗口内容准备好后通知后端显示窗口 */
export async function overlayReady(label: string): Promise<void> {
  await invoke("overlay_ready", { label });
}

export interface OverlayPayload {
  message: string;
  messageSize: AppConfig["messageSize"];
  countdownStyle: AppConfig["countdownStyle"];
  progressSize: AppConfig["progressSize"];
  textColor: string;
  background: AppConfig["background"];
  screensaverImageFit: AppConfig["screensaverImageFit"];
  holdSecs: number;
  preview: boolean;
}

/** 覆盖窗口启动时主动拉取 payload，避免错过后端广播事件后黑屏 */
export async function getCurrentOverlayPayload(): Promise<OverlayPayload | null> {
  return invoke<OverlayPayload | null>("get_current_overlay_payload");
}

/** 监听后端广播的覆盖提醒数据 */
export async function onOverlayShow(cb: (p: OverlayPayload) => void): Promise<UnlistenFn> {
  return listen<OverlayPayload>("overlay:show", (e) => cb(e.payload));
}

/** 监听后端配置变更，保持多入口操作后的 UI 一致 */
export async function onConfigChanged(cb: (c: AppConfig) => void): Promise<UnlistenFn> {
  return listen<AppConfig>("config:changed", (e) => cb(e.payload));
}

/** 监听授权状态变更，激活或移除授权后即时刷新页面 */
export async function onLicenseChanged(cb: (s: LicenseStatus) => void): Promise<UnlistenFn> {
  return listen<LicenseStatus>("license:changed", (e) => cb(e.payload));
}

/** 监听提醒统计变化，倒计时完成后即时刷新统计页 */
export async function onStatsChanged(cb: (s: ReminderStats) => void): Promise<UnlistenFn> {
  return listen<ReminderStats>("stats:changed", (e) => cb(e.payload));
}
