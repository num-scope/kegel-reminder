import { useCallback, useEffect, useState, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  getCurrentOverlayPayload,
  onOverlayShow,
  overlayFinished,
  overlayReady,
  loadImageDataUri,
  type OverlayPayload,
} from "@/lib/api";
import { cn, formatDuration } from "@/lib/utils";
import { HOLD_WARN_SECS } from "@/lib/types";
import { CountdownDisplay } from "@/components/countdown-display";
import { getMessageSizeClass } from "@/lib/appearance";
import { ScreensaverBackground } from "@/components/screensaver-background";

/** 全屏提醒覆盖层，负责展示文案、背景和倒计时，并在结束后通知后端关闭窗口 */
export default function Overlay() {
  const [data, setData] = useState<OverlayPayload | null>(null);
  const [remain, setRemain] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [bgImage, setBgImage] = useState("");
  const [backgroundReady, setBackgroundReady] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const previewCloseRef = useRef(false);
  const previewRootRef = useRef<HTMLDivElement | null>(null);
  const readyRef = useRef(false);

  /** 应用后端下发的提醒 payload，并把图片背景预加载为 data URI */
  const applyPayload = useCallback((p: OverlayPayload) => {
    setData(p);
    setRemain(p.holdSecs);
    setCompleted(false);
    setBackgroundReady(false);
    startedAtRef.current = null;
    finishedRef.current = false;
    previewCloseRef.current = false;
    readyRef.current = false;
    if (p.background.kind === "image" && p.background.value) {
      loadImageDataUri(p.background.value)
        .then((uri) => {
          setBgImage(uri);
          setBackgroundReady(true);
          return undefined;
        })
        .catch(() => {
          setBgImage("");
          setBackgroundReady(true);
        });
    } else {
      setBgImage("");
      setBackgroundReady(true);
    }
  }, []);

  const closePreview = useCallback(() => {
    if (previewCloseRef.current) return;
    previewCloseRef.current = true;
    void overlayFinished();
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
    if (data.preview) {
      setRemain(data.holdSecs);
      return;
    }
    // 使用 performance.now 计算真实经过时间，避免 setInterval 漂移拉长倒计时
    const id = window.setInterval(() => {
      if (startedAtRef.current == null) return;
      const elapsed = (performance.now() - startedAtRef.current) / 1000;
      const left = Math.max(0, Math.ceil(data.holdSecs - elapsed));
      setRemain(left);
      if (left <= 0 && !finishedRef.current) {
        finishedRef.current = true;
        setCompleted(true);
        window.setTimeout(() => void overlayFinished(), 1500);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [data]);

  useEffect(() => {
    if (!data || !backgroundReady || readyRef.current) return;
    readyRef.current = true;
    startedAtRef.current = performance.now();
    const label = getCurrentWindow().label;
    void overlayReady(label).then(() => {
      previewRootRef.current?.focus({ preventScroll: true });
      void getCurrentWindow().setFocus();
      return undefined;
    });
  }, [backgroundReady, data]);

  useEffect(() => {
    if (!data) return;
    if (data.preview) {
      const close = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closePreview();
        }
      };
      const focusPreview = () => {
        previewRootRef.current?.focus({ preventScroll: true });
        void getCurrentWindow().setFocus();
      };
      focusPreview();
      const focusTimer = window.setInterval(focusPreview, 250);
      window.addEventListener("keydown", close, true);
      window.addEventListener("keyup", close, true);
      document.addEventListener("keydown", close, true);
      document.addEventListener("keyup", close, true);
      return () => {
        window.clearInterval(focusTimer);
        window.removeEventListener("keydown", close, true);
        window.removeEventListener("keyup", close, true);
        document.removeEventListener("keydown", close, true);
        document.removeEventListener("keyup", close, true);
      };
    }

    const focusOverlay = () => {
      previewRootRef.current?.focus({ preventScroll: true });
      void getCurrentWindow().setFocus();
    };
    const block = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      if ("stopImmediatePropagation" in e) e.stopImmediatePropagation();
      focusOverlay();
    };
    const blockKey = (e: KeyboardEvent) => block(e);
    const blockedEvents = [
      "mousedown",
      "mouseup",
      "mousemove",
      "click",
      "dblclick",
      "contextmenu",
      "wheel",
      "touchstart",
      "touchmove",
      "touchend",
      "touchcancel",
      "dragstart",
      "selectstart",
      "pointerdown",
      "pointermove",
      "pointerup",
      "pointercancel",
      "beforeinput",
      "input",
      "compositionstart",
      "compositionupdate",
      "compositionend",
      "paste",
      "copy",
      "cut",
    ] as const;

    document.body.style.cursor = "none";
    focusOverlay();
    const focusTimer = window.setInterval(focusOverlay, 120);
    window.addEventListener("blur", focusOverlay, true);
    window.addEventListener("focus", focusOverlay, true);
    window.addEventListener("keydown", blockKey, true);
    window.addEventListener("keyup", blockKey, true);
    window.addEventListener("keypress", blockKey, true);
    document.addEventListener("keydown", blockKey, true);
    document.addEventListener("keyup", blockKey, true);
    document.addEventListener("keypress", blockKey, true);
    blockedEvents.forEach((event) => {
      window.addEventListener(event, block, true);
      document.addEventListener(event, block, true);
    });
    return () => {
      document.body.style.cursor = "";
      window.clearInterval(focusTimer);
      window.removeEventListener("blur", focusOverlay, true);
      window.removeEventListener("focus", focusOverlay, true);
      window.removeEventListener("keydown", blockKey, true);
      window.removeEventListener("keyup", blockKey, true);
      window.removeEventListener("keypress", blockKey, true);
      document.removeEventListener("keydown", blockKey, true);
      document.removeEventListener("keyup", blockKey, true);
      document.removeEventListener("keypress", blockKey, true);
      blockedEvents.forEach((event) => {
        window.removeEventListener(event, block, true);
        document.removeEventListener(event, block, true);
      });
    };
  }, [closePreview, data]);

  if (!data) {
    return <div className="h-full w-full bg-black" />;
  }

  const warn = data.holdSecs > HOLD_WARN_SECS;
  return (
    <div
      ref={previewRootRef}
      className={cn(
        "relative grid h-full w-full grid-rows-[1fr_auto_1fr] overflow-hidden bg-black px-12 py-12 [container-type:inline-size]",
        !data.preview && "cursor-none select-none",
      )}
      tabIndex={0}
    >
      <ScreensaverBackground
        background={data.background}
        imageFit={data.screensaverImageFit}
        imageUri={bgImage}
      />
      <div
        className={cn(
          "relative z-10 row-start-2 mx-auto max-w-[90vw] text-center font-black leading-none tracking-wide drop-shadow-lg",
          getMessageSizeClass(data.messageSize, "overlay"),
        )}
        style={{ color: data.textColor }}
      >
        {completed ? "已完成一次提醒" : data.message}
      </div>
      <div className="relative z-10 row-start-3 flex flex-col items-center justify-center gap-4">
        <CountdownDisplay
          value={completed ? "继续保持" : formatDuration(remain)}
          style={data.countdownStyle}
          color={data.textColor}
          warn={warn && !completed}
          totalSecs={data.holdSecs}
          remainSecs={remain}
          progress={data.preview ? 0.42 : undefined}
          visualSize={data.progressSize}
        />
        {warn && !completed && (
          <div className="text-2xl text-red-300">⚠ 倒计时超过 {HOLD_WARN_SECS} 秒，请量力而行</div>
        )}
      </div>
      {data.preview && (
        <div className="pointer-events-none fixed bottom-8 right-8 z-20 rounded-full bg-black/45 px-5 py-2 text-sm font-medium text-white backdrop-blur">
          按 ESC 退出预览
        </div>
      )}
    </div>
  );
}
