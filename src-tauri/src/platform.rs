#[cfg(target_os = "macos")]
mod macos {
    use core_foundation::runloop::{kCFRunLoopCommonModes, kCFRunLoopDefaultMode, CFRunLoop};
    use core_graphics::event::{
        CGEventTap, CGEventTapLocation, CGEventTapOptions, CGEventTapPlacement, CGEventType,
        CallbackResult,
    };
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSApplicationActivationPolicy, NSApplicationPresentationOptions, NSCursor,
        NSWindow, NSWindowCollectionBehavior,
    };
    use std::{
        sync::{mpsc, Mutex},
        thread,
        time::Duration,
    };
    use tauri::{AppHandle, WebviewWindow};

    static PREVIOUS_PRESENTATION_OPTIONS: Mutex<Option<usize>> = Mutex::new(None);
    static PREVIOUS_ACTIVATION_POLICY: Mutex<Option<isize>> = Mutex::new(None);
    static INPUT_BLOCKER: Mutex<Option<InputBlocker>> = Mutex::new(None);

    extern "C" {
        fn CGShieldingWindowLevel() -> i32;
    }

    struct InputBlocker {
        stop: mpsc::Sender<()>,
        join: thread::JoinHandle<()>,
    }

    /// 进入提醒覆盖模式，隐藏 Dock、菜单栏和鼠标并禁用系统切换入口
    pub fn begin_overlay_mode(app: &AppHandle, block_input: bool) {
        if block_input {
            start_input_blocker();
        }

        let _ = app.run_on_main_thread(|| {
            let Some(mtm) = MainThreadMarker::new() else {
                return;
            };
            let ns_app = NSApplication::sharedApplication(mtm);
            let previous = ns_app.presentationOptions();
            let previous_policy = ns_app.activationPolicy();

            if let Ok(mut saved) = PREVIOUS_PRESENTATION_OPTIONS.lock() {
                if saved.is_none() {
                    *saved = Some(previous.0);
                }
            }
            if let Ok(mut saved) = PREVIOUS_ACTIVATION_POLICY.lock() {
                if saved.is_none() {
                    *saved = Some(previous_policy.0);
                }
            }

            let _ = ns_app.setActivationPolicy(NSApplicationActivationPolicy::Regular);
            #[allow(deprecated)]
            ns_app.activateIgnoringOtherApps(true);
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

    /// 提升提醒窗口到系统遮罩层级，确保 macOS 菜单栏和全屏空间也被覆盖
    pub fn harden_overlay_window(window: &WebviewWindow, focus: bool, order_front: bool) {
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

            ns_window.setLevel(unsafe { CGShieldingWindowLevel() } as _);
            ns_window.setCollectionBehavior(behavior);
            ns_window.setCanHide(false);
            ns_window.setHidesOnDeactivate(false);
            if order_front {
                ns_window.orderFrontRegardless();
            }
            if order_front && focus {
                ns_window.makeKeyAndOrderFront(None);
            }
        });
    }

    /// 退出覆盖模式，恢复进入覆盖前的系统展示状态
    pub fn end_overlay_mode(app: &AppHandle) {
        stop_input_blocker();
        let previous = PREVIOUS_PRESENTATION_OPTIONS
            .lock()
            .ok()
            .and_then(|mut saved| saved.take());
        let previous_policy = PREVIOUS_ACTIVATION_POLICY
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
            if let Some(policy) = previous_policy {
                let _ = ns_app.setActivationPolicy(NSApplicationActivationPolicy(policy));
            }
            NSCursor::unhide();
        });
    }

    /// 应用启动或退出时强制恢复系统展示状态，避免异常退出残留
    pub fn reset_overlay_mode(app: &AppHandle) {
        stop_input_blocker();
        if let Ok(mut saved) = PREVIOUS_PRESENTATION_OPTIONS.lock() {
            *saved = None;
        }
        if let Ok(mut saved) = PREVIOUS_ACTIVATION_POLICY.lock() {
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

    fn start_input_blocker() {
        let Ok(mut active) = INPUT_BLOCKER.lock() else {
            return;
        };
        if active.is_some() {
            return;
        }

        let (stop, stop_rx) = mpsc::channel::<()>();
        let Ok(join) = thread::Builder::new()
            .name("overlay-input-blocker".into())
            .spawn(move || {
                let Ok(tap) = create_input_blocker_tap() else {
                    log::warn!("macOS input blocker could not start");
                    return;
                };
                let Ok(source) = tap.mach_port().create_runloop_source(0) else {
                    log::warn!("macOS input blocker could not attach run loop source");
                    return;
                };

                let run_loop = CFRunLoop::get_current();
                unsafe {
                    run_loop.add_source(&source, kCFRunLoopCommonModes);
                }
                tap.enable();

                while stop_rx.try_recv().is_err() {
                    tap.enable();
                    CFRunLoop::run_in_mode(
                        unsafe { kCFRunLoopDefaultMode },
                        Duration::from_millis(80),
                        true,
                    );
                }

                unsafe {
                    run_loop.remove_source(&source, kCFRunLoopCommonModes);
                }
            })
        else {
            return;
        };

        *active = Some(InputBlocker { stop, join });
    }

    fn stop_input_blocker() {
        let blocker = INPUT_BLOCKER
            .lock()
            .ok()
            .and_then(|mut active| active.take());
        if let Some(blocker) = blocker {
            let _ = blocker.stop.send(());
            let _ = blocker.join.join();
        }
    }

    fn create_input_blocker_tap() -> Result<CGEventTap<'static>, ()> {
        create_input_blocker_tap_at(CGEventTapLocation::HID)
            .or_else(|_| create_input_blocker_tap_at(CGEventTapLocation::Session))
    }

    fn create_input_blocker_tap_at(
        location: CGEventTapLocation,
    ) -> Result<CGEventTap<'static>, ()> {
        CGEventTap::new(
            location,
            CGEventTapPlacement::HeadInsertEventTap,
            CGEventTapOptions::Default,
            vec![
                CGEventType::LeftMouseDown,
                CGEventType::LeftMouseUp,
                CGEventType::RightMouseDown,
                CGEventType::RightMouseUp,
                CGEventType::MouseMoved,
                CGEventType::LeftMouseDragged,
                CGEventType::RightMouseDragged,
                CGEventType::KeyDown,
                CGEventType::KeyUp,
                CGEventType::FlagsChanged,
                CGEventType::ScrollWheel,
                CGEventType::TabletPointer,
                CGEventType::TabletProximity,
                CGEventType::OtherMouseDown,
                CGEventType::OtherMouseUp,
                CGEventType::OtherMouseDragged,
            ],
            |_proxy, event_type, event| match event_type {
                CGEventType::TapDisabledByTimeout | CGEventType::TapDisabledByUserInput => {
                    CallbackResult::Replace(event.clone())
                }
                _ => CallbackResult::Drop,
            },
        )
    }
}

