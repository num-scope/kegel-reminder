use crate::config::ConfigStore;
use crate::platform;
use parking_lot::Mutex;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::Duration;
use tauri::{async_runtime::JoinHandle, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const LIGHTWEIGHT_DELAY_SECS: u64 = 15;

#[derive(Clone, Default)]
pub struct LightweightManager {
    active: Arc<AtomicBool>,
    timer: Arc<Mutex<Option<JoinHandle<()>>>>,
}

impl LightweightManager {
    /// 创建轻量模式运行态管理器，配置本身仍保存在 AppConfig 中
    pub fn new() -> Self {
        Self::default()
    }

    /// 主窗口隐藏后，根据当前配置安排进入轻量模式的计时器
    pub fn schedule_after_main_hidden(&self, app: AppHandle, cfg: ConfigStore) {
        self.cancel_timer();
        if !cfg.get().lightweight_mode_enabled {
            return;
        }

        let manager = self.clone();
        let task = tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(LIGHTWEIGHT_DELAY_SECS)).await;
            manager.enter_if_enabled(&app, &cfg);
        });
        *self.timer.lock() = Some(task);
    }

    /// 配置变更后只在主窗口不可见时安排轻量模式
    pub fn schedule_if_main_hidden(&self, app: AppHandle, cfg: ConfigStore) {
        let main_visible = app
            .get_webview_window("main")
            .and_then(|window| window.is_visible().ok())
            .unwrap_or(false);
        if main_visible {
            self.cancel_timer();
            return;
        }
        self.schedule_after_main_hidden(app, cfg);
    }

    /// 配置关闭后取消等待中的计时器，并确保托盘和 Dock 恢复可见
    pub fn disable(&self, app: &AppHandle, cfg: &ConfigStore) {
        self.cancel_timer();
        self.active.store(false, Ordering::SeqCst);
        set_tray_visible(app, true);
        platform::set_dock_icon_visible(app, true);
        crate::tray::sync_lightweight_menu(app, cfg, false);
    }

    /// 用户重新打开应用时恢复所有入口，并取消等待中的轻量计时
    pub fn restore(&self, app: &AppHandle, cfg: &ConfigStore) {
        self.cancel_timer();
        self.active.store(false, Ordering::SeqCst);
        set_tray_visible(app, true);
        platform::set_dock_icon_visible(app, true);
        crate::tray::sync_lightweight_menu(app, cfg, false);
        show_or_recreate_main_window(app, cfg, self.clone());
    }

    /// 应用退出前清理轻量模式运行态，避免系统入口残留异常
    pub fn shutdown(&self, app: &AppHandle) {
        self.cancel_timer();
        self.active.store(false, Ordering::SeqCst);
        set_tray_visible(app, true);
        platform::set_dock_icon_visible(app, true);
    }

    /// 判断是否正处于释放渲染进程后的轻量模式
    pub fn is_active(&self) -> bool {
        self.active.load(Ordering::SeqCst)
    }

    /// 用户从托盘菜单主动进入轻量模式，不要求已开启自动轻量配置
    pub fn enter_now(&self, app: &AppHandle, cfg: &ConfigStore) {
        self.cancel_timer();
        self.enter(app, cfg);
    }

    fn enter_if_enabled(&self, app: &AppHandle, cfg: &ConfigStore) {
        if !cfg.get().lightweight_mode_enabled {
            return;
        }
        self.enter(app, cfg);
    }

    fn enter(&self, app: &AppHandle, cfg: &ConfigStore) {
        self.active.store(true, Ordering::SeqCst);
        set_tray_visible(app, true);
        crate::tray::sync_lightweight_menu(app, cfg, true);
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.destroy();
        }
        platform::set_dock_icon_visible(app, false);
    }

    fn cancel_timer(&self) {
        if let Some(task) = self.timer.lock().take() {
            task.abort();
        }
    }
}

fn show_or_recreate_main_window(
    app: &AppHandle,
    cfg: &ConfigStore,
    lightweight: LightweightManager,
) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        return;
    }

    let app = app.clone();
    let cfg = cfg.clone();
    std::thread::spawn(move || {
        let main_config = app
            .config()
            .app
            .windows
            .iter()
            .find(|window| window.label == "main");
        let result = if let Some(config) = main_config {
            WebviewWindowBuilder::from_config(&app, config).and_then(|builder| builder.build())
        } else {
            WebviewWindowBuilder::new(&app, "main", WebviewUrl::App("index.html".into()))
                .title("提肛了吗")
                .inner_size(1080.0, 720.0)
                .min_inner_size(720.0, 480.0)
                .resizable(true)
                .center()
                .visible(false)
                .build()
        };

        match result {
            Ok(window) => {
                crate::attach_main_window_events(&app, &window, cfg, lightweight);
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            Err(err) => {
                log::warn!("重建主窗口失败：{err:#}");
            }
        }
    });
}

fn set_tray_visible(app: &AppHandle, visible: bool) {
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_visible(visible);
    }
}
