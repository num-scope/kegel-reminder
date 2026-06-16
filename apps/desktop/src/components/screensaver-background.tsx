import type { CSSProperties, ReactNode } from "react";
import type { AppConfig, ScreensaverImageFit } from "@/lib/types";

export const SCREENSAVER_PRESETS = [
  { id: "windows-update", label: "Windows 更新", textColor: "#ffffff" },
  { id: "macos-update", label: "macOS 更新", textColor: "#f7f7f2" },
  { id: "linux-update", label: "Linux 更新", textColor: "#f1f7e8" },
] as const;

export type ScreensaverPresetId = (typeof SCREENSAVER_PRESETS)[number]["id"];

interface ScreensaverBackgroundProps {
  background: AppConfig["background"];
  imageFit?: ScreensaverImageFit;
  imageUri?: string;
}

export function imageFitBackgroundSize(fit: ScreensaverImageFit): CSSProperties["backgroundSize"] {
  if (fit === "contain") return "contain";
  if (fit === "stretch") return "100% 100%";
  return "cover";
}

export function ScreensaverBackground({
  background,
  imageFit = "cover",
  imageUri = "",
}: ScreensaverBackgroundProps) {
  if (background.kind === "preset") {
    return <PresetBackground id={background.value as ScreensaverPresetId} />;
  }

  if (background.kind === "image" && imageUri) {
    return (
      <div
        className="absolute inset-0 bg-black"
        style={{
          backgroundImage: `url(${imageUri})`,
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
          backgroundSize: imageFitBackgroundSize(imageFit),
        }}
      />
    );
  }

  return <div className="absolute inset-0 bg-black" style={{ background: background.value }} />;
}

function PresetBackground({ id }: { id: ScreensaverPresetId }) {
  if (id === "macos-update") return <MacosPresetBackground />;
  if (id === "linux-update") return <LinuxPresetBackground />;
  return <WindowsPresetBackground />;
}

function WindowsPresetBackground() {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 68% 32%, #2ba8ff 0%, #0877ef 36%, #054fc7 72%, #052f98 100%)",
      }}
    >
      <div className="absolute left-[74%] top-[18%] h-[42%] w-[46%] -translate-x-1/2 rounded-full bg-cyan-200/15 blur-3xl" />
      <div className="absolute bottom-[-12%] left-[26%] h-[36%] w-[42%] rounded-full bg-blue-950/25 blur-3xl" />
      <PresetHeader color="#fff" title="Windows 正在更新" subtitle="请保持电脑开启">
        <WindowsLogo />
      </PresetHeader>
      <PresetFooter color="rgba(255,255,255,.72)">你的电脑将重启几次</PresetFooter>
    </div>
  );
}

function MacosPresetBackground() {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background: "radial-gradient(circle at 50% 22%, #383a40 0%, #111216 56%, #050506 100%)",
      }}
    >
      <div className="absolute left-1/2 top-[15%] h-[34%] w-[42%] -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
      <PresetHeader color="#f7f7f2" title="macOS 正在更新" subtitle="请保持电脑开启">
        <AppleLogo />
      </PresetHeader>
      <PresetFooter color="rgba(247,247,242,.56)">你的电脑将重启几次</PresetFooter>
    </div>
  );
}

function LinuxPresetBackground() {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background: "linear-gradient(135deg, #241032 0%, #4b1f48 48%, #c95f20 100%)",
      }}
    >
      <div className="absolute left-0 top-0 flex h-[4.8%] min-h-8 w-full items-center justify-between bg-[#1d1424]/60 px-[2%] text-[clamp(10px,1.25vw,16px)] text-white/70">
        <span>Activities</span>
        <span>System Update</span>
        <span>network&nbsp;&nbsp;audio&nbsp;&nbsp;power</span>
      </div>
      <div className="absolute right-[14%] top-[12%] h-[36%] w-[30%] rounded-full bg-orange-300/15 blur-3xl" />
      <div className="absolute bottom-[-10%] left-[12%] h-[38%] w-[34%] rounded-full bg-black/30 blur-3xl" />
      <PresetHeader color="#fff7ef" title="Linux 正在更新" subtitle="请保持电脑开启">
        <LinuxMark />
      </PresetHeader>
      <PresetFooter color="rgba(255,247,239,.62)">你的电脑将重启几次</PresetFooter>
    </div>
  );
}

function PresetHeader({
  children,
  color,
  subtitle,
  title,
}: {
  children: ReactNode;
  color: string;
  subtitle: string;
  title: string;
}) {
  return (
    <div
      className="absolute left-1/2 top-[7%] flex -translate-x-1/2 flex-col items-center text-center"
      style={{ color }}
    >
      <div className="mb-[clamp(10px,1.5vh,18px)]">{children}</div>
      <div className="text-[clamp(15px,2.25vw,34px)] font-semibold leading-none">{title}</div>
      <div className="mt-[clamp(8px,1.3vh,16px)] text-[clamp(11px,1.45vw,23px)] opacity-75">
        {subtitle}
      </div>
    </div>
  );
}

function PresetFooter({ children, color }: { children: ReactNode; color: string }) {
  return (
    <div
      className="absolute bottom-[8%] left-1/2 -translate-x-1/2 text-center text-[clamp(12px,1.55vw,24px)]"
      style={{ color }}
    >
      {children}
    </div>
  );
}

function WindowsLogo() {
  return (
    <div className="grid h-[clamp(34px,6vw,78px)] w-[clamp(34px,6vw,78px)] grid-cols-2 gap-[12%]">
      <span className="bg-current" />
      <span className="bg-current" />
      <span className="bg-current" />
      <span className="bg-current" />
    </div>
  );
}

function AppleLogo() {
  return (
    <svg
      className="h-[clamp(44px,7vw,96px)] w-[clamp(44px,7vw,96px)]"
      viewBox="0 0 24 28"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.152 6.896C11.204 6.896 9.737 5.818 8.192 5.858C6.152 5.885 4.282 7.041 3.231 8.872C1.114 12.547 2.685 17.975 4.75 20.962C5.763 22.416 6.958 24.052 8.542 24.001C10.062 23.936 10.632 22.949 12.477 22.949C14.308 22.949 14.827 23.936 16.437 23.897C18.074 23.871 19.113 22.417 20.113 20.949C21.269 19.261 21.749 17.624 21.775 17.534C21.736 17.521 18.593 16.313 18.555 12.677C18.529 9.637 21.035 8.183 21.152 8.118C19.723 6.028 17.529 5.794 16.762 5.742C14.762 5.586 13.087 6.896 12.152 6.896Z" />
      <path d="M15.53 3.83C16.373 2.818 16.93 1.403 16.775 0C15.568.052 14.113.805 13.334 1.818C12.554 2.714 11.88 4.156 12.061 5.532C13.399 5.636 14.686 4.842 15.53 3.83Z" />
    </svg>
  );
}

function LinuxMark() {
  return (
    <div className="flex h-[clamp(42px,7vw,92px)] w-[clamp(42px,7vw,92px)] items-center justify-center rounded-full bg-black/85 text-[clamp(22px,3.6vw,52px)]">
      T
    </div>
  );
}
