#[cfg(target_os = "macos")]
mod macos {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSApplicationActivationPolicy, NSApplicationPresentationOptions, NSCursor,
        NSScreenSaverWindowLevel, NSWindow, NSWindowCollectionBehavior,
    };
    use std::sync::Mutex;
    use tauri::{AppHandle, WebviewWindow};

    static PREVIOUS_PRESENTATION_OPTIONS: Mutex<Option<usize>> = Mutex::new(None);

    /// 进入提醒覆盖模式，隐藏 Dock、菜单栏和鼠标并禁用系统切换入口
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
                | NSApplicationPresentationOptions::DisableAppleMenu
                | NSApplicationPresentationOptions::DisableProcessSwitching
                | NSApplicationPresentationOptions::DisableForceQuit
                | NSApplicationPresentationOptions::DisableSessionTermination
                | NSApplicationPresentationOptions::DisableHideApplication
                | NSApplicationPresentationOptions::DisableMenuBarTransparency
                | NSApplicationPresentationOptions::DisableCursorLocationAssistance;
            ns_app.setPresentationOptions(options);
            NSCursor::hide();
        });
    }

    /// 提升提醒窗口到屏保层级，确保 macOS 菜单栏和全屏空间也被覆盖
    pub fn harden_overlay_window(window: &WebviewWindow) {
        let window = window.clone();
        let _ = window.clone().run_on_main_thread(move || {
            let Ok(ptr) = window.ns_window() else {
                return;
            };
            let Some(ns_window) = (unsafe { (ptr as *mut NSWindow).as_ref() }) else {
                return;
            };

            let behavior = NSWindowCollectionBehavior::CanJoinAllSpaces
                | NSWindowCollectionBehavior::Stationary
                | NSWindowCollectionBehavior::IgnoresCycle
                | NSWindowCollectionBehavior::FullScreenAuxiliary;

            ns_window.setLevel(NSScreenSaverWindowLevel);
            ns_window.setCollectionBehavior(behavior);
            ns_window.setCanHide(false);
            ns_window.setHidesOnDeactivate(false);
            ns_window.orderFrontRegardless();
            ns_window.makeKeyAndOrderFront(None);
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
#[cfg(target_os = "windows")]
mod windows_platform {
    use tauri::{AppHandle, WebviewWindow};
    use windows::Win32::UI::WindowsAndMessaging::{
        BringWindowToTop, SetForegroundWindow, SetWindowPos, ShowWindow, HWND_TOPMOST, SWP_NOMOVE,
        SWP_NOSIZE, SWP_SHOWWINDOW, SW_RESTORE,
    };

    /// Windows 平台暂不需要额外应用级覆盖模式
    pub fn begin_overlay_mode(_app: &AppHandle) {}

    /// Windows 平台暂不需要恢复应用级覆盖模式
    pub fn end_overlay_mode(_app: &AppHandle) {}

    /// Windows 平台暂不需要重置应用级覆盖模式
    pub fn reset_overlay_mode(_app: &AppHandle) {}

    /// Windows 平台没有 Dock 图标策略
    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}

    /// 使用 Win32 API 兜底置顶和恢复窗口，避免全屏提醒被普通窗口压住
    pub fn harden_overlay_window(window: &WebviewWindow) {
        let Ok(hwnd) = window.hwnd() else {
            return;
        };
        unsafe {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            );
            let _ = BringWindowToTop(hwnd);
            let _ = SetForegroundWindow(hwnd);
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
mod other {
    use tauri::{AppHandle, WebviewWindow};

    /// 非 macOS 平台暂不需要额外覆盖模式
    pub fn begin_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台暂不需要恢复覆盖模式
    pub fn end_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台暂不需要重置覆盖模式
    pub fn reset_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台没有 Dock 图标策略
    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}

    /// 非 macOS 平台由 Tauri 的全屏与置顶控制覆盖窗口
    pub fn harden_overlay_window(_window: &WebviewWindow) {}
}

#[cfg(target_os = "macos")]
pub use macos::*;

#[cfg(target_os = "windows")]
pub use windows_platform::*;

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
pub use other::*;
