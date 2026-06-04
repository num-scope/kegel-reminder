import { useCallback, useEffect, useMemo, useState, type FocusEvent } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  getConfig,
  setConfig as apiSetConfig,
  setAutostart,
  setPaused,
  triggerNow,
  getNextFireSecs,
  getLicenseStatus,
  activateLicense,
  deactivateLicense,
  onConfigChanged,
  onLicenseChanged,
  listProcesses,
  loadImageDataUri,
} from "@/lib/api";
import {
  DEFAULT_CONFIG,
  INTERVAL_MIN_MIN,
  INTERVAL_MAX_MIN,
  HOLD_MIN_SECS,
  HOLD_MAX_SECS,
  HOLD_WARN_SECS,
  type AppConfig,
  type LicenseStatus,
  type ThemeMode,
} from "@/lib/types";
import { applyTheme } from "@/lib/theme";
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
import { cn, formatDuration } from "@/lib/utils";
import {
  Bell,
  Palette,
  Gamepad2,
  Cog,
  FolderOpen,
  Plus,
  Search,
  KeyRound,
  Copy,
} from "lucide-react";

type Section = "reminder" | "appearance" | "whitelist" | "general" | "license";

const NAV: { id: Section; label: string; icon: typeof Bell }[] = [
  { id: "general", label: "通用", icon: Cog },
  { id: "reminder", label: "提醒", icon: Bell },
  { id: "appearance", label: "外观", icon: Palette },
  { id: "whitelist", label: "白名单", icon: Gamepad2 },
  { id: "license", label: "授权", icon: KeyRound },
];

const WORK_DAY_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const TIME_HOURS = Array.from({ length: 24 }, (_, i) => i);
const TIME_MINUTES = Array.from({ length: 60 }, (_, i) => i);

/** 过滤掉工作时段等待带来的超长倒计时，只展示真实提醒间隔范围内的时间 */
function normalizeNextFire(seconds: number): number | null {
  const maxVisibleSecs = INTERVAL_MAX_MIN * 60;
  return seconds > maxVisibleSecs ? null : Math.max(0, seconds);
}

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

/** 设置页分区标题，统一标题和描述的视觉间距 */
function SectionHeader({ title, desc }: { title: string; desc?: string }) {
  return (
    <div className="space-y-1 border-b pb-4">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
    </div>
  );
}

