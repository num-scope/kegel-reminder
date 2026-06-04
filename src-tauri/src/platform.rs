#[cfg(target_os = "macos")]
mod macos {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSApplicationActivationPolicy, NSApplicationPresentationOptions, NSCursor,
    };
    use std::sync::Mutex;
    use tauri::AppHandle;

    static PREVIOUS_PRESENTATION_OPTIONS: Mutex<Option<usize>> = Mutex::new(None);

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

    pub fn begin_overlay_mode(_app: &AppHandle) {}

    pub fn end_overlay_mode(_app: &AppHandle) {}

    pub fn reset_overlay_mode(_app: &AppHandle) {}

    pub fn set_dock_icon_visible(_app: &AppHandle, _visible: bool) {}
}

#[cfg(target_os = "macos")]
pub use macos::*;

#[cfg(not(target_os = "macos"))]
pub use other::*;
