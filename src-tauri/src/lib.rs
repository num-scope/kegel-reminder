mod config;
mod license;
mod overlay;
mod platform;
mod process;
mod scheduler;
mod stats;
mod tray;

use config::{AppConfig, ConfigStore};
use license::{LicenseStatus, LicenseStore};
use overlay::OverlayManager;
use scheduler::SchedulerHandle;
use stats::{ReminderStats, StatsStore};
use tauri::{Emitter, Manager, RunEvent, State};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt as AutostartManagerExt};
use tauri_plugin_window_state::StateFlags;

pub struct AppState {
    pub cfg: ConfigStore,
    pub license: LicenseStore,
    pub stats: StatsStore,
    pub scheduler: SchedulerHandle,
    pub overlay: OverlayManager,
}

#[tauri::command]
/// 返回桌面端当前配置
fn get_config(state: State<'_, AppState>) -> AppConfig {
    state.cfg.get()
}

#[tauri::command]
/// 返回当前运行平台，供前端隐藏平台专属配置项
fn get_platform() -> &'static str {
    if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "linux") {
        "linux"
    } else {
        "unknown"
    }
}

#[tauri::command]
/// 保存配置，必要时刷新调度器，并广播给前端
fn set_config(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    config: AppConfig,
) -> Result<AppConfig, String> {
    let current = state.cfg.get();
    let next = state.cfg.replace(config).map_err(|e| e.to_string())?;
    if !next.hide_dock_icon_on_close {
        platform::set_dock_icon_visible(&app, true);
    }
    if current.requires_scheduler_reload(&next) {
        state.scheduler.reload();
    }
    let _ = app.emit("config:changed", next.clone());
    Ok(next)
}

#[tauri::command]
/// 手动触发一次提醒，授权不可用时直接拒绝
fn trigger_now(state: State<'_, AppState>) -> Result<(), String> {
    if !state.license.is_entitled() {
        return Err("试用已结束，请购买授权后继续使用".into());
    }
    state.scheduler.trigger_now();
    Ok(())
}

