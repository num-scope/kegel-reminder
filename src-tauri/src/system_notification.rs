use notify_rust::Urgency;
use tauri::AppHandle;
#[cfg(not(target_os = "macos"))]
use tauri_plugin_notification::NotificationExt;

pub fn send(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let mut notification = notify_rust::Notification::new();
        notification
            .summary(title)
            .body(body)
            .auto_icon()
            .sound_name("default")
            .urgency(Urgency::Normal);
        configure_native_notification(app, &mut notification);
        notification.show().map(|_| ()).map_err(|e| e.to_string())
    }

    #[cfg(not(target_os = "macos"))]
    {
        app.notification()
            .builder()
            .id(1001)
            .title(title)
            .body(body)
            .auto_cancel()
            .show()
            .map_err(|e| e.to_string())
    }
}

pub fn send_with_action<F>(
    app: &AppHandle,
    title: &str,
    body: &str,
    action_id: &str,
    action_label: &str,
    on_action: F,
) -> Result<(), String>
where
    F: FnOnce() + Send + 'static,
{
    let mut notification = notify_rust::Notification::new();
    notification
        .summary(title)
        .body(body)
        .auto_icon()
        .sound_name("default")
        .urgency(Urgency::Normal)
        .action(action_id, action_label);
    configure_native_notification(app, &mut notification);

    let handle = notification.show().map_err(|e| e.to_string())?;
    let action_id = action_id.to_string();
    std::thread::Builder::new()
        .name("notification-action-listener".into())
        .spawn(move || {
            handle.wait_for_action(move |action| {
                if action == action_id {
                    on_action();
                }
            });
        })
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn configure_native_notification(app: &AppHandle, _notification: &mut notify_rust::Notification) {
    #[cfg(target_os = "macos")]
    {
        let app_id = macos_notification_app_id(app);
        log::info!("macOS 系统通知绑定应用标识：{app_id}");
        if let Err(e) = notify_rust::set_application(app_id) {
            log::debug!("设置 macOS 通知应用标识失败：{e}");
        }
    }

    #[cfg(target_os = "windows")]
    {
        _notification.app_id(&app.config().identifier);
    }
}

#[cfg(target_os = "macos")]
fn macos_notification_app_id(app: &AppHandle) -> &str {
    app.config().identifier.as_str()
}
