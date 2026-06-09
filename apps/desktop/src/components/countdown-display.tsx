import { useEffect, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { AppearanceSize, CountdownStyle } from "@/lib/types";

export type CountdownDisplaySize = "overlay" | "preview" | "card";

export const COUNTDOWN_STYLE_OPTIONS = [
  { value: "classic", label: "经典数字" },
  { value: "flip", label: "翻页时钟" },
  { value: "windows", label: "Windows 加载" },
  { value: "macos", label: "macOS 进度" },
  { value: "ring", label: "环形进度" },
] as const satisfies Array<{ value: CountdownStyle; label: string }>;

const textSizeClass: Record<CountdownDisplaySize, Record<AppearanceSize, string>> = {
  overlay: {
    small: "text-[clamp(1rem,1.6cqw,1.6rem)]",
    normal: "text-[clamp(1.35rem,2.2cqw,2.2rem)]",
    large: "text-[clamp(2.2rem,4cqw,4rem)]",
  },
  preview: {
    small: "text-[clamp(0.5rem,1.6cqw,1.2rem)]",
    normal: "text-[clamp(0.6rem,2.2cqw,1.4rem)]",
    large: "text-[clamp(0.75rem,4cqw,4rem)]",
  },
  card: {
    small: "text-[clamp(0.45rem,1.6cqw,0.9rem)]",
    normal: "text-[clamp(0.5rem,2.2cqw,1rem)]",
    large: "text-[clamp(0.6rem,4cqw,1.5rem)]",
  },
};

const flipDigitClass: Record<CountdownDisplaySize, Record<AppearanceSize, string>> = {
  overlay: {
    small: "h-8 min-w-8 px-1.5 text-[clamp(1rem,1.8cqw,1.8rem)]",
    normal: "h-10 min-w-10 px-2 text-[clamp(1.25rem,2.2cqw,2.2rem)]",
    large: "h-16 min-w-16 px-3 text-[clamp(2.4rem,4cqw,4rem)]",
  },
  preview: {
    small: "h-[4cqw] min-w-[4cqw] px-[0.75cqw] text-[clamp(0.5rem,1.8cqw,1.2rem)]",
    normal: "h-[5cqw] min-w-[5cqw] px-[1cqw] text-[clamp(0.6rem,2.2cqw,1.4rem)]",
    large: "h-[8cqw] min-w-[8cqw] px-[1.5cqw] text-[clamp(0.9rem,4cqw,4rem)]",
  },
  card: {
    small: "h-[4cqw] min-w-[4cqw] px-[0.75cqw] text-[clamp(0.45rem,1.8cqw,0.9rem)]",
    normal: "h-[5cqw] min-w-[5cqw] px-[1cqw] text-[clamp(0.5rem,2.2cqw,1rem)]",
    large: "h-[8cqw] min-w-[8cqw] px-[1.5cqw] text-[clamp(0.6rem,4cqw,1.5rem)]",
  },
};

const spinnerSizeClass: Record<CountdownDisplaySize, Record<AppearanceSize, string>> = {
  overlay: {
    small: "h-8 w-8",
    normal: "h-10 w-10",
    large: "h-20 w-20",
  },
  preview: {
    small: "h-[1.8cqw] w-[1.8cqw]",
    normal: "h-[2.2cqw] w-[2.2cqw]",
    large: "h-[4.5cqw] w-[4.5cqw]",
  },
  card: {
    small: "h-[1.8cqw] w-[1.8cqw]",
    normal: "h-[2.2cqw] w-[2.2cqw]",
    large: "h-[4.5cqw] w-[4.5cqw]",
  },
};

const spinnerDotSizeClass: Record<CountdownDisplaySize, Record<AppearanceSize, string>> = {
  overlay: {
    small: "h-1 w-1",
    normal: "h-1.5 w-1.5",
    large: "h-2.5 w-2.5",
  },
  preview: {
    small: "h-[0.22cqw] w-[0.22cqw]",
    normal: "h-[0.32cqw] w-[0.32cqw]",
    large: "h-[0.55cqw] w-[0.55cqw]",
  },
  card: {
    small: "h-[0.22cqw] w-[0.22cqw]",
    normal: "h-[0.32cqw] w-[0.32cqw]",
    large: "h-[0.55cqw] w-[0.55cqw]",
  },
};

const ringSizeClass: Record<
  CountdownDisplaySize,
  Record<AppearanceSize, { box: string; svg: number; stroke: number }>
> = {
  overlay: {
    small: { box: "h-8 w-8", svg: 32, stroke: 3 },
    normal: { box: "h-10 w-10", svg: 40, stroke: 4 },
    large: { box: "h-20 w-20", svg: 80, stroke: 6 },
  },
  preview: {
    small: { box: "h-[1.8cqw] w-[1.8cqw]", svg: 32, stroke: 3 },
    normal: { box: "h-[2.2cqw] w-[2.2cqw]", svg: 40, stroke: 4 },
    large: { box: "h-[4.3cqw] w-[4.3cqw]", svg: 80, stroke: 6 },
  },
  card: {
    small: { box: "h-[1.8cqw] w-[1.8cqw]", svg: 32, stroke: 3 },
    normal: { box: "h-[2.2cqw] w-[2.2cqw]", svg: 40, stroke: 4 },
    large: { box: "h-[4.3cqw] w-[4.3cqw]", svg: 80, stroke: 6 },
  },
};

const macosProgressClass: Record<CountdownDisplaySize, Record<AppearanceSize, string>> = {
  overlay: {
    small: "h-1 w-[min(10rem,14cqw)]",
    normal: "h-1.5 w-[min(13rem,18cqw)]",
    large: "h-2 w-[min(22rem,28cqw)]",
  },
  preview: {
    small: "h-[0.2cqw] w-[14cqw]",
    normal: "h-[0.3cqw] w-[18cqw]",
    large: "h-[0.42cqw] w-[28cqw]",
  },
  card: {
    small: "h-[0.2cqw] w-[14cqw]",
    normal: "h-[0.3cqw] w-[18cqw]",
    large: "h-[0.42cqw] w-[28cqw]",
  },
};

const WINDOWS_DOTS = [
  { id: "a", angle: -90, opacity: 1 },
  { id: "b", angle: -45, opacity: 0.88 },
  { id: "c", angle: 0, opacity: 0.76 },
  { id: "d", angle: 45, opacity: 0.64 },
  { id: "e", angle: 90, opacity: 0.52 },
  { id: "f", angle: 135, opacity: 0.4 },
  { id: "g", angle: 180, opacity: 0.3 },
  { id: "h", angle: 225, opacity: 0.22 },
];

function isDurationText(value: string) {
  return /^\d+(?::\d{2}){1,2}$/.test(value);
}

function normalizeProgress(progress?: number, totalSecs?: number, remainSecs?: number) {
  if (typeof progress === "number") {
    return Math.min(1, Math.max(0, progress));
  }
  if (totalSecs && totalSecs > 0 && typeof remainSecs === "number") {
    return Math.min(1, Math.max(0, (totalSecs - remainSecs) / totalSecs));
  }
  return 0.42;
}

function splitDurationDigits(value: string) {
  const parts = value.split(":");
  const mm = parts.length === 3 ? parts[1] : parts[0] || "0";
  const ss = parts.length === 3 ? parts[2] : parts[1] || "00";
  return {
    minutes: mm.padStart(2, "0"),
    seconds: ss.padStart(2, "0"),
  };
}

interface CountdownDisplayProps {
  value: string;
  style: CountdownStyle;
  size?: CountdownDisplaySize;
  warn?: boolean;
  color?: string;
  totalSecs?: number;
  remainSecs?: number;
  progress?: number;
  visualSize?: AppearanceSize;
  className?: string;
}

/** 渲染提醒覆盖层和所有预览共用的倒计时样式 */
export function CountdownDisplay({
  value,
  style,
  size = "overlay",
  warn = false,
  color,
  totalSecs,
  remainSecs,
  progress,
  visualSize = "normal",
  className,
}: CountdownDisplayProps) {
  const displayColor = warn ? "#ff6b6b" : color;
  const inlineStyle = displayColor ? ({ color: displayColor } as CSSProperties) : undefined;
  const compact = size !== "overlay";
  const progressValue = normalizeProgress(progress, totalSecs, remainSecs);
  const durationText = isDurationText(value);
  const scale = visualSize || "normal";

  if (style === "flip" && durationText) {
    const digits = splitDurationDigits(value);
    return (
      <div
        className={cn(
          "flex items-center justify-center font-mono font-black leading-none tabular-nums drop-shadow-lg",
          compact ? "gap-1" : scale === "large" ? "gap-2" : scale === "small" ? "gap-1" : "gap-1.5",
          className,
        )}
        style={inlineStyle}
      >
        <FlipPair value={digits.minutes} size={size} visualSize={scale} />
        <span
          className={cn(
            "font-black",
            compact
              ? textSizeClass[size][scale]
              : scale === "large"
                ? "text-[clamp(2rem,3cqw,3rem)]"
                : scale === "small"
                  ? "text-[clamp(0.9rem,1.4cqw,1.4rem)]"
                  : "text-[clamp(1.1rem,1.8cqw,1.8rem)]",
          )}
        >
          :
        </span>
        <FlipPair value={digits.seconds} size={size} visualSize={scale} />
      </div>
    );
  }

  if (style === "windows" && durationText) {
    return (
      <div className={cn("drop-shadow-lg", className)} style={inlineStyle}>
        <WindowsSpinner size={size} visualSize={scale} />
      </div>
    );
  }

  if (style === "macos" && durationText) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center drop-shadow-lg",
          compact ? "gap-1" : scale === "large" ? "gap-2" : scale === "small" ? "gap-1" : "gap-1.5",
          className,
        )}
        style={inlineStyle}
      >
        <span
          className={cn(
            "overflow-hidden rounded-full bg-current/20 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)]",
            macosProgressClass[size][scale],
          )}
        >
          <span
            className="block h-full rounded-full bg-current transition-[width] duration-200"
            style={{ width: `${Math.max(6, progressValue * 100)}%` }}
          />
        </span>
      </div>
    );
  }

  if (style === "ring" && durationText) {
    const ring = ringSizeClass[size][scale];
    const radius = ring.svg / 2 - ring.stroke / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - progressValue);
    return (
      <div className={cn("relative drop-shadow-lg", ring.box, className)} style={inlineStyle}>
        <svg viewBox={`0 0 ${ring.svg} ${ring.svg}`} className="h-full w-full -rotate-90">
          <circle
            cx={ring.svg / 2}
            cy={ring.svg / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth={ring.stroke}
          />
          <circle
            cx={ring.svg / 2}
            cy={ring.svg / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth={ring.stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-200"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "font-mono font-black leading-none tabular-nums drop-shadow-lg",
        textSizeClass[size][scale],
        className,
      )}
      style={inlineStyle}
    >
      {value}
    </div>
  );
}

