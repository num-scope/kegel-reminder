export type BackgroundKind = "color" | "image" | "preset";

export interface Background {
  kind: BackgroundKind;
  /** color: CSS 背景 ; image: 本地图片地址 ; preset: 内置屏保 ID */
  value: string;
}

export type ThemeMode = "light" | "dark" | "system";
export type CountdownStyle = "classic" | "flip" | "windows" | "macos" | "ring";
export type AppearanceSize = "small" | "normal" | "large";
export type ScreensaverImageFit = "cover" | "contain" | "stretch";

export interface AppConfig {
  /** 两次提醒之间的间隔（秒） */
  intervalSecs: number;
  /** 单次提肛倒计时时长（秒） */
  holdSecs: number;
  /** 提示文字 */
  message: string;
  /** 提示文字大小 */
  messageSize: AppearanceSize;
  /** 倒计时样式 */
  countdownStyle: CountdownStyle;
  /** 倒计时和进度大小 */
  progressSize: AppearanceSize;
  /** 文字颜色 */
  textColor: string;
  /** 提示背景 */
  background: Background;
  /** 屏保弹窗最近选择过的自定义图片 */
  customScreensaverImage: string;
  /** 自定义屏保图片显示方式 */
  screensaverImageFit: ScreensaverImageFit;
  /** 命中则跳过本轮提醒的进程名（小写，含或不含扩展名） */
  skipProcesses: string[];
  /** 智能识别会议、演示或录屏场景并跳过本轮提醒 */
  smartDndEnabled: boolean;
  /** 自动触发前提前发送系统通知的分钟数，0 表示关闭 */
  preNotifyMinutes: number;
  /** 距离工作时段结束小于等于该分钟数时跳过本轮，0 表示关闭 */
  endOfDaySkipMinutes: number;
  /** 开机自动启动 */
  autostart: boolean;
  /** 启动后自动检查更新 */
  autoUpdateEnabled: boolean;
  /** 开启后关闭窗口会自动进入轻量模式 */
  lightweightModeEnabled: boolean;
  /** 主窗口隐藏到托盘后隐藏 macOS Dock 图标 */
  hideDockIconOnClose: boolean;
  /** 暂停 */
  paused: boolean;
  /** 主题配色 */
  theme: ThemeMode;
  /** 是否只在指定工作时段提醒 */
  workingHoursEnabled: boolean;
  /** 工作时段开始，按当天第几分钟计算 */
  workStartMinute: number;
  /** 工作时段结束，按当天第几分钟计算 */
  workEndMinute: number;
  /** 工作日开关，顺序为周一到周日 */
  workDays: boolean[];
}

export type LicenseState = "trial" | "expired" | "licensed" | "clockTampered";

export interface LicenseInfo {
  licenseId: string;
  keyId?: string | null;
  email?: string | null;
  plan: string;
  issuedAt: number;
  expiresAt?: number | null;
  machineCode?: string | null;
}

export interface LicenseStatus {
  state: LicenseState;
  trialStartedAt: number;
  trialEndsAt: number;
  trialRemainingSecs: number;
  machineCode: string;
  license?: LicenseInfo | null;
}

export interface DailyStats {
  date: string;
  completed: number;
}

export interface ReminderStats {
  totalCompleted: number;
  currentStreakDays: number;
  lastCompletedDate?: string | null;
  lastCompletedAt?: number | null;
  days: DailyStats[];
}

/** 提醒间隔范围（分钟） */
export const INTERVAL_MIN_MIN = 30;
export const INTERVAL_MAX_MIN = 120;
/** 倒计时范围（秒） */
export const HOLD_MIN_SECS = 30;
export const HOLD_MAX_SECS = 300;
/** 超过此秒数提示「时间偏长」 */
export const HOLD_WARN_SECS = 120;
/** 提前系统通知范围（分钟），0 表示关闭 */
export const PRE_NOTIFY_MIN_MINUTES = 0;
export const PRE_NOTIFY_MAX_MINUTES = 10;
/** 下班前自动跳过范围（分钟），0 表示关闭 */
export const END_OF_DAY_SKIP_MIN_MINUTES = 0;
export const END_OF_DAY_SKIP_MAX_MINUTES = 30;

export const DEFAULT_CONFIG: AppConfig = {
  intervalSecs: 30 * 60,
  holdSecs: 60,
  message: "提肛时间到",
  messageSize: "normal",
  countdownStyle: "classic",
  progressSize: "normal",
  textColor: "#ffffff",
  background: { kind: "color", value: "rgba(0,0,0,0.85)" },
  customScreensaverImage: "",
  screensaverImageFit: "cover",
  skipProcesses: [],
  smartDndEnabled: false,
  preNotifyMinutes: 3,
  endOfDaySkipMinutes: 0,
  autostart: false,
  autoUpdateEnabled: true,
  lightweightModeEnabled: false,
  hideDockIconOnClose: false,
  paused: false,
  theme: "system",
  workingHoursEnabled: false,
  workStartMinute: 9 * 60,
  workEndMinute: 18 * 60,
  workDays: [true, true, true, true, true, false, false],
};
