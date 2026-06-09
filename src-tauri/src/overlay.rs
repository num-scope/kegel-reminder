use crate::{config::AppConfig, platform};
use anyhow::Result;
use parking_lot::Mutex;
use serde::Serialize;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct OverlayPayload {
    pub message: String,
    pub message_size: String,
    pub countdown_style: String,
    pub progress_size: String,
    pub text_color: String,
    pub background: crate::config::Background,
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
        let exists = self
            .inner
            .lock()
            .labels
            .iter()
            .any(|item| item.as_str() == label);
        if exists {
            if let Some(w) = app.get_webview_window(label) {
                let _ = w.show();
                let _ = w.set_focus();
            }
        }
    }

    /// 在所有显示器上打开全屏覆盖窗口，并广播提醒 payload
    pub async fn show(&self, app: &AppHandle, cfg: &AppConfig, preview: bool) -> Result<()> {
        if self.is_active() {
            return Ok(());
        }
        platform::begin_overlay_mode(app);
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
            hold_secs: cfg.hold_secs,
            preview,
        };

        {
            let mut g = self.inner.lock();
            g.labels = labels.clone();
            g.payload = Some(payload.clone());
        }

        // 给前端少许时间挂载监听器再广播；前端也会主动拉取 payload 兜底
        let app2 = app.clone();
        let payload2 = payload.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(120)).await;
            let _ = app2.emit("overlay:show", payload2);
        });

        if !preview {
            // 计时结束后兜底关闭：前端正常时会在倒计时归零时主动 overlay_finished
            // 这里多给 2s 容错，防止前端异常导致窗口无法关闭
            let app3 = app.clone();
            let me = self.clone();
            let hold = cfg.hold_secs as u64;
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(std::time::Duration::from_secs(hold + 2)).await;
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
            std::mem::take(&mut g.labels)
        };
        if labels.is_empty() {
            return;
        }
        platform::end_overlay_mode(app);
        for label in labels {
            if let Some(w) = app.get_webview_window(&label) {
                // 用 destroy 而不是 close，绕过我们注册的 CloseRequested 拦截
                let _ = w.destroy();
            }
        }
    }
}

/// 构建单个显示器上的覆盖窗口，显示前设置全屏与关闭拦截
fn build_overlay(app: &AppHandle, label: &str, monitor: Option<&tauri::Monitor>) -> Result<()> {
    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::default())
        .title("提肛了吗")
        .decorations(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .closable(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .focused(true)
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
    let _ = window.set_fullscreen(true);

    // 用户尝试通过系统快捷键关闭时拦截；destroy() 不走此路径
    window.on_window_event(|event| {
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            api.prevent_close();
        }
    });

    Ok(())
}
