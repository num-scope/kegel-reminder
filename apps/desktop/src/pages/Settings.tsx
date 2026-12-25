import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  getConfig,
  getAppInfo,
  getPlatform,
  openExternalUrl,
  setConfig as apiSetConfig,
  setAutostart,
  setPaused,
  triggerNow,
  previewOverlay,
  getReminderTiming,
  getLicenseStatus,
  getStats,
  resetStats,
  activateLicense,
  deactivateLicense,
  onConfigChanged,
  onLicenseChanged,
  onStatsChanged,
  listApps,
  loadImageDataUri,
} from "@/lib/api";
import type { AppInfo, RunningApp } from "@/lib/api";
import type { ReminderTiming } from "@/lib/api";
import {
  DEFAULT_CONFIG,
  INTERVAL_MIN_MIN,
  INTERVAL_MAX_MIN,
  HOLD_MIN_SECS,
  HOLD_MAX_SECS,
  HOLD_WARN_SECS,
  PRE_NOTIFY_MIN_MINUTES,
  PRE_NOTIFY_MAX_MINUTES,
  END_OF_DAY_SKIP_MIN_MINUTES,
  END_OF_DAY_SKIP_MAX_MINUTES,
  type AppConfig,
  type LicenseStatus,
  type ReminderStats,
  type ScreensaverImageFit,
  type ThemeMode,
} from "@/lib/types";
import { applyTheme } from "@/lib/theme";
import {
  checkForAppUpdate,
  installPendingAppUpdate,
  restartAppForUpdate,
  type AppUpdateInfo,
  type UpdateProgress,
} from "@/lib/updater";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn, formatDuration } from "@/lib/utils";
import { COUNTDOWN_STYLE_OPTIONS } from "@/components/countdown-display";
import { ReminderStagePreview } from "@/components/reminder-stage-preview";
import { SCREENSAVER_PRESETS } from "@/components/screensaver-background";
import { APPEARANCE_SIZE_OPTIONS } from "@/lib/appearance";
import {
  Bell,
  Palette,
  Gamepad2,
  Cog,
  Plus,
  Search,
  KeyRound,
  Copy,
  BarChart3,
  RotateCcw,
  Check,
  Eye,
  Download,
  Info,
  Globe2,
  MessageCircle,
  Github,
  ExternalLink,
} from "lucide-react";

type Section = "reminder" | "appearance" | "whitelist" | "general" | "stats" | "about" | "license";

const NAV: { id: Section; label: string; icon: typeof Bell }[] = [
  { id: "stats", label: "统计", icon: BarChart3 },
  { id: "general", label: "通用", icon: Cog },
  { id: "reminder", label: "提醒", icon: Bell },
  { id: "appearance", label: "外观", icon: Palette },
  { id: "whitelist", label: "白名单", icon: Gamepad2 },
  { id: "license", label: "授权", icon: KeyRound },
  { id: "about", label: "关于", icon: Info },
];

const OFFICIAL_SITE_URL = "https://kegel-reminder.wu-clan.cc";
const QQ_CHANNEL_URL = "https://pd.qq.com/s/ckdyhy4vy?b=5";
const GITHUB_HOME_URL = "https://github.com/wu-clan";

const WORK_DAY_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const TIME_HOURS = Array.from({ length: 24 }, (_, i) => i);
const TIME_MINUTES = Array.from({ length: 60 }, (_, i) => i);
const PANEL_CLASS = "rounded-xl border bg-card/80 p-5";
const SUB_PANEL_CLASS = "rounded-lg border bg-muted/20 p-3";

const EMPTY_STATS: ReminderStats = {
  totalCompleted: 0,
  currentStreakDays: 0,
  lastCompletedDate: null,
  lastCompletedAt: null,
  days: [],
};

const EMPTY_REMINDER_TIMING: ReminderTiming = {
  status: "scheduled",
  nextFireSecs: null,
};

const REMINDER_TEMPLATES = [
  {
    id: "kegel",
    label: "肛一下",
    desc: "经典默认节奏，适合长期坐班使用",
    config: {
      message: "该休息一下了",
      intervalSecs: 60 * 60,
      holdSecs: 60,
    },
  },
  {
    id: "move",
    label: "起身活动",
    desc: "更适合拉伸、走动和短暂离开屏幕",
    config: {
      message: "起来活动一下",
      intervalSecs: 50 * 60,
      holdSecs: 90,
    },
  },
  {
    id: "water",
    label: "喝水提醒",
    desc: "轻量中断，适合高频短提醒",
    config: {
      message: "喝口水，休息一下",
      intervalSecs: 45 * 60,
      holdSecs: 45,
    },
  },
  {
    id: "eyes",
    label: "护眼提醒",
    desc: "提醒自己看向远处，缓解长时间盯屏",
    config: {
      message: "看看远处",
      intervalSecs: 40 * 60,
      holdSecs: 60,
    },
  },
] satisfies Array<{
  id: string;
  label: string;
  desc: string;
  config: Pick<AppConfig, "message" | "intervalSecs" | "holdSecs">;
}>;

const SCREEN_IMAGE_FIT_OPTIONS = [
  {
    value: "cover",
    label: "填充屏幕",
  },
  {
    value: "contain",
    label: "完整显示",
  },
  {
    value: "stretch",
    label: "拉伸铺满",
  },
] satisfies Array<{ value: ScreensaverImageFit; label: string }>;

type ScreensaverDraft = Pick<AppConfig, "textColor" | "background" | "screensaverImageFit"> & {
  customImage: string;
};

/** 日期和时间选择器共用的两位数补零 */
function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

/** 将一天内分钟数压回 00:00 到 23:59 的安全范围 */
function normalizeDayMinute(minutes: number): number {
  return Math.max(0, Math.min(23 * 60 + 59, minutes));
}

/** 从一天内分钟数取小时部分 */
function dayMinuteHour(minutes: number): number {
  return Math.floor(normalizeDayMinute(minutes) / 60);
}

/** 从一天内分钟数取分钟部分 */
function dayMinuteMinute(minutes: number): number {
  return normalizeDayMinute(minutes) % 60;
}

/** 合并小时或分钟局部变更，避免时间选择器互相覆盖 */
function mergeDayMinute(current: number, patch: { hour?: number; minute?: number }): number {
  const hour = patch.hour ?? dayMinuteHour(current);
  const minute = patch.minute ?? dayMinuteMinute(current);
  return normalizeDayMinute(hour * 60 + minute);
}

/** 将 JS 周日开头的序号转换为业务使用的周一开头序号 */
function weekdayIndex(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 6 : day - 1;
}

/** 判断当前时间是否处于用户配置的提醒时段内 */
function isInWorkingReminderWindow(cfg: AppConfig, workDays: boolean[]): boolean {
  if (!cfg.workingHoursEnabled) return true;
  const now = new Date();
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  return (
    Boolean(workDays[weekdayIndex(now)]) &&
    currentMinute >= cfg.workStartMinute &&
    currentMinute < cfg.workEndMinute
  );
}

