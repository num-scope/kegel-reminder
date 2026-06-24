use crate::{config::AppConfig, license::LicenseStore, platform, stats::StatsStore};
use anyhow::Result;
use parking_lot::Mutex;
use serde::Serialize;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct OverlayPayload {
    pub message: String,
    pub message_size: String,
    pub countdown_style: String,
    pub progress_size: String,
    pub text_color: String,
    pub background: crate::config::Background,
    pub screensaver_image_fit: String,
    pub hold_secs: u32,
    pub preview: bool,
}

#[derive(Default, Clone)]
pub struct OverlayManager {
    inner: Arc<Mutex<Inner>>,
}

#[derive(Default)]
struct Inner {
    /// 当前活跃的 overlay 窗口 label空表示无活跃 overlay
    labels: Vec<String>,
    /// 已收到前端 ready 回调的 overlay 窗口 label
    ready_labels: Vec<String>,
    /// 当前覆盖窗口 payload，供前端错过事件时主动拉取
    payload: Option<OverlayPayload>,
    /// 自增序列号，避免 label 复用导致的潜在冲突
    seq: u64,
}

impl OverlayManager {
    /// 创建覆盖窗口管理器，内部状态用于跨命令共享当前覆盖窗口
    pub fn new() -> Self {
        Self::default()
    }

    /// 判断当前是否已有覆盖窗口，避免重复打开
    pub fn is_active(&self) -> bool {
        !self.inner.lock().labels.is_empty()
    }

    /// 返回当前提醒 payload，供前端错过事件时主动拉取
    pub fn current_payload(&self) -> Option<OverlayPayload> {
        self.inner.lock().payload.clone()
    }

    /// 前端内容准备好后再显示对应覆盖窗口，避免先露出黑屏
    pub fn show_ready(&self, app: &AppHandle, label: &str) {
        let should_focus = {
            let mut g = self.inner.lock();
            if !g.labels.iter().any(|item| item.as_str() == label) {
                return;
            }
            if !g.ready_labels.iter().any(|item| item.as_str() == label) {
                g.ready_labels.push(label.to_string());
            }
            g.labels.first().is_some_and(|item| item.as_str() == label)
        };
        if let Some(w) = app.get_webview_window(label) {
            pin_overlay_window(&w, true, false, should_focus);
        }
    }

    /// 前端 ready 回调异常时强制显示窗口，避免用户完全看不到提醒
    fn force_show_pending(&self, app: &AppHandle, expected_labels: &[String]) {
        let (labels, ready_labels) = {
            let g = self.inner.lock();
            if g.labels != expected_labels {
                return;
            }
            (g.labels.clone(), g.ready_labels.clone())
        };

        for (idx, label) in labels.iter().enumerate() {
            if ready_labels.iter().any(|item| item == label) {
                continue;
            }
            if let Some(w) = app.get_webview_window(label) {
                pin_overlay_window(&w, true, false, idx == 0);
            }
        }
    }

    /// 强制所有覆盖窗口保持全屏、顶层和焦点，避免 Windows 等平台被快捷键切出
    pub fn enforce_focus(&self, app: &AppHandle) {
        let labels = self.inner.lock().labels.clone();
        for (idx, label) in labels.iter().enumerate() {
            if let Some(w) = app.get_webview_window(&label) {
                let should_focus = idx == 0 && !w.is_focused().unwrap_or(false);
                pin_overlay_window(&w, false, false, should_focus);
            }
        }
    }