#[cfg(not(target_os = "macos"))]
#[cfg(target_os = "windows")]
mod windows_platform {
    use std::{
        sync::{mpsc, Mutex},
        thread,
    };
    use tauri::{AppHandle, WebviewWindow};
    use windows::Win32::{
        Foundation::{LPARAM, LRESULT, WPARAM},
        System::Threading::GetCurrentThreadId,
        UI::WindowsAndMessaging::{
            BringWindowToTop, CallNextHookEx, GetMessageW, PostThreadMessageW, SetForegroundWindow,
            SetWindowPos, SetWindowsHookExW, ShowWindow, UnhookWindowsHookEx, HHOOK, HWND_TOPMOST,
            MSG, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_RESTORE,
            WH_KEYBOARD_LL, WH_MOUSE_LL, WM_QUIT,
        },
    };

    static INPUT_BLOCKER: Mutex<Option<InputBlocker>> = Mutex::new(None);

    struct InputBlocker {
        thread_id: u32,
        join: thread::JoinHandle<()>,
    }

    /// Windows 使用低层键鼠钩子吞掉真实提醒期间的系统输入
    pub fn begin_overlay_mode(_app: &AppHandle, block_input: bool) {
        if block_input {
            start_input_blocker();
        }
    }

    /// Windows 恢复低层键鼠钩子
    pub fn end_overlay_mode(_app: &AppHandle) {
        stop_input_blocker();
    }