/** 可清空的数字输入框，失焦时再回填合法范围 */
function NumberField(props: {
  id: string;
  value: number;
  min?: number;
  max?: number;
  invalid?: boolean;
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
  const [license, setLicense] = useState<LicenseStatus | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activating, setActivating] = useState(false);
  const [nextFire, setNextFire] = useState<number | null>(null);
  const [skipText, setSkipText] = useState("");
  const [licenseKey, setLicenseKey] = useState("");
  const [licenseError, setLicenseError] = useState("");
  const [machineCopied, setMachineCopied] = useState(false);
  const [section, setSection] = useState<Section>("general");

  const [bgUri, setBgUri] = useState("");
  const [procList, setProcList] = useState<string[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [procFilter, setProcFilter] = useState("");

  useEffect(() => {
    let unlistenConfig: (() => void) | undefined;
    let unlistenLicense: (() => void) | undefined;
    (async () => {
      const [c, l] = await Promise.all([getConfig(), getLicenseStatus()]);
      setCfg(c);
      setLicense(l);
      setSkipText(c.skipProcesses.join("\n"));
      setLoaded(true);
      unlistenConfig = await onConfigChanged((n) => {
        setCfg(n);
        setSkipText(n.skipProcesses.join("\n"));
      });
      unlistenLicense = await onLicenseChanged(setLicense);
    })();
    return () => {
      unlistenConfig?.();
      unlistenLicense?.();
    };
  }, []);

  useEffect(() => {
    let t: number | undefined;
    const tick = async () => {
      try {
        setNextFire(normalizeNextFire(await getNextFireSecs()));
      } catch {
        /* noop */
      }
      t = window.setTimeout(tick, 1000);
    };
    tick();
    return () => {
      if (t) window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    applyTheme(cfg.theme);
  }, [cfg.theme]);

  useEffect(() => {
    if (cfg.background.kind === "image" && cfg.background.value) {
      loadImageDataUri(cfg.background.value)
        .then(setBgUri)
        .catch(() => setBgUri(""));
    } else {
      setBgUri("");
    }
  }, [cfg.background]);

  const update = useCallback(<K extends keyof AppConfig>(k: K, v: AppConfig[K]) => {
    setCfg((p) => ({ ...p, [k]: v }));
  }, []);

  const intervalMin = Math.round(cfg.intervalSecs / 60);
  const intervalErr = intervalMin < INTERVAL_MIN_MIN || intervalMin > INTERVAL_MAX_MIN;
  const holdErr = cfg.holdSecs < HOLD_MIN_SECS || cfg.holdSecs > HOLD_MAX_SECS;
  const workDays = cfg.workDays.length === 7 ? cfg.workDays : DEFAULT_CONFIG.workDays;
  const workingHoursTimeErr = cfg.workingHoursEnabled && cfg.workStartMinute >= cfg.workEndMinute;
  const workingHoursDaysErr = cfg.workingHoursEnabled && !workDays.some(Boolean);
  const inWorkingReminderWindow = isInWorkingReminderWindow(cfg, workDays);
  const hasError = intervalErr || holdErr || workingHoursTimeErr || workingHoursDaysErr;
  const isEntitled = license?.state === "trial" || license?.state === "licensed";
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
      setSkipText(fresh.skipProcesses.join("\n"));
      setNextFire(normalizeNextFire(await getNextFireSecs()));
    } finally {
      setSaving(false);
    }
  };

  const togglePause = async () => {
    const np = !cfg.paused;
    await setPaused(np);
    update("paused", np);
  };

  const trigger = async () => {
    if (!isEntitled) {
      setSection("license");
      setLicenseError("试用已结束，购买授权后可继续使用");
      return;
    }
    await triggerNow();
  };

  const submitLicense = async () => {
    const key = licenseKey.trim();
    if (!key) {
      setLicenseError("请输入 License Key");
      return;
    }
    setActivating(true);
    setLicenseError("");
    try {
      const next = await activateLicense(key);
      setLicense(next);
      setLicenseKey("");
      setNextFire(normalizeNextFire(await getNextFireSecs()));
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
    const confirmed = window.confirm(
      "移除后此设备需要重新输入 License Key 才能恢复授权，确定继续吗",
    );
    if (!confirmed) return;
    const next = await deactivateLicense();
    setLicense(next);
    setNextFire(normalizeNextFire(await getNextFireSecs()));
  };

  const pickImage = async () => {
    const selected = await open({
      multiple: false,
      directory: false,
      filters: [{ name: "图片", extensions: ["png", "jpg", "jpeg", "gif", "webp", "bmp"] }],
    });
    if (typeof selected === "string") {
      update("background", { kind: "image", value: selected });
    }
  };

  const scan = async () => {
    setScanning(true);
    try {
      setProcList(await listProcesses());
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

  const addProc = (name: string) => {
    if (currentSkips.has(name)) return;
    setSkipText([...currentSkips, name].join("\n"));
  };

  const toggleWorkDay = (index: number, checked: boolean) => {
    const next = [...workDays];
    next[index] = checked;
    update("workDays", next);
  };

  const filteredProcs = useMemo(
    () => procList.filter((p) => p.includes(procFilter.trim().toLowerCase())),
    [procList, procFilter],
  );

  const bgPreview =
    cfg.background.kind === "color"
      ? cfg.background.value
      : bgUri
        ? `url(${bgUri}) center/cover no-repeat`
        : "#000";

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
          <div className="text-3xl font-bold tabular-nums">
            {!isEntitled
              ? "未授权"
              : cfg.paused
                ? "已暂停"
                : cfg.workingHoursEnabled && !inWorkingReminderWindow
                  ? "非提醒时段"
                  : nextFire == null
                    ? "—"
                    : formatDuration(nextFire)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {!isEntitled
              ? licenseStateText
              : cfg.paused
                ? "提醒已暂停"
                : cfg.workingHoursEnabled && !inWorkingReminderWindow
                  ? "等待工作时段"
                  : "距下次提醒"}
          </div>
        </div>
        <nav className="mt-2 space-y-1">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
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
                <SectionHeader title="通用" desc="启动与配色" />
                <div className="space-y-6">
                  <div className="space-y-2">
                    <Label htmlFor="theme">主题配色</Label>
                    <Select
                      value={cfg.theme}
                      onValueChange={(value) => update("theme", value as ThemeMode)}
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
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="autostart">开机自动启动</Label>
                      <p className="mt-1 text-sm text-muted-foreground">
                        登录系统后静默启动并缩到托盘后台运行
                      </p>
                    </div>
                    <Switch
                      id="autostart"
                      checked={cfg.autostart}
                      onCheckedChange={(v) => update("autostart", v)}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="hide-dock-icon">关闭窗口后隐藏 Dock 图标</Label>
                      <p className="mt-1 text-sm text-muted-foreground">
                        macOS 专用；主窗口隐藏到托盘后，Dock 栏不再显示应用图标
                      </p>
                    </div>
                    <Switch
                      id="hide-dock-icon"
                      checked={cfg.hideDockIconOnClose}
                      onCheckedChange={(v) => update("hideDockIconOnClose", v)}
                    />
                  </div>
                </div>
              </div>
            )}

            {section === "reminder" && (
              <div className="space-y-6">
                <SectionHeader title="提醒" desc="设置间隔与每次提肛时长" />
                <div className="space-y-5">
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
                  <div className="rounded-2xl border bg-card p-5 shadow-sm">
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

                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
                              "flex items-center justify-between rounded-xl border bg-background/70 px-3 py-2 text-sm",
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
                      <p className="text-sm text-muted-foreground">
                        立即触发不受工作时段限制，方便你随时测试提醒效果
                      </p>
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
                    <div className="space-y-2">
                      <Label htmlFor="msg">提示文字</Label>
                      <Input
                        id="msg"
                        value={cfg.message}
                        maxLength={64}
                        onChange={(e) => update("message", e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="text-color">文字颜色</Label>
                        <Input
                          id="text-color"
                          type="color"
                          value={cfg.textColor}
                          onChange={(e) => update("textColor", e.target.value)}
                          className="h-9 w-full p-1"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="bg-kind">背景类型</Label>
                        <Select
                          value={cfg.background.kind}
                          onValueChange={(value) =>
                            update("background", {
                              kind: value as "color" | "image",
                              value: value === "color" ? "rgba(0,0,0,0.85)" : "",
                            })
                          }
                        >
                          <SelectTrigger id="bg-kind" className="h-9 rounded-md bg-background">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="color">纯色</SelectItem>
                            <SelectItem value="image">本地图片</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    {cfg.background.kind === "color" ? (
                      <div className="space-y-2">
                        <Label htmlFor="bg-value">颜色值（CSS）</Label>
                        <Input
                          id="bg-value"
                          value={cfg.background.value}
                          onChange={(e) =>
                            update("background", {
                              ...cfg.background,
                              value: e.target.value,
                            })
                          }
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Label>图片文件</Label>
                        <div className="flex items-center gap-2">
                          <Button variant="outline" onClick={pickImage}>
                            <FolderOpen className="h-4 w-4" />
                            选择图片
                          </Button>
                          <span className="truncate text-sm text-muted-foreground">
                            {cfg.background.value || "未选择"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div
                    className="grid aspect-video w-full grid-rows-[1fr_auto_1fr] rounded-lg border px-6 py-6"
                    style={{ background: bgPreview, color: cfg.textColor }}
                  >
                    <span className="row-start-2 text-center text-4xl font-semibold leading-none drop-shadow">
                      {cfg.message || "提肛时间到"}
                    </span>
                    <div className="row-start-3 flex items-center justify-center">
                      <span className="font-mono text-xl font-bold tabular-nums drop-shadow">
                        {formatDuration(cfg.holdSecs)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {section === "whitelist" && (
              <div className="space-y-6">
                <SectionHeader
                  title="白名单"
                  desc="前台进程命中任一名称（不区分大小写）时跳过本轮提醒每行一个"
                />
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={scan} disabled={scanning}>
                      <Search className="h-4 w-4" />
                      {scanning ? "扫描中…" : "扫描运行进程"}
                    </Button>
                    {scanOpen && (
                      <Button variant="ghost" onClick={() => setScanOpen(false)}>
                        收起
                      </Button>
                    )}
                  </div>
                  {scanOpen && (
                    <div className="rounded-md border">
                      <div className="border-b p-2">
                        <Input
                          placeholder="过滤进程名…"
                          value={procFilter}
                          onChange={(e) => setProcFilter(e.target.value)}
                        />
                      </div>
                      <div className="max-h-56 overflow-y-auto p-1">
                        {filteredProcs.length === 0 ? (
                          <p className="p-3 text-sm text-muted-foreground">无匹配进程</p>
                        ) : (
                          filteredProcs.map((p) => {
                            const added = currentSkips.has(p);
                            return (
                              <button
                                key={p}
                                onClick={() => addProc(p)}
                                disabled={added}
                                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent disabled:opacity-50"
                              >
                                <span className="truncate font-mono">{p}</span>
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
                  <div className="space-y-2">
                    <Label htmlFor="skip">白名单（每行一个）</Label>
                    <Textarea
                      id="skip"
                      value={skipText}
                      onChange={(e) => setSkipText(e.target.value)}
                      placeholder={"cs2.exe\nleagueclient.exe\nsteam"}
                      className="min-h-[160px] font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {section === "license" && (
              <div className="space-y-6">
                <SectionHeader title="授权" desc="管理试用、机器码和 License Key" />

                <div className="overflow-hidden rounded-2xl border bg-card shadow-sm">
                  <div className="relative p-6">
                    <div className="pointer-events-none absolute right-0 top-0 h-32 w-32 rounded-full bg-primary/15 blur-3xl" />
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
                        <div className="rounded-xl border bg-background/70 p-3">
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
                        <div className="rounded-xl border bg-background/70 p-3">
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

                <div className="grid gap-6 xl:grid-cols-[minmax(0,1.04fr)_minmax(320px,0.96fr)]">
                  <div className="rounded-2xl border bg-card p-5 shadow-sm">
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">授权详情</div>
                        <p className="mt-1 text-xs text-muted-foreground">查看当前设备的授权信息</p>
                      </div>
                      <KeyRound className="h-5 w-5 text-muted-foreground" />
                    </div>

                    <div className="mb-4 rounded-xl border bg-muted/40 p-3">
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

                    <div className="space-y-4 text-sm">
                      <div className="rounded-xl border bg-background/70 p-3">
                        <div className="text-xs text-muted-foreground">邮箱</div>
                        <div className="mt-1 break-all">{license?.license?.email || "未激活"}</div>
                      </div>
                      <div className="rounded-xl border bg-background/70 p-3">
                        <div className="text-xs text-muted-foreground">授权时间</div>
                        <div className="mt-1">
                          {license?.license ? formatDate(license.license.issuedAt) : "未激活"}
                        </div>
                      </div>
                      <div className="rounded-xl border bg-background/70 p-3">
                        <div className="text-xs text-muted-foreground">到期时间</div>
                        <div className="mt-1">
                          {license?.license
                            ? license.license.expiresAt
                              ? formatDate(license.license.expiresAt)
                              : "永久"
                            : "未激活"}
                        </div>
                      </div>
                      <div className="rounded-xl border bg-background/70 p-3">
                        <div className="text-xs text-muted-foreground">授权编号</div>
                        <div className="mt-1 break-all font-mono">
                          {license?.license?.licenseId || "未生成"}
                        </div>
                      </div>
                      {license?.license && (
                        <div className="flex justify-end">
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

                  <div className="rounded-2xl border bg-card p-5 shadow-sm">
                    <div className="mb-4">
                      <Label htmlFor="license-key">License Key</Label>
                      <p className="mt-1 text-sm text-muted-foreground">
                        粘贴授权码并激活，授权成功后会立即恢复提醒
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
                </div>
              </div>
            )}
          </div>
        </div>
        <footer className="border-t bg-background">
          <div className="flex items-center justify-end gap-2 px-8 py-3">
            <Button onClick={save} disabled={saving || hasError}>
              保存
            </Button>
          </div>
        </footer>
      </main>
    </div>
  );
}
