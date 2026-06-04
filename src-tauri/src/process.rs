use active_win_pos_rs::get_active_window;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};

/// 返回当前前台窗口的小写名称候选：可执行文件名（含扩展名）、去扩展名的 stem、应用名
/// 失败或 Wayland 等不支持的场景返回 None
pub fn active_process_names() -> Option<Vec<String>> {
    let win = get_active_window().ok()?;
    let mut names = Vec::new();

    // 可执行文件名，例如 cs2.exe / chrome
    if let Some(file_name) = win.process_path.file_name().and_then(|s| s.to_str()) {
        let lower = file_name.to_lowercase();
        if !lower.is_empty() {
            names.push(lower);
        }
    }
    // 去扩展名的 stem，例如 cs2
    if let Some(stem) = win.process_path.file_stem().and_then(|s| s.to_str()) {
        let lower = stem.to_lowercase();
        if !lower.is_empty() && !names.contains(&lower) {
            names.push(lower);
        }
    }
    // 应用名，macOS 上常见如 "google chrome"
    let app = win.app_name.trim().to_lowercase();
    if !app.is_empty() && !names.contains(&app) {
        names.push(app);
    }

    if names.is_empty() {
        None
    } else {
        Some(names)
    }
}

/// 判断当前前台进程是否命中白名单，白名单进程名为小写，可含扩展名也可不含
pub fn should_skip(whitelist: &[String]) -> bool {
    if whitelist.is_empty() {
        return false;
    }
    let Some(names) = active_process_names() else {
        return false;
    };
    whitelist.iter().any(|w| {
        let w = w.trim().to_lowercase();
        names.iter().any(|n| n == &w)
    })
}

/// 枚举当前运行的进程名（小写、去重、排序），供白名单挑选
pub fn list_running_processes() -> Vec<String> {
    let mut system = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::everything()),
    );
    system.refresh_processes(ProcessesToUpdate::All, true);
    let mut names: Vec<String> = system
        .processes()
        .values()
        .map(|p| p.name().to_string_lossy().to_lowercase())
        .filter(|n| !n.is_empty())
        .collect();
    names.sort();
    names.dedup();
    names
}