    /// 在所有显示器上打开全屏覆盖窗口，并广播提醒 payload
    pub async fn show(
        &self,
        app: &AppHandle,
        cfg: &AppConfig,
        preview: bool,
        completion_stats: Option<(LicenseStore, StatsStore)>,
    ) -> Result<()> {
        if self.is_active() {
            return Ok(());
        }
        platform::begin_overlay_mode(app, !preview);
        let monitors = app.available_monitors().unwrap_or_default();
        let monitors = if monitors.is_empty() {
            match app.primary_monitor() {
                Ok(Some(m)) => vec![m],
                _ => vec![],
            }
        } else {
            monitors
        };

        let seq = {
            let mut g = self.inner.lock();
            g.seq += 1;
            g.seq
        };

        let mut labels = Vec::with_capacity(monitors.len().max(1));
        if monitors.is_empty() {
            // 没有显示器信息时退化为单窗口
            let label = format!("overlay-{}-fallback", seq);
            if let Err(e) = build_overlay(app, &label, None) {
                platform::end_overlay_mode(app);
                return Err(e);
            }
            labels.push(label);
        } else {
            for (idx, m) in monitors.iter().enumerate() {
                let label = format!("overlay-{}-{}", seq, idx);
                if let Err(e) = build_overlay(app, &label, Some(m)) {
                    for label in labels {
                        if let Some(w) = app.get_webview_window(&label) {
                            let _ = w.destroy();
                        }
                    }
                    platform::end_overlay_mode(app);
                    return Err(e);
                }
                labels.push(label);
            }
        }

        let payload = OverlayPayload {
            message: cfg.message.clone(),
            message_size: cfg.message_size.clone(),
            countdown_style: cfg.countdown_style.clone(),
            progress_size: cfg.progress_size.clone(),
            text_color: cfg.text_color.clone(),
            background: cfg.background.clone(),
            screensaver_image_fit: cfg.screensaver_image_fit.clone(),
            hold_secs: cfg.hold_secs,
            preview,
        };

        {
            let mut g = self.inner.lock();
            g.labels = labels.clone();
            g.ready_labels.clear();
            g.payload = Some(payload.clone());
        }

        // 给前端少许时间挂载监听器再广播；前端也会主动拉取 payload 兜底
        let app2 = app.clone();
        let payload2 = payload.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(120)).await;
            let _ = app2.emit("overlay:show", payload2);
        });

        let app_show = app.clone();
        let show_manager = self.clone();
        let expected_labels = labels.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(900)).await;
            show_manager.force_show_pending(&app_show, &expected_labels);
        });

        if !preview {
            let app_focus = app.clone();
            let focus_manager = self.clone();
            tauri::async_runtime::spawn(async move {
                while focus_manager.is_active() {
                    focus_manager.enforce_focus(&app_focus);
                    tokio::time::sleep(std::time::Duration::from_millis(120)).await;
                }
            });

            // Windows WebView 定时器偶尔会慢于后端兜底，兜底路径也要记录完成统计
            let app3 = app.clone();
            let me = self.clone();
            let hold = cfg.hold_secs as u64;
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(hold + 5)).await;
                if let Some((license, stats_store)) = completion_stats {
                    let still_active = me.current_payload().is_some_and(|payload| !payload.preview);
                    if still_active && license.is_entitled() {
                        if let Ok(stats) = stats_store.record_completed() {
                            let _ = app3.emit("stats:changed", stats);
                        }
                    }
                }
                me.close_all(&app3);
            });
        }

        Ok(())
    }

    /// 关闭所有覆盖窗口，并恢复平台级覆盖模式
    pub fn close_all(&self, app: &AppHandle) {
        let labels = {
            let mut g = self.inner.lock();
            g.payload = None;
            g.ready_labels.clear();
            std::mem::take(&mut g.labels)
        };
        if labels.is_empty() {
            return;
        }
        platform::end_overlay_mode(app);
        for label in labels {
            if let Some(w) = app.get_webview_window(&label) {
                let _ = w.set_cursor_grab(false);
                let _ = w.set_cursor_visible(true);
                let _ = w.set_ignore_cursor_events(false);
                let _ = w.set_always_on_top(false);
                // 用 destroy 而不是 close，绕过我们注册的 CloseRequested 拦截
                let _ = w.destroy();
            }
        }
    }
}

/// 构建单个显示器上的覆盖窗口，显示前设置全屏与关闭拦截
fn build_overlay(app: &AppHandle, label: &str, monitor: Option<&tauri::Monitor>) -> Result<()> {
    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::App("index.html".into()))
        .title("肛了么")
        .decorations(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .closable(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .focused(false)
        .visible(false);

    if let Some(m) = monitor {
        let pos = m.position();
        let size = m.size();
        let scale = m.scale_factor();
        builder = builder
            .inner_size(size.width as f64 / scale, size.height as f64 / scale)
            .position(pos.x as f64 / scale, pos.y as f64 / scale);
    }

    let window = builder.build()?;
    pin_overlay_window(&window, false, monitor.is_none(), false);

    // 用户尝试通过系统快捷键关闭或切出时拦截；destroy() 不走此路径
    let app_handle = app.clone();
    let label_owned = label.to_string();
    window.on_window_event(move |event| match event {
        tauri::WindowEvent::CloseRequested { api, .. } => {
            api.prevent_close();
        }
        tauri::WindowEvent::Focused(false) => {
            let app_handle = app_handle.clone();
            let label = label_owned.clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_millis(20)).await;
                if let Some(w) = app_handle.get_webview_window(&label) {
                    pin_overlay_window(&w, false, false, false);
                }
            });
        }
        _ => {}
    });

    Ok(())
}

/// 将覆盖窗口固定到最前，并在 macOS 上使用系统遮罩层级覆盖菜单栏
fn pin_overlay_window(
    window: &WebviewWindow,
    show: bool,
    macos_allow_native_fullscreen: bool,
    focus: bool,
) {
    if show {
        let _ = window.show();
        let _ = window.unminimize();
    }
    let _ = window.set_always_on_top(true);
    if !cfg!(target_os = "macos") || macos_allow_native_fullscreen {
        let _ = window.set_fullscreen(true);
    }
    platform::harden_overlay_window(window, focus, show);
    let _ = window.set_ignore_cursor_events(false);
    let _ = window.set_cursor_visible(false);
    let _ = window.set_cursor_grab(true);
    if focus {
        let _ = window.set_focus();
    }
}
