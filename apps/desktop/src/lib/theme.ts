import type { ThemeMode } from "./types";

let mql: MediaQueryList | null = null;
let mqlHandler: ((e: MediaQueryListEvent) => void) | null = null;

function setDark(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
}

/** 应用主题，system 模式下监听系统配色变化并自动跟随 */
export function applyTheme(theme: ThemeMode) {
  if (mql && mqlHandler) {
    mql.removeEventListener("change", mqlHandler);
    mql = null;
    mqlHandler = null;
  }

  if (theme === "system") {
    mql = window.matchMedia("(prefers-color-scheme: dark)");
    setDark(mql.matches);
    mqlHandler = (e) => setDark(e.matches);
    mql.addEventListener("change", mqlHandler);
  } else {
    setDark(theme === "dark");
  }
}
