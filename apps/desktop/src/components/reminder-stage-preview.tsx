import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CountdownDisplay } from "@/components/countdown-display";
import { getMessageSizeClass } from "@/lib/appearance";
import type { AppConfig } from "@/lib/types";
import { cn, formatDuration } from "@/lib/utils";

function getScreenSize() {
  if (typeof window === "undefined") {
    return { height: 1080, width: 1920 };
  }
  return {
    height: window.screen.height || 1080,
    width: window.screen.width || 1920,
  };
}

interface ReminderStagePreviewProps {
  backgroundStyle: CSSProperties;
  className?: string;
  config: Pick<
    AppConfig,
    "countdownStyle" | "holdSecs" | "message" | "messageSize" | "progressSize" | "textColor"
  >;
  textColor?: string;
  warn?: boolean;
}

/** 使用真实全屏舞台缩放生成预览，避免设置页预览和触发窗口比例不一致 */
export function ReminderStagePreview({
  backgroundStyle,
  className,
  config,
  textColor = config.textColor,
  warn = false,
}: ReminderStagePreviewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0);
  const [stageSize] = useState(getScreenSize);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const updateScale = () => setScale(el.clientWidth / stageSize.width);
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, [stageSize.width]);

  return (
    <div
      ref={rootRef}
      className={cn("relative w-full overflow-hidden rounded-xl border bg-black", className)}
      style={{ aspectRatio: `${stageSize.width} / ${stageSize.height}` }}
    >
      <div
        className="absolute left-0 top-0 grid origin-top-left grid-rows-[1fr_auto_1fr] px-12 py-12 [container-type:inline-size]"
        style={{
          ...backgroundStyle,
          color: textColor,
          height: stageSize.height,
          opacity: scale > 0 ? 1 : 0,
          transform: `scale(${scale})`,
          width: stageSize.width,
        }}
      >
        <span
          className={cn(
            "row-start-2 mx-auto max-w-[90%] text-center font-black leading-none tracking-wide drop-shadow-lg",
            getMessageSizeClass(config.messageSize, "overlay"),
          )}
        >
          {config.message || "提肛时间到"}
        </span>
        <span className="row-start-3 flex items-center justify-center">
          <CountdownDisplay
            value={formatDuration(config.holdSecs)}
            style={config.countdownStyle}
            color={textColor}
            warn={warn}
            totalSecs={config.holdSecs}
            remainSecs={config.holdSecs}
            progress={0.42}
            visualSize={config.progressSize}
          />
        </span>
      </div>
    </div>
  );
}
