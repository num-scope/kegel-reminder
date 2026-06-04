import { useCallback, useEffect, useState, useRef, type CSSProperties } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  getCurrentOverlayPayload,
  onOverlayShow,
  overlayFinished,
  loadImageDataUri,
  type OverlayPayload,
} from "@/lib/api";
import { formatDuration } from "@/lib/utils";
import { HOLD_WARN_SECS } from "@/lib/types";

const SHORTCUT_BLOCK = new Set(["Escape", "F4", "F11", "Tab", "Meta", "OS", "ContextMenu"]);

/** 全屏提醒覆盖层，负责展示文案、背景和倒计时，并在结束后通知后端关闭窗口 */
export default function Overlay() {
  const [data, setData] = useState<OverlayPayload | null>(null);
  const [remain, setRemain] = useState(0);
  const [bgImage, setBgImage] = useState("");
  const startedAtRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  /** 应用后端下发的提醒 payload，并把图片背景预加载为 data URI */
  const applyPayload = useCallback((p: OverlayPayload) => {
    setData(p);
    setRemain(p.holdSecs);
    startedAtRef.current = performance.now();
    finishedRef.current = false;
    if (p.background.kind === "image" && p.background.value) {
      loadImageDataUri(p.background.value)
        .then(setBgImage)
        .catch(() => setBgImage(""));
    } else {
      setBgImage("");
    }
  }, []);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      unlisten = await onOverlayShow(applyPayload);
      // 主动拉取一次，避免窗口打开早于事件监听导致黑屏
      const current = await getCurrentOverlayPayload();
      if (current) applyPayload(current);
      try {
        await getCurrentWindow().setFocus();
      } catch {
        /* noop */
      }
    })();
    return () => unlisten?.();
  }, [applyPayload]);

  useEffect(() => {
    if (!data) return;
    // 使用 performance.now 计算真实经过时间，避免 setInterval 漂移拉长倒计时
    const id = window.setInterval(() => {
      if (startedAtRef.current == null) return;
      const elapsed = (performance.now() - startedAtRef.current) / 1000;
      const left = Math.max(0, Math.ceil(data.holdSecs - elapsed));
      setRemain(left);
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        void overlayFinished();
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [data]);

  useEffect(() => {
    // 尽量拦截常见退出、切换和右键入口，让提醒期间更难被绕过
    const block = (e: KeyboardEvent) => {
      if (
        SHORTCUT_BLOCK.has(e.key) ||
        e.altKey ||
        e.metaKey ||
        (e.ctrlKey && (e.key === "w" || e.key === "W" || e.key === "q" || e.key === "Q"))
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const blockCtx = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", block, true);
    window.addEventListener("contextmenu", blockCtx, true);
    return () => {
      window.removeEventListener("keydown", block, true);
      window.removeEventListener("contextmenu", blockCtx, true);
    };
  }, []);

  if (!data) {
    return <div className="h-full w-full bg-black" />;
  }

  const warn = data.holdSecs > HOLD_WARN_SECS;
  const bgStyle =
    data.background.kind === "color"
      ? { background: data.background.value }
      : bgImage
        ? {
            backgroundImage: `url(${bgImage})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
          }
        : { background: "#000" };

  return (
    <div
      className="grid h-full w-full grid-rows-[1fr_auto_1fr] px-12 py-12"
      style={bgStyle as CSSProperties}
    >
      <div
        className="row-start-2 mx-auto max-w-[90vw] text-center text-[clamp(6rem,12vw,12rem)] font-black leading-none tracking-wide drop-shadow-lg"
        style={{ color: data.textColor }}
      >
        {data.message}
      </div>
      <div className="row-start-3 flex flex-col items-center justify-center gap-4">
        <div
          className="text-[clamp(2.75rem,5vw,5rem)] font-mono font-black leading-none tabular-nums drop-shadow-lg"
          style={{ color: warn ? "#ff6b6b" : data.textColor }}
        >
          {formatDuration(remain)}
        </div>
        {warn && (
          <div className="text-2xl text-red-300">⚠ 倒计时超过 {HOLD_WARN_SECS} 秒，请量力而行</div>
        )}
      </div>
    </div>
  );
}
