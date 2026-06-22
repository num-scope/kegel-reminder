use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

pub fn send(app: &AppHandle, title: &str, body: &str) -> Result<(), String> {
    app.notification()
        .builder()
        .id(1001)
        .title(title)
        .body(body)
        .auto_cancel()
        .show()
        .map_err(|e| e.to_string())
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
    let _ = action_id;
    let _ = action_label;
    let _ = on_action;

    send(app, title, body)
}
