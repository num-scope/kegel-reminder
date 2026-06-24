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