    /// Windows 强制恢复低层键鼠钩子
    pub fn reset_overlay_mode(_app: &AppHandle) {
        stop_input_blocker();
    }

    /// Windows 平台没有 Dock 图标策略
    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}

    /// 使用 Win32 API 兜底置顶和恢复窗口，避免全屏提醒被普通窗口压住
    pub fn harden_overlay_window(window: &WebviewWindow, focus: bool, show: bool) {
        let Ok(hwnd) = window.hwnd() else {
            return;
        };
        unsafe {
            if show {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let flags = if show || focus {
                SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW
            } else {
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
            };
            let _ = SetWindowPos(hwnd, Some(HWND_TOPMOST), 0, 0, 0, 0, flags);
            if show || focus {
                let _ = BringWindowToTop(hwnd);
            }
            if focus {
                let _ = SetForegroundWindow(hwnd);
            }
        }
    }

    fn start_input_blocker() {
        let Ok(mut active) = INPUT_BLOCKER.lock() else {
            return;
        };
        if active.is_some() {
            return;
        }

        let (thread_id_tx, thread_id_rx) = mpsc::channel::<u32>();
        let Ok(join) = thread::Builder::new()
            .name("overlay-input-blocker".into())
            .spawn(move || unsafe {
                let thread_id = GetCurrentThreadId();
                let _ = thread_id_tx.send(thread_id);

                let keyboard =
                    SetWindowsHookExW(WH_KEYBOARD_LL, Some(block_keyboard_proc), None, 0).ok();
                let mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(block_mouse_proc), None, 0).ok();

                if keyboard.is_none() && mouse.is_none() {
                    log::warn!("Windows input blocker could not start");
                    return;
                }

                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {}

                if let Some(hook) = keyboard {
                    let _ = UnhookWindowsHookEx(hook);
                }
                if let Some(hook) = mouse {
                    let _ = UnhookWindowsHookEx(hook);
                }
            })
        else {
            return;
        };

        let Ok(thread_id) = thread_id_rx.recv() else {
            let _ = join.join();
            return;
        };
        *active = Some(InputBlocker { thread_id, join });
    }

    fn stop_input_blocker() {
        let blocker = INPUT_BLOCKER
            .lock()
            .ok()
            .and_then(|mut active| active.take());
        if let Some(blocker) = blocker {
            unsafe {
                let _ = PostThreadMessageW(blocker.thread_id, WM_QUIT, WPARAM(0), LPARAM(0));
            }
            let _ = blocker.join.join();
        }
    }

    unsafe extern "system" fn block_keyboard_proc(
        code: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if code >= 0 {
            return LRESULT(1);
        }
        unsafe { CallNextHookEx(None::<HHOOK>, code, wparam, lparam) }
    }

    unsafe extern "system" fn block_mouse_proc(
        code: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if code >= 0 {
            return LRESULT(1);
        }
        unsafe { CallNextHookEx(None::<HHOOK>, code, wparam, lparam) }
    }
}

#[cfg(target_os = "linux")]
mod linux_platform {
    use std::{ptr, sync::Mutex};
    use tauri::{AppHandle, WebviewWindow};
    use x11_dl::xlib;

    static INPUT_GRAB: Mutex<Option<X11InputGrab>> = Mutex::new(None);

    struct X11InputGrab {
        xlib: xlib::Xlib,
        display: *mut xlib::Display,
    }

    unsafe impl Send for X11InputGrab {}