/** 将 Unix 秒级时间显示为桌面端授权详情需要的完整时间 */
function formatDate(seconds: number): string {
  const d = new Date(seconds * 1000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** 试用状态只展示天数，避免秒级倒计时造成焦虑和频繁刷新 */
function formatTrialRemaining(seconds: number): string {
  if (seconds <= 0) return "已结束";
  const days = Math.ceil(seconds / (24 * 60 * 60));
  return `剩余 ${days} 天`;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function offsetDate(days: number): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

function sumStatsSince(stats: ReminderStats, start: Date): number {
  const startKey = dateKey(start);
  return stats.days
    .filter((item) => item.date >= startKey)
    .reduce((sum, item) => sum + item.completed, 0);
}

function buildStatsRange(stats: ReminderStats, days: number) {
  const map = new Map(stats.days.map((item) => [item.date, item.completed]));
  const today = dateKey(new Date());
  return Array.from({ length: days }, (_, index) => {
    const date = offsetDate(index - days + 1);
    const key = dateKey(date);
    return {
      key,
      label: `${date.getMonth() + 1}/${date.getDate()}`,
      completed: map.get(key) || 0,
      isToday: key === today,
    };
  });
}

function formatLastCompleted(seconds?: number | null) {
  if (!seconds) return "暂无记录";
  const d = new Date(seconds * 1000);
  const today = dateKey(new Date());
  const day = dateKey(d);
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return day === today ? `今天 ${time}` : `${d.getMonth() + 1}/${d.getDate()} ${time}`;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function formatPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

/** 设置页分区标题，统一标题和描述的视觉间距 */
function SectionHeader({ title, desc }: { title: string; desc?: string }) {
  return (
    <div className="space-y-1 border-b pb-4">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
    </div>
  );
}

/** 关于页使用的应用标识，保持和安装包图标一致的 K 形态 */
function AppLogoMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1024 1024" fill="none" aria-hidden="true">
      <path
        d="M278 146C278 119.49 299.49 98 326 98H384C410.51 98 432 119.49 432 146V878C432 904.51 410.51 926 384 926H326C299.49 926 278 904.51 278 878V146Z"
        fill="currentColor"
      />
      <path
        d="M408.45 514.71C386.846 497.312 383.438 465.713 400.836 444.11L667.76 112.7C685.157 91.096 716.756 87.688 738.36 105.086L783.55 141.47C805.154 158.868 808.562 190.466 791.164 212.07L524.24 543.48C506.843 565.084 475.244 568.492 453.64 551.094L408.45 514.71Z"
        fill="currentColor"
      />
      <path
        d="M401.793 585.227C381.694 566.098 380.908 534.295 400.037 514.196L440.033 472.177C459.162 452.078 490.965 451.292 511.064 470.421L814.207 758.773C834.306 777.902 835.092 809.705 815.963 829.804L775.967 871.823C756.838 891.922 725.035 892.708 704.936 873.579L401.793 585.227Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** 可清空的数字输入框，失焦时再回填合法范围 */
function NumberField(props: {
  id: string;
  value: number;
  min?: number;
  max?: number;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (v: number) => void;
  unit?: string;
  hint?: string;
}) {
  const [text, setText] = useState(String(props.value));

  useEffect(() => {
    setText(String(props.value));
  }, [props.value]);

  const commit = (value: string) => {
    const trimmed = value.trim();
    if (trimmed === "") {
      setText(String(props.value));
      return;
    }
    const next = Number(trimmed);
    if (Number.isFinite(next)) {
      props.onChange(Math.trunc(next));
    } else {
      setText(String(props.value));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Input
          id={props.id}
          type="number"
          min={props.min}
          max={props.max}
          disabled={props.disabled}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            setText(next);
            if (next.trim() !== "") {
              commit(next);
            }
          }}
          onBlur={(e: FocusEvent<HTMLInputElement>) => commit(e.target.value)}
          className={cn(
            "w-full [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
            props.unit && "pr-12",
            props.invalid && "border-destructive",
            props.disabled && "opacity-60",
          )}
        />
        {props.unit && (
          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
            {props.unit}
          </span>
        )}
      </div>
      {props.hint && <span className="text-xs text-muted-foreground">{props.hint}</span>}
    </div>
  );
}

/** shadcn Select 版本的时间选择器，避免系统原生 select 在暗色模式下不可读 */
function TimeSelect(props: { id: string; value: number; onChange: (value: number) => void }) {
  const hour = dayMinuteHour(props.value);
  const minute = dayMinuteMinute(props.value);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
      <Select
        value={String(hour)}
        onValueChange={(value) =>
          props.onChange(mergeDayMinute(props.value, { hour: Number(value) }))
        }
      >
        <SelectTrigger id={`${props.id}-hour`} className="h-9 rounded-md bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TIME_HOURS.map((item) => (
            <SelectItem key={item} value={String(item)}>
              {pad2(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-sm text-muted-foreground">:</span>
      <Select
        value={String(minute)}
        onValueChange={(value) =>
          props.onChange(mergeDayMinute(props.value, { minute: Number(value) }))
        }
      >
        <SelectTrigger id={`${props.id}-minute`} className="h-9 rounded-md bg-background">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TIME_MINUTES.map((item) => (
            <SelectItem key={item} value={String(item)}>
              {pad2(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** 主设置页，聚合提醒、外观、白名单、通用设置和授权管理 */
export default function Settings() {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_CONFIG);
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const savedCfgRef = useRef<AppConfig>(DEFAULT_CONFIG);
  const sectionRef = useRef<Section>("stats");
  const [license, setLicense] = useState<LicenseStatus | null>(null);
  const [stats, setStats] = useState<ReminderStats>(EMPTY_STATS);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activating, setActivating] = useState(false);
  const [reminderTiming, setReminderTiming] = useState<ReminderTiming>(EMPTY_REMINDER_TIMING);
  const [skipText, setSkipText] = useState("");
  const [licenseKey, setLicenseKey] = useState("");
  const [licenseError, setLicenseError] = useState("");
  const [machineCopied, setMachineCopied] = useState(false);
  const [section, setSection] = useState<Section>("stats");
  const [screensaverOpen, setScreensaverOpen] = useState(false);
  const [screensaverDraft, setScreensaverDraft] = useState<ScreensaverDraft>({
    textColor: DEFAULT_CONFIG.textColor,
    background: { ...DEFAULT_CONFIG.background },
    customImage: DEFAULT_CONFIG.customScreensaverImage,
    screensaverImageFit: DEFAULT_CONFIG.screensaverImageFit,
  });

  const [bgUri, setBgUri] = useState("");
  const [screensaverDraftBgUri, setScreensaverDraftBgUri] = useState("");
  const [procList, setProcList] = useState<RunningApp[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [procFilter, setProcFilter] = useState("");
  const [isMacos, setIsMacos] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress>({ phase: "idle" });
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState("");
  const updateMessageTimerRef = useRef<number | null>(null);

  useEffect(() => {
    sectionRef.current = section;
  }, [section]);

  const storeSavedConfig = useCallback((next: AppConfig) => {
    savedCfgRef.current = next;
  }, []);

  const refreshReminderTiming = useCallback(async () => {
    setReminderTiming(await getReminderTiming());
  }, []);

  useEffect(() => {
    let unlistenConfig: (() => void) | undefined;
    let unlistenLicense: (() => void) | undefined;
    let unlistenStats: (() => void) | undefined;
    (async () => {
      const [c, l, s, info, platform] = await Promise.all([
        getConfig(),
        getLicenseStatus(),
        getStats(),
        getAppInfo(),
        getPlatform().catch(() => "unknown" as const),
      ]);
      setCfg(c);
      storeSavedConfig(c);
      setLicense(l);
      setStats(s);
      setAppInfo(info);
      setIsMacos(platform === "macos");
      setSkipText(c.skipProcesses.join("\n"));
      setLoaded(true);
      unlistenConfig = await onConfigChanged((n) => {
        storeSavedConfig(n);
        const currentSection = sectionRef.current;
        if (currentSection === "stats" || currentSection === "license") {
          setCfg(n);
          setSkipText(n.skipProcesses.join("\n"));
          return;
        }
        setCfg((prev) => ({
          ...prev,
          theme: n.theme,
          paused: n.paused,
          autoUpdateEnabled: n.autoUpdateEnabled,
          lightweightModeEnabled: n.lightweightModeEnabled,
          customScreensaverImage: n.customScreensaverImage,
        }));
      });
      unlistenLicense = await onLicenseChanged(setLicense);
      unlistenStats = await onStatsChanged(setStats);
    })();
    return () => {
      unlistenConfig?.();
      unlistenLicense?.();
      unlistenStats?.();
    };
  }, [storeSavedConfig]);

  useEffect(() => {
    if (!loaded || !savedCfgRef.current.autoUpdateEnabled) return undefined;
    const timer = window.setTimeout(() => {
      checkForAppUpdate()
        .then((availableUpdate) => {
          if (!availableUpdate) return undefined;
          setUpdateInfo(availableUpdate);
          setUpdateMessage("");
          setUpdateDialogOpen(true);
          return undefined;
        })
        .catch(() => undefined);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [loaded]);

  useEffect(() => {
    let t: number | undefined;
    const tick = async () => {
      try {
        await refreshReminderTiming();
      } catch {
        /* noop */
      }
      t = window.setTimeout(tick, 1000);
    };
    tick();
    return () => {
      if (t) window.clearTimeout(t);
    };
  }, [refreshReminderTiming]);

  useEffect(() => {
    applyTheme(cfg.theme);
  }, [cfg.theme]);

  useEffect(() => {
    return () => {
      if (updateMessageTimerRef.current) {
        window.clearTimeout(updateMessageTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cfg.background.kind === "image" && cfg.background.value) {
      loadImageDataUri(cfg.background.value)
        .then(setBgUri)
        .catch(() => setBgUri(""));
    } else {
      setBgUri("");
    }
  }, [cfg.background]);

  useEffect(() => {
    if (screensaverDraft.customImage) {
      loadImageDataUri(screensaverDraft.customImage)
        .then(setScreensaverDraftBgUri)
        .catch(() => setScreensaverDraftBgUri(""));
    } else {
      setScreensaverDraftBgUri("");
    }
  }, [screensaverDraft.customImage]);

  const update = useCallback(<K extends keyof AppConfig>(k: K, v: AppConfig[K]) => {
    setCfg((p) => ({ ...p, [k]: v }));
  }, []);

  const resetConfigDraft = useCallback(() => {
    const current = savedCfgRef.current;
    setCfg(current);
    setSkipText(current.skipProcesses.join("\n"));
  }, []);

  const switchSection = (next: Section) => {
    if (next !== section) {
      resetConfigDraft();
    }
    setSection(next);
  };

  const changeTheme = async (theme: ThemeMode) => {
    setCfg((prev) => ({ ...prev, theme }));
    const fresh = await apiSetConfig({ ...savedCfgRef.current, theme });
    storeSavedConfig(fresh);
    setCfg((prev) => ({ ...prev, theme: fresh.theme }));
  };

  const changeAutoUpdate = async (autoUpdateEnabled: boolean) => {
    setCfg((prev) => ({ ...prev, autoUpdateEnabled }));
    const fresh = await apiSetConfig({ ...savedCfgRef.current, autoUpdateEnabled });
    storeSavedConfig(fresh);
    setCfg((prev) => ({ ...prev, autoUpdateEnabled: fresh.autoUpdateEnabled }));
  };

  const showUpdateMessage = useCallback((message: string) => {
    if (updateMessageTimerRef.current) {
      window.clearTimeout(updateMessageTimerRef.current);
    }
    setUpdateMessage(message);
    updateMessageTimerRef.current = window.setTimeout(() => {
      setUpdateMessage("");
      updateMessageTimerRef.current = null;
    }, 3000);
  }, []);

  const checkUpdate = async (manual = true) => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateMessage("");
    setUpdateProgress({ phase: "checking" });
    try {
      const availableUpdate = await checkForAppUpdate();
      setUpdateInfo(availableUpdate);
      setUpdateProgress({ phase: "idle" });
      if (availableUpdate) {
        setUpdateDialogOpen(true);
      } else if (manual) {
        showUpdateMessage("当前已是最新版本");
      }
    } catch (err) {
      setUpdateProgress({ phase: "idle" });
      if (manual) {
        showUpdateMessage(err instanceof Error ? err.message : "检查更新失败");
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const installUpdate = async () => {
    setUpdateMessage("");
    try {
      await installPendingAppUpdate(setUpdateProgress);
    } catch (err) {
      setUpdateProgress({
        phase: "error",
        message: err instanceof Error ? err.message : "更新安装失败",
      });
    }
  };

  const restartForUpdate = async () => {
    try {
      await restartAppForUpdate();
    } catch (err) {
      setUpdateProgress({
        phase: "error",
        message: err instanceof Error ? err.message : "重启应用失败",
      });
    }
  };

  const intervalMin = Math.round(cfg.intervalSecs / 60);
  const intervalErr = intervalMin < INTERVAL_MIN_MIN || intervalMin > INTERVAL_MAX_MIN;
  const holdErr = cfg.holdSecs < HOLD_MIN_SECS || cfg.holdSecs > HOLD_MAX_SECS;
  const preNotifyErr =
    cfg.preNotifyMinutes < PRE_NOTIFY_MIN_MINUTES || cfg.preNotifyMinutes > PRE_NOTIFY_MAX_MINUTES;
  const endOfDaySkipErr =
    cfg.endOfDaySkipMinutes < END_OF_DAY_SKIP_MIN_MINUTES ||
    cfg.endOfDaySkipMinutes > END_OF_DAY_SKIP_MAX_MINUTES;
  const workDays = cfg.workDays.length === 7 ? cfg.workDays : DEFAULT_CONFIG.workDays;
  const workingHoursTimeErr = cfg.workingHoursEnabled && cfg.workStartMinute >= cfg.workEndMinute;
  const workingHoursDaysErr = cfg.workingHoursEnabled && !workDays.some(Boolean);
  const inWorkingReminderWindow = isInWorkingReminderWindow(cfg, workDays);
  const hasError =
    intervalErr ||
    holdErr ||
    preNotifyErr ||
    endOfDaySkipErr ||
    workingHoursTimeErr ||
    workingHoursDaysErr;
  const isEntitled = license?.state === "trial" || license?.state === "licensed";
  const showSaveFooter = section !== "stats" && section !== "about" && section !== "license";
  const licenseStateText =
    license?.state === "licensed"
      ? "已授权"
      : license?.state === "trial"
        ? "试用中"
        : license?.state === "clockTampered"
          ? "系统时间异常"
          : "试用已结束";
  const licenseStateDesc =
    license?.state === "licensed"
      ? "授权已激活，提醒功能可正常使用"
      : license?.state === "trial"
        ? "试用期内可使用全部功能"
        : license?.state === "clockTampered"
          ? "检测到系统时间回拨，请恢复正确时间后继续使用"
          : "试用已结束，激活授权后继续使用";
  const licenseStatusClass =
    license?.state === "licensed"
      ? "border-primary/25 bg-primary/15 text-primary"
      : license?.state === "trial"
        ? "border-amber-500/25 bg-amber-500/15 text-amber-600 dark:text-amber-300"
        : "border-destructive/25 bg-destructive/10 text-destructive";
  const entitlementText =
    license?.state === "licensed"
      ? license.license?.expiresAt
        ? formatDate(license.license.expiresAt)
        : "永久授权"
      : license?.state === "clockTampered"
        ? "时间异常"
        : license
          ? formatTrialRemaining(license.trialRemainingSecs)
          : "—";
  const hasLifetimeLicense =
    license?.state === "licensed" && !!license.license && !license.license.expiresAt;
  const todayCompleted =
    stats.days.find((item) => item.date === dateKey(new Date()))?.completed || 0;
  const weekStart = offsetDate(-weekdayIndex(new Date()));
  const weekCompleted = sumStatsSince(stats, weekStart);
  const monthStart = offsetDate(-29);
  const monthCompleted = sumStatsSince(stats, monthStart);
  const lastFourteenDays = buildStatsRange(stats, 14);
  const maxTrendCompleted = Math.max(...lastFourteenDays.map((item) => item.completed), 1);
  const activeDaysInMonth = buildStatsRange(stats, 30).filter((item) => item.completed > 0).length;
  const averageSevenDays =
    buildStatsRange(stats, 7).reduce((sum, item) => sum + item.completed, 0) / 7;
  const bestDay = stats.days.reduce<(typeof stats.days)[number] | null>(
    (best, item) => (!best || item.completed > best.completed ? item : best),
    null,
  );
  const lastCompletedText = formatLastCompleted(stats.lastCompletedAt);

  const save = async () => {
    if (hasError) return;
    setSaving(true);
    try {
      const skipProcesses = skipText
        .split(/\r?\n/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const next: AppConfig = { ...cfg, skipProcesses };
      await apiSetConfig(next);
      await setAutostart(next.autostart);
      const fresh = await getConfig();
      setCfg(fresh);
      storeSavedConfig(fresh);
      setSkipText(fresh.skipProcesses.join("\n"));
      await refreshReminderTiming();
    } finally {
      setSaving(false);
    }
  };

  const togglePause = async () => {
    const np = !cfg.paused;
    await setPaused(np);
    update("paused", np);
    await refreshReminderTiming();
  };

  const trigger = async () => {
    if (!isEntitled) {
      switchSection("license");
      setLicenseError("试用已结束，购买授权后可继续使用");
      return;
    }
    await triggerNow();
  };

  const submitLicense = async () => {
    const key = licenseKey.trim();
    if (!key) {
      setLicenseError("请输入授权码");
      return;
    }
    setActivating(true);
    setLicenseError("");
    try {
      const next = await activateLicense(key);
      setLicense(next);
      setLicenseKey("");
      await refreshReminderTiming();
    } catch (err) {
      setLicenseError(err instanceof Error ? err.message : String(err));
    } finally {
      setActivating(false);
    }
  };

  const copyMachineCode = async () => {
    if (!license?.machineCode) return;
    await navigator.clipboard.writeText(license.machineCode);
    setMachineCopied(true);
    window.setTimeout(() => setMachineCopied(false), 1500);
  };

  const removeLicense = async () => {
    const confirmed = window.confirm("移除后此设备需要重新输入授权码才能恢复授权，确定继续吗");
    if (!confirmed) return;
    const next = await deactivateLicense();
    setLicense(next);
    await refreshReminderTiming();
  };

  const applyReminderTemplate = (templateId: string) => {
    const template = REMINDER_TEMPLATES.find((item) => item.id === templateId);
    if (!template) return;
    const confirmed = window.confirm("应用模板会更新提醒文案、间隔和倒计时，是否继续");
    if (!confirmed) return;
    setCfg((prev) => ({
      ...prev,
      ...template.config,
    }));
  };

  const resetScreensaverDraft = () => {
    setScreensaverDraft((prev) => ({
      textColor: cfg.textColor,
      background: { ...cfg.background },
      customImage:
        cfg.customScreensaverImage ||
        (cfg.background.kind === "image" ? cfg.background.value : prev.customImage),
      screensaverImageFit: cfg.screensaverImageFit,
    }));
  };

  const openScreensaverDialog = () => {
    resetScreensaverDraft();
    setScreensaverOpen(true);
  };

  const applyScreensaverPreset = (presetId: string) => {
    const preset = SCREENSAVER_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    setScreensaverDraft((prev) => ({
      ...prev,
      textColor: preset.textColor,
      background: { kind: "preset", value: preset.id },
    }));
  };

  const selectCustomScreensaver = () => {
    if (!screensaverDraft.customImage) {
      void pickScreensaverImage();
      return;
    }
    setScreensaverDraft((prev) => ({
      ...prev,
      background: { kind: "image", value: prev.customImage },
    }));
  };

  const closeScreensaverDialog = (visible: boolean) => {
    if (visible) {
      resetScreensaverDraft();
    }
    setScreensaverOpen(visible);
  };

  const confirmScreensaverDialog = async () => {
    const fresh = await apiSetConfig({
      ...savedCfgRef.current,
      textColor: screensaverDraft.textColor,
      background: { ...screensaverDraft.background },
      customScreensaverImage: screensaverDraft.customImage,
      screensaverImageFit: screensaverDraft.screensaverImageFit,
    });
    storeSavedConfig(fresh);
    setCfg((prev) => ({
      ...prev,
      textColor: fresh.textColor,
      background: { ...fresh.background },
      customScreensaverImage: fresh.customScreensaverImage,
      screensaverImageFit: fresh.screensaverImageFit,
    }));
    setScreensaverOpen(false);
  };

  const previewScreensaver = async () => {
    await previewOverlay({
      ...cfg,
      textColor: screensaverDraft.textColor,
      background: { ...screensaverDraft.background },
      screensaverImageFit: screensaverDraft.screensaverImageFit,
    });
  };

  const clearStats = async () => {
    const confirmed = window.confirm("清空后无法恢复，确定清空提醒统计吗");
    if (!confirmed) return;
    setStats(await resetStats());
  };

  const pickScreensaverImage = async () => {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"] }],
    });
    if (typeof selected === "string") {
      setScreensaverDraft((prev) => ({
        ...prev,
        background: { kind: "image", value: selected },
        customImage: selected,
        screensaverImageFit: "cover",
      }));
      const fresh = await apiSetConfig({
        ...savedCfgRef.current,
        customScreensaverImage: selected,
      });
      storeSavedConfig(fresh);
      setCfg((prev) => ({
        ...prev,
        customScreensaverImage: fresh.customScreensaverImage,
      }));
    }
  };

  const scan = async () => {
    setScanning(true);
    try {
      setProcList(await listApps());
      setScanOpen(true);
    } finally {
      setScanning(false);
    }
  };

  const currentSkips = useMemo(
    () =>
      new Set(
        skipText
          .split(/\r?\n/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    [skipText],
  );

  const addProc = (app: RunningApp) => {
    if (currentSkips.has(app.processName)) return;
    setSkipText([...currentSkips, app.processName].join("\n"));
  };

  const toggleWorkDay = (index: number, checked: boolean) => {
    const next = [...workDays];
    next[index] = checked;
    update("workDays", next);
  };

  const filteredProcs = useMemo(() => {
    const keyword = procFilter.trim().toLowerCase();
    if (!keyword) return procList;
    return procList.filter((app) => {
      const name = app.name.toLowerCase();
      return app.processName.includes(keyword) || name.includes(keyword);
    });
  }, [procList, procFilter]);

  const updateProgressText = (() => {
    if (updateProgress.phase === "checking") return "正在检查更新";
    if (updateProgress.phase === "downloading") {
      const downloaded = formatBytes(updateProgress.downloaded);
      return updateProgress.total
        ? `正在下载 ${downloaded} / ${formatBytes(updateProgress.total)}`
        : `正在下载 ${downloaded}`;
    }
    if (updateProgress.phase === "installing") return "正在安装更新";
    if (updateProgress.phase === "ready") return "更新已安装，重启应用后生效";
    if (updateProgress.phase === "error") return updateProgress.message;
    return "";
  })();
  const updateBusy =
    updateProgress.phase === "downloading" || updateProgress.phase === "installing";
  const updateReady = updateProgress.phase === "ready";
  const downloadPercent =
    updateProgress.phase === "downloading" && updateProgress.total
      ? Math.min(1, Math.max(0, updateProgress.downloaded / updateProgress.total))
      : null;
  const reminderDisabled = !isEntitled || reminderTiming.status === "disabled";
  const reminderPaused = cfg.paused || reminderTiming.status === "paused";
  const reminderWaitingWorkingWindow =
    !reminderDisabled &&
    !reminderPaused &&
    (reminderTiming.status === "waitingWorkingWindow" ||
      (cfg.workingHoursEnabled && !inWorkingReminderWindow));
  const reminderTitle = reminderDisabled
    ? "未授权"
    : reminderPaused
      ? "已暂停"
      : reminderWaitingWorkingWindow
        ? "非提醒时段"
        : reminderTiming.nextFireSecs == null
          ? "同步中"
          : formatDuration(reminderTiming.nextFireSecs);
  const reminderDesc = reminderDisabled
    ? licenseStateText
    : reminderPaused
      ? "提醒已暂停"
      : reminderWaitingWorkingWindow
        ? "等待工作时段"
        : "距下次提醒";
  if (!loaded) {
    return (
      <div className="flex h-screen items-center justify-center text-muted-foreground">
        加载配置中…
      </div>
    );
  }

  return (
    <div className="flex h-screen">
      <aside className="flex w-60 shrink-0 flex-col border-r bg-muted/30 p-3">
        <div className="px-2 py-4">
          <div className="text-3xl font-bold tabular-nums">{reminderTitle}</div>
          <div className="mt-1 text-xs text-muted-foreground">{reminderDesc}</div>
        </div>
        <nav className="mt-2 space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => switchSection(item.id)}
                className={
                  "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors " +
                  (section === item.id ? "bg-primary text-primary-foreground" : "hover:bg-accent")
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2 px-1 pt-3">
          <Button variant="outline" className="w-full" onClick={trigger}>
            立即触发
          </Button>
          <Button
            variant={cfg.paused ? "default" : "secondary"}
            className="w-full"
            onClick={togglePause}
          >
            {cfg.paused ? "恢复提醒" : "暂停提醒"}
          </Button>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto">
          <div className="w-full px-8 py-8">
            {section === "general" && (
              <div className="space-y-6">
                <SectionHeader title="通用" desc="应用偏好" />
                <div className="space-y-5 px-1">
                  <div className="max-w-sm space-y-2">
                    <Label htmlFor="theme">主题配色</Label>
                    <Select
                      value={cfg.theme}
                      onValueChange={(value) => void changeTheme(value as ThemeMode)}
                    >
                      <SelectTrigger id="theme" className="h-9 rounded-md bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="light">亮色</SelectItem>
                        <SelectItem value="dark">暗色</SelectItem>
                        <SelectItem value="system">跟随系统</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 border-t pt-5">
                    <div className="flex items-center justify-between gap-4 py-2">
                      <div>
                        <Label htmlFor="autostart">开机自动启动</Label>
                        <p className="mt-1 text-sm text-muted-foreground">
                          登录系统后自动开启提醒，无需手动启动应用
                        </p>
                      </div>
                      <Switch
                        id="autostart"
                        checked={cfg.autostart}
                        onCheckedChange={(v) => update("autostart", v)}
                      />
                    </div>
                    {isMacos && (
                      <div className="flex items-center justify-between gap-4 py-2">
                        <div>
                          <Label htmlFor="hide-dock-icon">关闭窗口后不显示 Dock 图标</Label>
                          <p className="mt-1 text-sm text-muted-foreground">
                            关闭窗口后保持后台提醒，让桌面更清爽
                          </p>
                        </div>
                        <Switch
                          id="hide-dock-icon"
                          checked={cfg.hideDockIconOnClose}
                          onCheckedChange={(v) => update("hideDockIconOnClose", v)}
                        />
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-4 py-2">
                      <div>
                        <Label htmlFor="lightweight-mode">轻量模式</Label>
                        <p className="mt-1 text-sm text-muted-foreground">
                          开启后，关闭窗口会自动进入轻量模式，保留托盘提醒
                        </p>
                      </div>
                      <Switch
                        id="lightweight-mode"
                        checked={cfg.lightweightModeEnabled}
                        onCheckedChange={(v) => update("lightweightModeEnabled", v)}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === "reminder" && (
              <div className="space-y-6">
                <SectionHeader title="提醒" desc="设置间隔与每次提肛时长" />
                <div className="space-y-5">
                  <div className={PANEL_CLASS}>
                    <div className="mb-5">
                      <div className="text-sm font-medium">提醒节奏</div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        选择模板，或手动调整提醒间隔和倒计时
                      </p>
                    </div>

                    <div className="grid gap-4 lg:grid-cols-3">
                      <div className="space-y-2">
                        <Label htmlFor="interval">提醒间隔</Label>
                        <NumberField
                          id="interval"
                          value={intervalMin}
                          min={INTERVAL_MIN_MIN}
                          max={INTERVAL_MAX_MIN}
                          invalid={intervalErr}
                          onChange={(v) => update("intervalSecs", v * 60)}
                          unit="分钟"
                          hint={`范围 ${INTERVAL_MIN_MIN}–${INTERVAL_MAX_MIN} 分钟`}
                        />
                        {intervalErr && (
                          <p className="text-sm text-destructive">
                            间隔需在 {INTERVAL_MIN_MIN}–{INTERVAL_MAX_MIN} 分钟之间
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="hold">每次提肛倒计时</Label>
                        <NumberField
                          id="hold"
                          value={cfg.holdSecs}
                          min={HOLD_MIN_SECS}
                          max={HOLD_MAX_SECS}
                          invalid={holdErr}
                          onChange={(v) => update("holdSecs", v)}
                          unit="秒"
                          hint={`范围 ${HOLD_MIN_SECS}–${HOLD_MAX_SECS} 秒`}
                        />
                        {holdErr && (
                          <p className="text-sm text-destructive">
                            倒计时需在 {HOLD_MIN_SECS}–{HOLD_MAX_SECS} 秒之间
                          </p>
                        )}
                        {!holdErr && cfg.holdSecs > HOLD_WARN_SECS && (
                          <p className="text-sm text-amber-500">
                            超过 {HOLD_WARN_SECS} 秒强度较高，请量力而行
                          </p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="pre-notify">提前系统通知</Label>
                        <NumberField
                          id="pre-notify"
                          value={cfg.preNotifyMinutes}
                          min={PRE_NOTIFY_MIN_MINUTES}
                          max={PRE_NOTIFY_MAX_MINUTES}
                          invalid={preNotifyErr}
                          onChange={(v) => update("preNotifyMinutes", v)}
                          unit="分钟"
                          hint={`0 表示关闭，范围 ${PRE_NOTIFY_MIN_MINUTES}–${PRE_NOTIFY_MAX_MINUTES} 分钟`}
                        />
                        {preNotifyErr && (
                          <p className="text-sm text-destructive">
                            提前通知需在 {PRE_NOTIFY_MIN_MINUTES}–{PRE_NOTIFY_MAX_MINUTES} 分钟之间
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                      {REMINDER_TEMPLATES.map((item) => (
                        <button
                          key={item.id}
                          className="rounded-lg border bg-muted/20 p-3 text-left transition-colors hover:bg-accent"
                          type="button"
                          onClick={() => applyReminderTemplate(item.id)}
                        >
                          <div className="text-sm font-medium">{item.label}</div>
                          <div className="mt-1 text-xs leading-5 text-muted-foreground">
                            {item.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className={PANEL_CLASS}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <Label htmlFor="working-hours">工作时段提醒</Label>
                        <p className="mt-1 text-sm text-muted-foreground">
                          开启后只会在指定星期和时间段内自动提醒
                        </p>
                      </div>
                      <Switch
                        id="working-hours"
                        checked={cfg.workingHoursEnabled}
                        onCheckedChange={(v) => update("workingHoursEnabled", v)}
                      />
                    </div>

                    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="space-y-2">
                        <Label htmlFor="work-start-hour">开始时间</Label>
                        <TimeSelect
                          id="work-start"
                          value={cfg.workStartMinute}
                          onChange={(value) => update("workStartMinute", value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="work-end-hour">结束时间</Label>
                        <TimeSelect
                          id="work-end"
                          value={cfg.workEndMinute}
                          onChange={(value) => update("workEndMinute", value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="end-of-day-skip">下班前自动跳过</Label>
                        <NumberField
                          id="end-of-day-skip"
                          value={cfg.endOfDaySkipMinutes}
                          min={END_OF_DAY_SKIP_MIN_MINUTES}
                          max={END_OF_DAY_SKIP_MAX_MINUTES}
                          disabled={!cfg.workingHoursEnabled}
                          invalid={endOfDaySkipErr}
                          onChange={(v) => update("endOfDaySkipMinutes", v)}
                          unit="分钟"
                          hint={`0 表示关闭，范围 ${END_OF_DAY_SKIP_MIN_MINUTES}–${END_OF_DAY_SKIP_MAX_MINUTES} 分钟`}
                        />
                        {endOfDaySkipErr && (
                          <p className="text-sm text-destructive">
                            自动跳过需在 {END_OF_DAY_SKIP_MIN_MINUTES}–{END_OF_DAY_SKIP_MAX_MINUTES}{" "}
                            分钟之间
                          </p>
                        )}
                      </div>
                    </div>

                    {workingHoursTimeErr && (
                      <p className="mt-3 text-sm text-destructive">结束时间必须晚于开始时间</p>
                    )}

                    <div className="mt-5 space-y-3">
                      <div>
                        <Label>生效星期</Label>
                        <p className="mt-1 text-sm text-muted-foreground">
                          默认工作日提醒，周末不提醒
                        </p>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {WORK_DAY_LABELS.map((label, index) => (
                          <div
                            key={label}
                            className={cn(
                              "flex items-center justify-between rounded-lg border bg-muted/20 px-3 py-2 text-sm",
                              !cfg.workingHoursEnabled && "opacity-55",
                            )}
                          >
                            <span>{label}</span>
                            <Switch
                              checked={workDays[index]}
                              disabled={!cfg.workingHoursEnabled}
                              onCheckedChange={(v) => toggleWorkDay(index, v)}
                            />
                          </div>
                        ))}
                      </div>
                      {workingHoursDaysErr && (
                        <p className="text-sm text-destructive">至少选择一个生效星期</p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === "appearance" && (
              <div className="space-y-6">
                <SectionHeader title="外观" desc="覆盖窗口的文字与背景" />
                <div className="space-y-6">
                  <div className="space-y-5">
                    <div className="px-1">
                      <div className="space-y-2">
                        <Label htmlFor="msg">提示文字</Label>
                        <Input
                          id="msg"
                          value={cfg.message}
                          maxLength={64}
                          onChange={(e) => update("message", e.target.value)}
                        />
                      </div>
                      <div className="mt-5 grid gap-4 md:grid-cols-3">
                        <div className="space-y-2">
                          <Label htmlFor="countdown-style">倒计时样式</Label>
                          <Select
                            value={cfg.countdownStyle}
                            onValueChange={(value) =>
                              update("countdownStyle", value as AppConfig["countdownStyle"])
                            }
                          >
                            <SelectTrigger
                              id="countdown-style"
                              className="h-9 rounded-md bg-background"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {COUNTDOWN_STYLE_OPTIONS.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="message-size">文字大小</Label>
                          <Select
                            value={cfg.messageSize}
                            onValueChange={(value) =>
                              update("messageSize", value as AppConfig["messageSize"])
                            }
                          >
                            <SelectTrigger
                              id="message-size"
                              className="h-9 rounded-md bg-background"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {APPEARANCE_SIZE_OPTIONS.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="progress-size">进度大小</Label>
                          <Select
                            value={cfg.progressSize}
                            onValueChange={(value) =>
                              update("progressSize", value as AppConfig["progressSize"])
                            }
                          >
                            <SelectTrigger
                              id="progress-size"
                              className="h-9 rounded-md bg-background"
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {APPEARANCE_SIZE_OPTIONS.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    <div className={PANEL_CLASS}>
                      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div>
                          <Label>提醒屏保</Label>
                        </div>
                        <Button variant="outline" onClick={openScreensaverDialog}>
                          管理屏保
                        </Button>
                      </div>
                      <ReminderStagePreview
                        background={cfg.background}
                        config={cfg}
                        imageUri={bgUri}
                        warn={cfg.holdSecs > HOLD_WARN_SECS}
                      />
                    </div>
                  </div>

                  <Dialog open={screensaverOpen} onOpenChange={closeScreensaverDialog}>
                    <DialogContent className="max-h-[94vh] max-w-[760px] overflow-hidden p-0">
                      <div className="relative">
                        <div className="flex max-h-[94vh] flex-col">
                          <DialogHeader className="border-b px-6 py-5 pr-14">
                            <div className="flex items-center justify-between gap-5">
                              <DialogTitle>设置提醒屏保</DialogTitle>
                              <div className="flex items-center gap-3">
                                <label
                                  className="flex items-center gap-2 text-xs text-muted-foreground"
                                  htmlFor="text-color"
                                >
                                  文字颜色
                                  <Input
                                    id="text-color"
                                    type="color"
                                    value={screensaverDraft.textColor}
                                    onChange={(e) =>
                                      setScreensaverDraft((prev) => ({
                                        ...prev,
                                        textColor: e.target.value,
                                      }))
                                    }
                                    className="h-8 w-12 p-1"
                                  />
                                </label>
                              </div>
                            </div>
                          </DialogHeader>

                          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
                            <section className="space-y-3">
                              <h3 className="text-sm font-medium">显示方式</h3>
                              <Select
                                value={screensaverDraft.screensaverImageFit}
                                onValueChange={(value) =>
                                  setScreensaverDraft((prev) => ({
                                    ...prev,
                                    screensaverImageFit: value as ScreensaverImageFit,
                                  }))
                                }
                              >
                                <SelectTrigger className="h-9 rounded-md bg-background">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {SCREEN_IMAGE_FIT_OPTIONS.map((item) => (
                                    <SelectItem
                                      key={item.value}
                                      value={item.value}
                                      className="rounded-md py-1.5"
                                    >
                                      {item.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </section>

                            <section className="space-y-3">
                              <h3 className="text-sm font-medium">自定义</h3>
                              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                <button
                                  className="relative overflow-hidden rounded-md text-left outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                  type="button"
                                  onClick={selectCustomScreensaver}
                                >
                                  {screensaverDraftBgUri ? (
                                    <span className="relative block">
                                      {screensaverDraft.background.kind === "image" && (
                                        <span className="absolute right-3 top-3 z-10 rounded-full bg-primary p-1 text-primary-foreground">
                                          <Check className="h-3.5 w-3.5" />
                                        </span>
                                      )}
                                      <ReminderStagePreview
                                        background={{
                                          kind: "image",
                                          value: screensaverDraft.customImage,
                                        }}
                                        className={cn(
                                          "rounded-md transition-colors hover:border-primary",
                                          screensaverDraft.background.kind === "image" &&
                                            "border-primary",
                                        )}
                                        config={{
                                          ...cfg,
                                          screensaverImageFit: screensaverDraft.screensaverImageFit,
                                          textColor: screensaverDraft.textColor,
                                        }}
                                        imageUri={screensaverDraftBgUri}
                                        textColor={screensaverDraft.textColor}
                                        warn={cfg.holdSecs > HOLD_WARN_SECS}
                                      />
                                    </span>
                                  ) : (
                                    <span className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:bg-accent">
                                      <Plus className="h-5 w-5" />
                                      添加本地图片
                                    </span>
                                  )}
                                </button>
                                {screensaverDraft.customImage && (
                                  <button
                                    className="flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed text-sm font-medium text-muted-foreground transition-colors hover:border-primary hover:bg-accent"
                                    type="button"
                                    onClick={pickScreensaverImage}
                                  >
                                    <Plus className="h-5 w-5" />
                                    更换图片
                                  </button>
                                )}
                              </div>
                            </section>

                            <section className="space-y-3">
                              <h3 className="text-sm font-medium">预设</h3>
                              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="list">
                                {SCREENSAVER_PRESETS.map((item) => {
                                  const selected =
                                    screensaverDraft.background.kind === "preset" &&
                                    screensaverDraft.background.value === item.id;

                                  return (
                                    <button
                                      key={item.id}
                                      className="group relative overflow-hidden rounded-md text-left outline-none ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                                      type="button"
                                      onClick={() => applyScreensaverPreset(item.id)}
                                    >
                                      {selected && (
                                        <span className="absolute right-3 top-3 rounded-full bg-primary p-1 text-primary-foreground">
                                          <Check className="h-3.5 w-3.5" />
                                        </span>
                                      )}
                                      <ReminderStagePreview
                                        background={{ kind: "preset", value: item.id }}
                                        className={cn(
                                          "rounded-md transition-colors group-hover:border-primary",
                                          selected && "border-primary",
                                        )}
                                        config={{ ...cfg, textColor: item.textColor }}
                                        textColor={item.textColor}
                                        warn={cfg.holdSecs > HOLD_WARN_SECS}
                                      />
                                    </button>
                                  );
                                })}
                              </div>
                            </section>
                          </div>

                          <div className="flex justify-end gap-2 border-t bg-background px-6 py-4">
                            <Button variant="outline" onClick={previewScreensaver}>
                              <Eye className="h-4 w-4" />
                              预览
                            </Button>
                            <Button onClick={confirmScreensaverDialog}>修改提醒屏保</Button>
                          </div>
                        </div>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            )}

            {section === "whitelist" && (
              <div className="space-y-6">
                <SectionHeader title="白名单" desc="这些应用运行时，本轮提醒会自动跳过" />
                <div className="space-y-4 px-1">
                  <div className="flex items-center justify-between gap-4 rounded-lg border bg-card/80 p-4">
                    <div>
                      <Label htmlFor="smart-dnd">智能勿扰</Label>
                      <p className="mt-1 text-sm text-muted-foreground">
                        会议、演示或录屏时自动跳过本轮提醒
                      </p>
                    </div>
                    <Switch
                      id="smart-dnd"
                      checked={cfg.smartDndEnabled}
                      onCheckedChange={(v) => update("smartDndEnabled", v)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="skip">白名单应用（每行一个）</Label>
                    <Textarea
                      id="skip"
                      value={skipText}
                      onChange={(e) => setSkipText(e.target.value)}
                      placeholder={"cs2.exe\nleagueclient.exe\nsteam"}
                      className="min-h-[160px] font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={scan} disabled={scanning}>
                      <Search className="h-4 w-4" />
                      {scanning ? "扫描中…" : "从当前运行应用中选择"}
                    </Button>
                    {scanOpen && (
                      <Button variant="ghost" onClick={() => setScanOpen(false)}>
                        收起
                      </Button>
                    )}
                  </div>
                  {scanOpen && (
                    <div className="rounded-lg border bg-card/80">
                      <div className="border-b p-3">
                        <Input
                          placeholder="搜索应用名称…"
                          value={procFilter}
                          onChange={(e) => setProcFilter(e.target.value)}
                        />
                      </div>
                      <div className="max-h-56 overflow-y-auto p-2">
                        {filteredProcs.length === 0 ? (
                          <p className="p-3 text-sm text-muted-foreground">无匹配应用</p>
                        ) : (
                          filteredProcs.map((app) => {
                            const added = currentSkips.has(app.processName);
                            const hasProcessDetail = app.name.toLowerCase() !== app.processName;
                            return (
                              <button
                                key={app.processName}
                                onClick={() => addProc(app)}
                                disabled={added}
                                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate">{app.name}</span>
                                  {hasProcessDetail && (
                                    <span className="block truncate font-mono text-xs text-muted-foreground">
                                      {app.processName}
                                    </span>
                                  )}
                                </span>
                                {added ? (
                                  <span className="text-xs text-muted-foreground">已添加</span>
                                ) : (
                                  <Plus className="h-4 w-4" />
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {section === "stats" && (
              <div className="space-y-6">
                <SectionHeader title="统计" desc="查看提醒完成情况，了解自己的活动节奏" />

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ["今日完成", todayCompleted, "今日自然结束的提醒"],
                    ["本周完成", weekCompleted, "本周一以来"],
                    ["近 30 天", monthCompleted, "最近 30 个自然日"],
                    ["累计完成", stats.totalCompleted, "全部历史记录"],
                  ].map(([label, value, hint], index) => (
                    <div key={label} className={PANEL_CLASS}>
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm text-muted-foreground">{label}</div>
                          <div className="mt-3 text-4xl font-semibold tracking-tight">{value}</div>
                          <div className="mt-2 text-xs text-muted-foreground">{hint}</div>
                        </div>
                        {index === 0 && (
                          <span
                            className={cn(
                              "inline-flex h-8 w-8 items-center justify-center rounded-full border",
                              todayCompleted > 0
                                ? "border-primary/25 bg-primary/15 text-primary"
                                : "bg-muted/30 text-muted-foreground",
                            )}
                          >
                            <Check className="h-4 w-4" />
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
                  <div className={PANEL_CLASS}>
                    <div className="mb-5">
                      <div className="text-sm font-medium">最近 14 天趋势</div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        今天高亮显示，空白代表当天没有完成记录
                      </p>
                    </div>
                    <div className="grid h-64 grid-cols-7 items-end gap-2 lg:grid-cols-[repeat(14,minmax(0,1fr))]">
                      {lastFourteenDays.map((item) => (
                        <div key={item.key} className="flex h-full flex-col justify-end gap-2">
                          <div
                            className={cn(
                              "flex flex-1 items-end justify-center rounded-lg px-1.5 py-2",
                              item.isToday ? "bg-primary/10" : "bg-muted/25",
                            )}
                          >
                            <div
                              className={cn(
                                "w-full rounded-lg transition-all",
                                item.isToday ? "bg-primary" : "bg-primary/70",
                              )}
                              style={{
                                height:
                                  item.completed === 0
                                    ? 0
                                    : `${Math.max(8, (item.completed / maxTrendCompleted) * 100)}%`,
                              }}
                            />
                          </div>
                          <div className="text-center text-[11px] text-muted-foreground">
                            <div className="font-medium text-foreground">{item.completed}</div>
                            <div>{item.label}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={cn(PANEL_CLASS, "space-y-4")}>
                    <div>
                      <div className="text-sm font-medium">节奏摘要</div>
                      <p className="mt-1 text-xs text-muted-foreground">最近表现和历史峰值</p>
                    </div>
                    <div className="grid gap-3 text-sm">
                      {[
                        ["近 7 天日均", `${averageSevenDays.toFixed(1)} 次`],
                        ["活跃天数", `${activeDaysInMonth} / 30`],
                        [
                          "最高频日期",
                          bestDay ? `${bestDay.date} · ${bestDay.completed} 次` : "暂无记录",
                        ],
                        ["最近完成", lastCompletedText],
                        ["连续天数", `${stats.currentStreakDays} 天`],
                      ].map(([label, value]) => (
                        <div
                          key={label}
                          className="flex items-center justify-between gap-4 rounded-lg border bg-muted/20 px-3 py-2"
                        >
                          <span className="text-muted-foreground">{label}</span>
                          <span className="text-right font-medium">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className={PANEL_CLASS}>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-medium">记录管理</div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        清空后会移除本机所有完成统计，提醒配置不会受影响
                      </p>
                    </div>
                    <Button variant="outline" onClick={clearStats}>
                      <RotateCcw className="h-4 w-4" />
                      清空统计
                    </Button>
                  </div>
                </div>
              </div>
            )}
            {section === "about" && (
              <div className="space-y-6">
                <SectionHeader title="关于" desc="版本更新与官方支持" />

                <div className={cn(PANEL_CLASS, "space-y-6")}>
                  <div className="flex items-start gap-5">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border bg-background text-primary">
                      <AppLogoMark className="h-11 w-11" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-3xl font-semibold tracking-tight">
                          {appInfo?.name || "肛了么"}
                        </h3>
                        <span className="rounded-full border bg-muted/30 px-3 py-1 text-xs font-medium text-muted-foreground">
                          v{appInfo?.version || "—"}
                        </span>
                      </div>
                      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
                        专为长期电脑工作者设计的强提醒工具。它会按你设定的节奏全屏提醒，
                        帮你从久坐、专注过载和长时间盯屏里短暂抽离
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border bg-muted/15">
                    <div className="flex items-start justify-between gap-4 px-4 py-3">
                      <div className="min-w-0">
                        <Label htmlFor="about-auto-update">版本更新</Label>
                        <p className="mt-1 text-sm text-muted-foreground">
                          应用启动后自动检查新版本
                        </p>
                      </div>
                      <Switch
                        id="about-auto-update"
                        checked={cfg.autoUpdateEnabled}
                        onCheckedChange={(v) => void changeAutoUpdate(v)}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 pl-4">
                    <div className="min-h-5 text-sm text-muted-foreground">
                      {updateMessage && (
                        <span className="inline-flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                          {updateMessage}
                        </span>
                      )}
                    </div>
                    <Button
                      type="button"
                      disabled={checkingUpdate}
                      onClick={() => void checkUpdate(true)}
                    >
                      <Download className="h-4 w-4" />
                      {checkingUpdate ? "检查中" : "检查更新"}
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      label: "官方网站",
                      desc: "获取最新版应用与产品信息",
                      url: OFFICIAL_SITE_URL,
                      icon: Globe2,
                    },
                    {
                      label: "QQ 频道",
                      desc: "获取支持、反馈问题和交流讨论",
                      url: QQ_CHANNEL_URL,
                      icon: MessageCircle,
                    },
                    {
                      label: "作者主页",
                      desc: "了解开发者与更多作品",
                      url: GITHUB_HOME_URL,
                      icon: Github,
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => void openExternalUrl(item.url)}
                        className="group flex min-h-24 w-full items-center gap-3 rounded-lg border bg-background px-4 py-3 text-left transition-colors hover:bg-accent"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/20 text-muted-foreground group-hover:text-foreground">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{item.label}</span>
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {item.desc}
                          </span>
                        </span>
                        <ExternalLink className="h-4 w-4 text-muted-foreground" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {section === "license" && (
              <div className="space-y-6">
                <SectionHeader title="授权" desc="查看授权状态，激活或移除授权" />

                <div className="overflow-hidden rounded-xl border bg-card/80">
                  <div className="relative p-6">
                    <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                      <div className="space-y-3">
                        <span
                          className={cn(
                            "inline-flex rounded-full border px-3 py-1 text-xs font-medium",
                            licenseStatusClass,
                          )}
                        >
                          {licenseStateText}
                        </span>
                        <div>
                          <h3 className="text-4xl font-semibold tracking-tight">
                            {entitlementText}
                          </h3>
                          <p className="mt-2 text-sm text-muted-foreground">{licenseStateDesc}</p>
                        </div>
                      </div>

                      <div className="grid min-w-[260px] grid-cols-2 gap-3">
                        <div className={SUB_PANEL_CLASS}>
                          <div className="text-xs text-muted-foreground">授权状态</div>
                          <div className="mt-1 flex items-center gap-2 text-sm font-medium">
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full",
                                license?.state === "licensed" ? "bg-emerald-500" : "bg-destructive",
                              )}
                            />
                            <span>{license?.state === "licensed" ? "已激活" : "未激活"}</span>
                          </div>
                        </div>
                        <div className={SUB_PANEL_CLASS}>
                          <div className="text-xs text-muted-foreground">
                            {license?.state === "licensed" ? "授权期限" : "试用时间"}
                          </div>
                          <div className="mt-1 text-sm font-medium">
                            {license?.state === "licensed"
                              ? license.license?.expiresAt
                                ? formatDate(license.license.expiresAt)
                                : "永久"
                              : license?.state === "clockTampered"
                                ? "时间异常"
                                : license
                                  ? formatTrialRemaining(license.trialRemainingSecs)
                                  : "—"}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className={cn(
                    "grid gap-6",
                    !hasLifetimeLicense && "xl:grid-cols-[minmax(0,1.04fr)_minmax(320px,0.96fr)]",
                  )}
                >
                  <div className={PANEL_CLASS}>
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">授权详情</div>
                        <p className="mt-1 text-xs text-muted-foreground">当前设备的授权信息</p>
                      </div>
                      <KeyRound className="h-5 w-5 text-muted-foreground" />
                    </div>

                    <div className={cn(SUB_PANEL_CLASS, "mb-4")}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="text-xs text-muted-foreground">当前机器码</div>
                        <Button
                          variant="outline"
                          onClick={copyMachineCode}
                          disabled={!license?.machineCode}
                          className="h-8 px-2 text-xs"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {machineCopied ? "已复制" : "复制"}
                        </Button>
                      </div>
                      <div className="mt-2 break-all font-mono text-sm font-semibold tracking-wide">
                        {license?.machineCode || "—"}
                      </div>
                    </div>

                    <div className="grid gap-3 text-sm sm:grid-cols-2">
                      <div className={SUB_PANEL_CLASS}>
                        <div className="text-xs text-muted-foreground">邮箱</div>
                        <div className="mt-1 break-all">{license?.license?.email || "未激活"}</div>
                      </div>
                      <div className={SUB_PANEL_CLASS}>
                        <div className="text-xs text-muted-foreground">授权时间</div>
                        <div className="mt-1">
                          {license?.license ? formatDate(license.license.issuedAt) : "未激活"}
                        </div>
                      </div>
                      <div className={SUB_PANEL_CLASS}>
                        <div className="text-xs text-muted-foreground">到期时间</div>
                        <div className="mt-1">
                          {license?.license
                            ? license.license.expiresAt
                              ? formatDate(license.license.expiresAt)
                              : "永久"
                            : "未激活"}
                        </div>
                      </div>
                      <div className={SUB_PANEL_CLASS}>
                        <div className="text-xs text-muted-foreground">授权编号</div>
                        <div className="mt-1 break-all font-mono">
                          {license?.license?.licenseId || "未激活"}
                        </div>
                      </div>
                      {license?.license && (
                        <div className="flex justify-end sm:col-span-2">
                          <Button
                            variant="outline"
                            onClick={removeLicense}
                            className="border-destructive/35 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                          >
                            移除授权
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {!hasLifetimeLicense && (
                    <div className={PANEL_CLASS}>
                      <div className="mb-4">
                        <Label htmlFor="license-key">授权码</Label>
                        <p className="mt-1 text-sm text-muted-foreground">
                          输入授权码完成激活，激活后提醒功能立即恢复
                        </p>
                      </div>
                      <Textarea
                        id="license-key"
                        value={licenseKey}
                        onChange={(e) => {
                          setLicenseKey(e.target.value);
                          setLicenseError("");
                        }}
                        placeholder="KR1..."
                        className="min-h-[128px] font-mono"
                      />
                      {licenseError && (
                        <p className="mt-3 text-sm text-destructive">{licenseError}</p>
                      )}
                      <div className="mt-4 flex justify-end">
                        <Button onClick={submitLicense} disabled={activating}>
                          激活授权
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        {showSaveFooter && (
          <footer className="border-t bg-background">
            <div className="flex items-center justify-end gap-2 px-8 py-3">
              <Button onClick={save} disabled={saving || hasError}>
                保存
              </Button>
            </div>
          </footer>
        )}
      </main>
      <Dialog
        open={updateDialogOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && updateBusy) return;
          setUpdateDialogOpen(nextOpen);
        }}
      >
        <DialogContent
          onInteractOutside={(event) => {
            if (updateBusy) event.preventDefault();
          }}
          onEscapeKeyDown={(event) => {
            if (updateBusy) event.preventDefault();
          }}
        >
          <DialogHeader>
            <DialogTitle>{updateReady ? "更新已安装" : "发现新版本"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-lg border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="text-muted-foreground">当前版本</span>
                <span className="font-medium">{updateInfo?.currentVersion || "—"}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-4 text-sm">
                <span className="text-muted-foreground">最新版本</span>
                <span className="font-medium text-primary">{updateInfo?.version || "—"}</span>
              </div>
            </div>
            {updateInfo?.notes && (
              <div className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg border p-3 text-sm text-muted-foreground">
                {updateInfo.notes}
              </div>
            )}
            {updateProgressText && (
              <div className="space-y-2">
                <p
                  className={cn(
                    "text-sm text-muted-foreground",
                    updateProgress.phase === "error" && "text-destructive",
                  )}
                >
                  {updateProgressText}
                </p>
                {downloadPercent != null && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>下载进度</span>
                      <span className="font-medium text-foreground">
                        {formatPercent(downloadPercent)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-[width] duration-200"
                        style={{ width: formatPercent(downloadPercent) }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={updateBusy}
                onClick={() => setUpdateDialogOpen(false)}
              >
                {updateReady ? "稍后重启" : "稍后更新"}
              </Button>
              {updateReady ? (
                <Button type="button" onClick={() => void restartForUpdate()}>
                  <RotateCcw className="h-4 w-4" />
                  立即重启
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled={!updateInfo || updateBusy}
                  onClick={() => void installUpdate()}
                >
                  <Download className="h-4 w-4" />
                  {updateBusy ? "更新中" : "下载并安装"}
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