function FlipPair({
  value,
  size,
  visualSize,
}: {
  value: string;
  size: CountdownDisplaySize;
  visualSize: AppearanceSize;
}) {
  return (
    <span className="flex items-center gap-1">
      <FlipDigit digit={value[0] || "0"} size={size} visualSize={visualSize} />
      <FlipDigit digit={value[1] || "0"} size={size} visualSize={visualSize} />
    </span>
  );
}

function FlipDigit({
  digit,
  size,
  visualSize,
}: {
  digit: string;
  size: CountdownDisplaySize;
  visualSize: AppearanceSize;
}) {
  const [previousDigit, setPreviousDigit] = useState(digit);
  const [flipping, setFlipping] = useState(false);

  useEffect(() => {
    if (digit === previousDigit) return;
    setFlipping(true);
    const timer = window.setTimeout(() => {
      setPreviousDigit(digit);
      setFlipping(false);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [digit, previousDigit]);

  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center overflow-hidden rounded-md bg-black/35 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] [perspective:600px]",
        flipDigitClass[size][visualSize],
      )}
    >
      <span className="absolute inset-x-0 top-0 h-1/2 bg-white/8" />
      <span className="absolute left-0 right-0 top-1/2 z-20 h-px bg-white/18" />
      <span className="relative z-10">{digit}</span>
      {flipping && (
        <span className="absolute inset-x-0 top-0 z-30 flex h-1/2 origin-bottom items-start justify-center overflow-hidden bg-black/45 [animation:flip-clock-page_300ms_ease-in_forwards] [backface-visibility:hidden]">
          <span className="translate-y-[50%]">{previousDigit}</span>
        </span>
      )}
    </span>
  );
}

function WindowsSpinner({
  size,
  visualSize,
}: {
  size: CountdownDisplaySize;
  visualSize: AppearanceSize;
}) {
  const radius = size === "overlay" ? 42 : size === "preview" ? 38 : 36;
  return (
    <span
      className={cn("relative block animate-spin", spinnerSizeClass[size][visualSize])}
      aria-hidden="true"
    >
      {WINDOWS_DOTS.map((dot) => {
        const rad = (dot.angle * Math.PI) / 180;
        const left = 50 + Math.cos(rad) * radius;
        const top = 50 + Math.sin(rad) * radius;
        return (
          <span
            key={dot.id}
            className={cn(
              "absolute rounded-full bg-current shadow-[0_0_8px_currentColor]",
              spinnerDotSizeClass[size][visualSize],
            )}
            style={{
              left: `${left}%`,
              opacity: dot.opacity,
              top: `${top}%`,
              transform: "translate(-50%, -50%)",
            }}
          />
        );
      })}
    </span>
  );
}