    /// Linux 在 X11 下抓取键盘和指针；Wayland 下只能依赖全屏置顶与焦点抢占
    pub fn begin_overlay_mode(_app: &AppHandle, block_input: bool) {
        if block_input {
            start_x11_input_grab();
        }
    }

    /// Linux 恢复 X11 键盘和指针抓取
    pub fn end_overlay_mode(_app: &AppHandle) {
        stop_x11_input_grab();
    }

    /// Linux 强制恢复 X11 键盘和指针抓取
    pub fn reset_overlay_mode(_app: &AppHandle) {
        stop_x11_input_grab();
    }

    /// Linux 平台没有 Dock 图标策略
    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}

    /// Linux 由 Tauri 的全屏、置顶和焦点控制覆盖窗口
    pub fn harden_overlay_window(window: &WebviewWindow, focus: bool, _show: bool) {
        if focus {
            let _ = window.set_focus();
        }
    }

    fn start_x11_input_grab() {
        let Ok(mut active) = INPUT_GRAB.lock() else {
            return;
        };
        if active.is_some() {
            return;
        }

        let Ok(xlib) = xlib::Xlib::open() else {
            return;
        };
        let display = unsafe { (xlib.XOpenDisplay)(ptr::null()) };
        if display.is_null() {
            return;
        }

        let root = unsafe { (xlib.XDefaultRootWindow)(display) };
        let event_mask = (xlib::KeyPressMask
            | xlib::KeyReleaseMask
            | xlib::ButtonPressMask
            | xlib::ButtonReleaseMask
            | xlib::PointerMotionMask
            | xlib::ButtonMotionMask) as u32;
        let keyboard = unsafe {
            (xlib.XGrabKeyboard)(
                display,
                root,
                1,
                xlib::GrabModeAsync,
                xlib::GrabModeAsync,
                xlib::CurrentTime,
            )
        };
        let pointer = unsafe {
            (xlib.XGrabPointer)(
                display,
                root,
                1,
                event_mask,
                xlib::GrabModeAsync,
                xlib::GrabModeAsync,
                0,
                0,
                xlib::CurrentTime,
            )
        };

        if keyboard != xlib::GrabSuccess && pointer != xlib::GrabSuccess {
            unsafe {
                (xlib.XCloseDisplay)(display);
            }
            log::warn!("Linux X11 input grab could not start");
            return;
        }

        unsafe {
            (xlib.XFlush)(display);
        }
        *active = Some(X11InputGrab { xlib, display });
    }

    fn stop_x11_input_grab() {
        let grab = INPUT_GRAB.lock().ok().and_then(|mut active| active.take());
        if let Some(grab) = grab {
            unsafe {
                (grab.xlib.XUngrabPointer)(grab.display, xlib::CurrentTime);
                (grab.xlib.XUngrabKeyboard)(grab.display, xlib::CurrentTime);
                (grab.xlib.XFlush)(grab.display);
                (grab.xlib.XCloseDisplay)(grab.display);
            }
        }
    }
}

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
mod other {
    use tauri::{AppHandle, WebviewWindow};

    /// 非 macOS 平台暂不需要额外覆盖模式
    pub fn begin_overlay_mode(_app: &AppHandle, _block_input: bool) {}

    /// 非 macOS 平台暂不需要恢复覆盖模式
    pub fn end_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台暂不需要重置覆盖模式
    pub fn reset_overlay_mode(_app: &AppHandle) {}

    /// 非 macOS 平台没有 Dock 图标策略
    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}

    /// 非 macOS 平台由 Tauri 的全屏与置顶控制覆盖窗口
    pub fn harden_overlay_window(_window: &WebviewWindow, _focus: bool, _show: bool) {}
}

#[cfg(target_os = "macos")]
pub use macos::*;

#[cfg(target_os = "windows")]
pub use windows_platform::*;

#[cfg(target_os = "linux")]
pub use linux_platform::*;

#[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
pub use other::*;
