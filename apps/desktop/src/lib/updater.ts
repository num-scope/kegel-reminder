import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export interface AppUpdateInfo {
  version: string;
  currentVersion: string;
  notes?: string;
  date?: string;
}

export type UpdateProgress =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "downloading"; downloaded: number; total?: number }
  | { phase: "installing" }
  | { phase: "error"; message: string };

let pendingUpdate: Update | null = null;

function isUpdateChannelUnavailable(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return /\b404\b|not found|object not found|status.*404/i.test(message);
}

/** 检查远程更新清单，发现新版本时缓存 Update 资源供后续安装 */
export async function checkForAppUpdate(): Promise<AppUpdateInfo | null> {
  pendingUpdate?.close().catch(() => undefined);
  pendingUpdate = null;

  let update: Update | null;
  try {
    update = await check({ timeout: 10000 });
  } catch (err) {
    if (isUpdateChannelUnavailable(err)) return null;
    throw err;
  }
  if (!update) return null;

  pendingUpdate = update;
  return {
    version: update.version,
    currentVersion: update.currentVersion,
    notes: update.body,
    date: update.date,
  };
}

/** 下载并安装已检查到的更新，安装完成后重启应用 */
export async function installPendingAppUpdate(
  onProgress?: (progress: UpdateProgress) => void,
): Promise<void> {
  if (!pendingUpdate) {
    pendingUpdate = await check({ timeout: 10000 });
  }
  if (!pendingUpdate) return;

  let downloaded = 0;
  onProgress?.({ phase: "downloading", downloaded });
  await pendingUpdate.downloadAndInstall((event: DownloadEvent) => {
    if (event.event === "Started") {
      downloaded = 0;
      onProgress?.({
        phase: "downloading",
        downloaded,
        total: event.data.contentLength,
      });
    } else if (event.event === "Progress") {
      downloaded += event.data.chunkLength;
      onProgress?.({ phase: "downloading", downloaded });
    } else if (event.event === "Finished") {
      onProgress?.({ phase: "installing" });
    }
  });
  await relaunch();
}
