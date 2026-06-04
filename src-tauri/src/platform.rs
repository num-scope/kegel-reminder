#[cfg(target_os = "macos")]
mod macos {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSApplicationActivationPolicy, NSApplicationPresentationOptions, NSCursor,
    };
    use std::sync::Mutex;
    use tauri::AppHandle;

    static PREVIOUS_PRESENTATION_OPTIONS: Mutex<Option<usize>> = Mutex::new(None);

    /// 进入提醒覆盖模式，隐藏 Dock、菜单栏和鼠标并禁用进程切换
    pub fn begin_overlay_mode(app: &AppHandle) {
        let _ = app.run_on_main_thread(|| {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            let ns_app = NSApplication::sharedApplication(mtm);
            let previous = ns_app.presentationOptions();

            if let Ok(mut saved) = PREVIOUS_PRESENTATION_OPTIONS.lock() {
                if saved.is_none() {
                    *saved = Some(previous.0);
                }
            }

            let options = NSApplicationPresentationOptions::HideDock
                | NSApplicationPresentationOptions::HideMenuBar
                | NSApplicationPresentationOptions::DisableProcessSwitching;
            ns_app.setPresentationOptions(options);
            NSCursor::hide();
        });
    }

    /// 退出覆盖模式，恢复进入覆盖前的系统展示状态
    pub fn end_overlay_mode(app: &AppHandle) {
        let previous = PREVIOUS_PRESENTATION_OPTIONS
            .lock()
            .ok()
            .and_then(|mut saved| saved.take());

        let _ = app.run_on_main_thread(move || {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            let ns_app = NSApplication::sharedApplication(mtm);
            if let Some(options) = previous {
                ns_app.setPresentationOptions(NSApplicationPresentationOptions(options));
            } else {
                ns_app.setPresentationOptions(NSApplicationPresentationOptions::Default);
            }
            NSCursor::unhide();
        });
    }

    /// 应用启动或退出时强制恢复系统展示状态，避免异常退出残留
    pub fn reset_overlay_mode(app: &AppHandle) {
        if let Ok(mut saved) = PREVIOUS_PRESENTATION_OPTIONS.lock() {
            *saved = None;
        }

        let _ = app.run_on_main_thread(|| {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            let ns_app = NSApplication::sharedApplication(mtm);
            ns_app.setPresentationOptions(NSApplicationPresentationOptions::Default);
            NSCursor::unhide();
        });
    }

    /// 控制 macOS Dock 图标是否可见，主窗口显示时会恢复
    pub fn set_dock_icon_visible(app: &AppHandle, visible: bool) {
        let _ = app.run_on_main_thread(move || {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            let ns_app = NSApplication::sharedApplication(mtm);
            let policy = if visible {
                NSApplicationActivationPolicy::Regular
            } else {
                NSApplicationActivationPolicy::Accessory
            };
            let _ = ns_app.setActivationPolicy(policy);
            if visible {
                ns_app.activate();
            }
        });
    }
}

#[cfg(not(target_os = "macos"))]
mod other {
    use tauri::AppHandle;

    /// 非 macOS 平台暂不需要额外覆盖模式
    pub fn begin_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台暂不需要恢复覆盖模式
    pub fn end_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台暂不需要重置覆盖模式
    pub fn reset_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台没有 Dock 图标策略
    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}
}

#[cfg(target_os = "macos")]
pub use macos::*;

#[cfg(not(target_os = "macos"))]
pub use other::*;