#[tauri::command]
/// 用当前编辑中的配置打开全屏静态预览，不写入统计
async fn preview_overlay(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    config: AppConfig,
) -> Result<(), String> {
    state
        .overlay
        .show(&app, &config, true, None)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
/// 切换暂停状态，暂停时保留剩余时间，恢复时继续倒计时
fn set_paused(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    paused: bool,
) -> Result<(), String> {
    let next = state
        .cfg
        .mutate(|c| c.paused = paused)
        .map_err(|e| e.to_string())?;
    if paused {
        state.scheduler.pause();
    } else {
        state.scheduler.resume();
    }
    let _ = app.emit("config:changed", next);
    Ok(())
}

#[tauri::command]
/// 返回下一次提醒倒计时，禁用态用 u64::MAX 作为前端哨兵值
fn get_next_fire_secs(state: State<'_, AppState>) -> u64 {
    let disabled = state.cfg.get().paused || !state.license.is_entitled();
    state.scheduler.next_fire_secs(disabled).unwrap_or(u64::MAX)
}

#[tauri::command]
/// 返回试用和授权状态
fn get_license_status(state: State<'_, AppState>) -> LicenseStatus {
    state.license.status()
}

#[tauri::command]
/// 激活授权并刷新提醒调度
fn activate_license(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    key: String,
) -> Result<LicenseStatus, String> {
    let status = state.license.activate(key).map_err(|e| e.to_string())?;
    state.scheduler.reload();
    let _ = app.emit("license:changed", status.clone());
    Ok(status)
}

#[tauri::command]
/// 移除本地授权并刷新提醒调度
fn deactivate_license(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<LicenseStatus, String> {
    let status = state.license.deactivate().map_err(|e| e.to_string())?;
    state.scheduler.reload();
    let _ = app.emit("license:changed", status.clone());
    Ok(status)
}

#[tauri::command]
/// 同步系统开机启动状态
fn set_autostart(app: tauri::AppHandle, enable: bool) -> Result<(), String> {
    let mgr = app.autolaunch();
    if enable {
        mgr.enable().map_err(|e| e.to_string())?;
    } else {
        mgr.disable().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
/// 覆盖窗口倒计时结束后由前端调用，后端统一关闭所有窗口
fn overlay_finished(app: tauri::AppHandle, state: State<'_, AppState>) {
    let payload = state.overlay.current_payload();
    let should_record = payload.as_ref().is_some_and(|p| !p.preview) && state.license.is_entitled();
    if should_record {
        if let Ok(stats) = state.stats.record_completed() {
            let _ = app.emit("stats:changed", stats);
        }
    }
    state.overlay.close_all(&app);
}

#[tauri::command]
/// 覆盖窗口内容渲染完成后显示窗口，避免打开时黑屏闪烁
fn overlay_ready(app: tauri::AppHandle, state: State<'_, AppState>, label: String) {
    state.overlay.show_ready(&app, &label);
}

#[tauri::command]
/// 返回本地提醒完成统计
fn get_stats(state: State<'_, AppState>) -> ReminderStats {
    state.stats.get()
}

#[tauri::command]
/// 清空本地提醒完成统计
fn reset_stats(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<ReminderStats, String> {
    let stats = state.stats.reset().map_err(|e| e.to_string())?;
    let _ = app.emit("stats:changed", stats.clone());
    Ok(stats)
}

#[tauri::command]
/// 返回当前覆盖窗口 payload，避免前端错过事件后黑屏
fn get_current_overlay_payload(state: State<'_, AppState>) -> Option<overlay::OverlayPayload> {
    state.overlay.current_payload()
}

#[tauri::command]
/// 枚举运行中进程，供白名单配置使用
fn list_processes() -> Vec<String> {
    process::list_running_processes()
}

#[tauri::command]
/// 读取本地图片为 data URI，让覆盖窗口可以安全展示用户背景图
fn load_image_data_uri(path: String) -> Result<String, String> {
    use base64::Engine;
    let bytes = std::fs::read(&path).map_err(|e| format!("读取图片失败：{e}"))?;
    let mime = match std::path::Path::new(&path)
        .extension()
        .and_then(|s| s.to_str())
        .map(|s| s.to_lowercase())
        .as_deref()
    {
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        Some("bmp") => "image/bmp",
        Some("svg") => "image/svg+xml",
        _ => "application/octet-stream",
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Ok(format!("data:{mime};base64,{b64}"))
}

/// 启动 Tauri 应用并注册插件、命令、托盘、调度器和窗口事件
pub fn run() {
    let autostart_plugin =
        tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--hidden"]));

    tauri::Builder::default()
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .with_filter(|label| label == "main")
                .build(),
        )
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(autostart_plugin)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            get_config,
            get_platform,
            set_config,
            trigger_now,
            preview_overlay,
            set_paused,
            get_next_fire_secs,
            get_license_status,
            activate_license,
            deactivate_license,
            set_autostart,
            overlay_finished,
            overlay_ready,
            get_stats,
            reset_stats,
            get_current_overlay_payload,
            list_processes,
            load_image_data_uri
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            platform::reset_overlay_mode(&handle);
            let cfg_path = handle
                .path()
                .app_config_dir()
                .map_err(|e| format!("无法获取配置目录：{e}"))?
                .join("config.json");
            let cfg_store = ConfigStore::load_or_default(cfg_path)?;
            let license_path = handle
                .path()
                .app_config_dir()
                .map_err(|e| format!("无法获取配置目录：{e}"))?
                .join("license.json");
            let license_store = LicenseStore::load_or_default(license_path)?;
            let stats_path = handle
                .path()
                .app_config_dir()
                .map_err(|e| format!("无法获取配置目录：{e}"))?
                .join("stats.json");
            let stats_store = StatsStore::load_or_default(stats_path)?;
            let overlay = OverlayManager::new();
            let scheduler = scheduler::spawn(
                handle.clone(),
                cfg_store.clone(),
                license_store.clone(),
                stats_store.clone(),
                overlay.clone(),
            );

            // 与系统自启状态保持一致
            let want_autostart = cfg_store.get().autostart;
            let mgr = handle.autolaunch();
            let is_on = mgr.is_enabled().unwrap_or(false);
            if want_autostart && !is_on {
                let _ = mgr.enable();
            } else if !want_autostart && is_on {
                let _ = mgr.disable();
            }

            tray::build(
                &handle,
                cfg_store.clone(),
                license_store.clone(),
                scheduler.clone(),
            )?;

            // 启动参数：自启动带 --hidden 时静默到托盘，否则显示主窗口
            let started_hidden = std::env::args().any(|a| a == "--hidden");
            if let Some(main) = handle.get_webview_window("main") {
                if !started_hidden {
                    let _ = main.show();
                    let _ = main.set_focus();
                }
                // 主窗口关闭时隐藏到托盘而不是退出
                let main_clone = main.clone();
                let handle_clone = handle.clone();
                let cfg_clone = cfg_store.clone();
                main.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = main_clone.hide();
                        if cfg_clone.get().hide_dock_icon_on_close {
                            platform::set_dock_icon_visible(&handle_clone, false);
                        }
                    }
                });
            }

            app.manage(AppState {
                cfg: cfg_store,
                license: license_store,
                stats: stats_store,
                scheduler,
                overlay,
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("启动 Tauri 失败")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } = event {
                platform::reset_overlay_mode(app);
                if let Some(state) = app.try_state::<AppState>() {
                    state.overlay.close_all(app);
                    state.scheduler.shutdown();
                }
            }
        });
}
