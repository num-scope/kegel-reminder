use crate::config::ConfigStore;
use crate::license::LicenseStore;
use crate::platform;
use crate::scheduler::SchedulerHandle;
use crate::AppState;
use anyhow::Result;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

pub fn build(
    app: &AppHandle,
    cfg: ConfigStore,
    license: LicenseStore,
    scheduler: SchedulerHandle,
) -> Result<()> {
    let menu = tray_menu(app, &cfg, false)?;

    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip(tray_tooltip(cfg.get().paused, false))
        .menu(&menu)
        .show_menu_on_left_click(false);
    #[cfg(target_os = "macos")]
    {
        builder = builder.icon_as_template(true);
    }
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    let cfg_clone = cfg.clone();
    let license_clone = license.clone();
    let sched_clone = scheduler.clone();
    builder = builder.on_menu_event(move |app, event| match event.id().as_ref() {
        "open" => show_main(app),
        "trigger" => {
            if license_clone.is_entitled() {
                sched_clone.trigger_now();
            } else {
                show_main(app);
            }
        }
        "toggle_pause" => {
            let next = !cfg_clone.get().paused;
            let _ = cfg_clone.mutate(|c| c.paused = next);
            sched_clone.reload();
            let active = app
                .try_state::<AppState>()
                .is_some_and(|state| state.lightweight.is_active());
            sync_lightweight_menu(app, &cfg_clone, active);
            let _ = tauri::Emitter::emit(app, "config:changed", cfg_clone.get());
        }
        "lightweight_mode" => toggle_lightweight(app),
        "quit" => {
            app.exit(0);
        }
        _ => {}
    });

    builder = builder.on_tray_icon_event(|tray, event| {
        if let TrayIconEvent::Click {
            button: MouseButton::Left,
            button_state: MouseButtonState::Up,
            ..
        } = event
        {
            show_main(tray.app_handle());
        }
    });

    builder.build(app)?;
    Ok(())
}

/// 根据轻量状态切换托盘右键菜单
pub fn sync_lightweight_menu(app: &AppHandle, cfg: &ConfigStore, active: bool) {
    let menu = tray_menu(app, cfg, active);
    let Ok(menu) = menu else {
        return;
    };
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_menu(Some(menu));
        let _ = tray.set_tooltip(Some(tray_tooltip(cfg.get().paused, active)));
    }
}

fn tray_menu(app: &AppHandle, cfg: &ConfigStore, active: bool) -> Result<Menu<tauri::Wry>> {
    let paused = cfg.get().paused;
    let open = MenuItem::with_id(app, "open", "打开设置", true, None::<&str>)?;
    let trigger = MenuItem::with_id(app, "trigger", "立即触发一次", true, None::<&str>)?;
    let toggle = MenuItem::with_id(
        app,
        "toggle_pause",
        if paused { "恢复" } else { "暂停" },
        true,
        None::<&str>,
    )?;
    let lightweight = CheckMenuItem::with_id(
        app,
        "lightweight_mode",
        "轻量模式",
        true,
        active,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let sep_actions = PredefinedMenuItem::separator(app)?;
    let sep_mode = PredefinedMenuItem::separator(app)?;
    let sep_quit = PredefinedMenuItem::separator(app)?;
    Ok(Menu::with_items(
        app,
        &[
            &open,
            &sep_actions,
            &trigger,
            &toggle,
            &sep_mode,
            &lightweight,
            &sep_quit,
            &quit,
        ],
    )?)
}

fn tray_tooltip(paused: bool, lightweight: bool) -> &'static str {
    if lightweight {
        "提肛了吗 · 轻量模式"
    } else if paused {
        "提肛了吗 · 已暂停"
    } else {
        "提肛了吗"
    }
}

fn toggle_lightweight(app: &AppHandle) {
    if let Some(state) = app.try_state::<AppState>() {
        if state.lightweight.is_active() {
            state.lightweight.restore(app, &state.cfg);
        } else {
            state.lightweight.enter_now(app, &state.cfg);
        }
    }
}

/// 显示主窗口，并在 macOS 上恢复 Dock 图标
fn show_main(app: &AppHandle) {
    if let Some(state) = app.try_state::<AppState>() {
        state.lightweight.restore(app, &state.cfg);
        return;
    }
    platform::set_dock_icon_visible(app, true);
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
