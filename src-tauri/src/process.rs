use serde::Serialize;
#[cfg(any(target_os = "windows", target_os = "linux"))]
use std::collections::BTreeMap;
use std::collections::BTreeSet;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RunningApp {
    pub name: String,
    pub process_name: String,
}

const SMART_DND_APP_HINTS: &[(&str, &str)] = &[
    ("zoom", "Zoom"),
    ("zoom.us", "Zoom"),
    ("腾讯会议", "腾讯会议"),
    ("wemeet", "腾讯会议"),
    ("voovmeeting", "腾讯会议"),
    ("飞书会议", "飞书会议"),
    ("wwmapp", "企业微信会议"),
    ("dingmeeting", "钉钉会议"),
    ("keynote", "Keynote"),
    ("powerpoint", "PowerPoint"),
    ("powerpnt", "PowerPoint"),
    ("obs", "OBS"),
    ("quicktime player", "QuickTime Player"),
    ("quicktime", "QuickTime Player"),
];

/// 判断白名单进程是否正在运行，命中后跳过本轮提醒
pub fn should_skip(whitelist: &[String]) -> bool {
    if whitelist.is_empty() {
        return false;
    }

    let running = list_running_processes();
    if running.is_empty() {
        log::warn!("白名单检查失败：未读取到运行中进程");
        return false;
    }

    for item in whitelist {
        let whitelist_name = normalize_name(item);
        if whitelist_name.is_empty() {
            continue;
        }
        if let Some(process_name) = running
            .iter()
            .find(|process_name| *process_name == &whitelist_name)
        {
            log::info!("白名单命中，运行中进程：{process_name}");
            return true;
        }
    }

    log::debug!("白名单未命中，运行中进程数量：{}", running.len());
    false
}

/// 判断是否命中智能勿扰，命中时返回用于日志的原因
pub fn smart_dnd_reason() -> Option<String> {
    if let Some(reason) = display_casting_reason() {
        return Some(reason.into());
    }

    if let Ok(active) = active_win_pos_rs::get_active_window() {
        let active_name = normalize_name(&active.app_name);
        let active_file = active
            .process_path
            .file_name()
            .map(|name| normalize_name(&name.to_string_lossy()))
            .unwrap_or_default();
        if let Some(hint) =
            matches_smart_dnd_app(&active_name).or_else(|| matches_smart_dnd_app(&active_file))
        {
            return Some(format!("前台应用：{hint}"));
        }
    }

    None
}

#[cfg(target_os = "macos")]
fn display_casting_reason() -> Option<&'static str> {
    use core_graphics::display::CGDisplay;

    let displays = CGDisplay::active_displays().ok()?;
    let is_mirroring = displays.into_iter().any(|id| {
        let display = CGDisplay::new(id);
        display.is_in_mirror_set() || display.mirrors_display() != 0
    });
    is_mirroring.then_some("投屏中")
}

#[cfg(not(target_os = "macos"))]
fn display_casting_reason() -> Option<&'static str> {
    None
}

/// 枚举当前运行的进程名（小写、去重、排序），供白名单挑选和触发前判断使用
pub fn list_running_processes() -> Vec<String> {
    let mut system = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::everything()),
    );
    system.refresh_processes(ProcessesToUpdate::All, true);
    let mut names: Vec<String> = system
        .processes()
        .values()
        .map(|p| normalize_name(&p.name().to_string_lossy()))
        .filter(|n| !n.is_empty())
        .collect();
    names.sort();
    names.dedup();
    names
}

/// 枚举当前正在运行的用户应用，供设置页白名单选择使用
pub fn list_running_apps() -> Vec<RunningApp> {
    normalize_apps(platform_running_apps())
}

fn normalize_name(value: &str) -> String {
    value.trim().to_lowercase()
}

#[cfg(any(target_os = "windows", target_os = "linux"))]
fn process_name_by_pid() -> BTreeMap<u32, String> {
    let mut system = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::everything()),
    );
    system.refresh_processes(ProcessesToUpdate::All, true);
    system
        .processes()
        .iter()
        .map(|(pid, process)| {
            (
                pid.as_u32(),
                normalize_name(&process.name().to_string_lossy()),
            )
        })
        .filter(|(_, name)| !name.is_empty())
        .collect()
}

fn normalize_apps(apps: Vec<RunningApp>) -> Vec<RunningApp> {
    let mut seen = BTreeSet::new();
    let mut normalized = apps
        .into_iter()
        .filter_map(|app| {
            let process_name = normalize_name(&app.process_name);
            if process_name.is_empty() || !seen.insert(process_name.clone()) {
                return None;
            }

            let name = app.name.trim();
            let name = if name.is_empty() {
                process_name.clone()
            } else {
                name.to_string()
            };

            Some(RunningApp { name, process_name })
        })
        .collect::<Vec<_>>();
    normalized.sort_by(|a, b| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then_with(|| a.process_name.cmp(&b.process_name))
    });
    normalized
}

#[cfg(target_os = "macos")]
fn platform_running_apps() -> Vec<RunningApp> {
    use objc2_app_kit::{NSApplicationActivationPolicy, NSWorkspace};
    use std::path::Path;

    let workspace = NSWorkspace::sharedWorkspace();
    let applications = workspace.runningApplications();
    let mut apps = Vec::new();

    for index in 0..applications.count() {
        let application = applications.objectAtIndex(index);
        let policy = application.activationPolicy();
        if policy != NSApplicationActivationPolicy::Regular
            && policy != NSApplicationActivationPolicy::Accessory
        {
            continue;
        }

        let name = application
            .localizedName()
            .map(|value| value.to_string())
            .unwrap_or_default();
        let process_name = application
            .executableURL()
            .and_then(|url| url.path())
            .and_then(|path| {
                let path = path.to_string();
                Path::new(&path)
                    .file_name()
                    .map(|name| name.to_string_lossy().to_string())
            })
            .unwrap_or_else(|| name.clone());

        apps.push(RunningApp { name, process_name });
    }

    apps
}

#[cfg(target_os = "windows")]
fn platform_running_apps() -> Vec<RunningApp> {
    use windows::Win32::{
        Foundation::{HWND, LPARAM},
        UI::WindowsAndMessaging::{
            EnumWindows, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
            IsWindowVisible,
        },
    };

    struct EnumState {
        process_names: BTreeMap<u32, String>,
        apps: Vec<RunningApp>,
    }

    unsafe extern "system" fn enum_window(hwnd: HWND, lparam: LPARAM) -> windows::core::BOOL {
        let state = unsafe { &mut *(lparam.0 as *mut EnumState) };
        if !unsafe { IsWindowVisible(hwnd) }.as_bool() {
            return true.into();
        }

        let title_len = unsafe { GetWindowTextLengthW(hwnd) };
        if title_len <= 0 {
            return true.into();
        }

        let mut pid = 0;
        unsafe {
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
        }
        let Some(process_name) = state.process_names.get(&pid).cloned() else {
            return true.into();
        };

        let mut title = vec![0; title_len as usize + 1];
        let copied = unsafe { GetWindowTextW(hwnd, &mut title) };
        let name = String::from_utf16_lossy(&title[..copied.max(0) as usize])
            .trim()
            .to_string();

        state.apps.push(RunningApp { name, process_name });
        true.into()
    }

    let mut state = EnumState {
        process_names: process_name_by_pid(),
        apps: Vec::new(),
    };
    let state_ptr = &mut state as *mut EnumState;
    let _ = unsafe { EnumWindows(Some(enum_window), LPARAM(state_ptr as isize)) };
    state.apps
}

#[cfg(target_os = "linux")]
fn platform_running_apps() -> Vec<RunningApp> {
    use std::process::Command;

    let Ok(output) = Command::new("wmctrl").arg("-lp").output() else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }

    let process_names = process_name_by_pid();
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            parts.next()?;
            parts.next()?;
            let pid = parts.next()?.parse::<u32>().ok()?;
            parts.next()?;
            let process_name = process_names.get(&pid)?.clone();
            Some(RunningApp {
                name: process_name.clone(),
                process_name,
            })
        })
        .collect()
}

fn matches_smart_dnd_app(value: &str) -> Option<&'static str> {
    if value.is_empty() {
        return None;
    }
    let compact_value = compact_name(value);
    SMART_DND_APP_HINTS
        .iter()
        .copied()
        .find_map(|(pattern, label)| {
            let pattern = normalize_name(pattern);
            let compact_pattern = compact_name(&pattern);
            if value == pattern
                || value.contains(&pattern)
                || (!compact_pattern.is_empty() && compact_value.contains(&compact_pattern))
            {
                Some(label)
            } else {
                None
            }
        })
}

fn compact_name(value: &str) -> String {
    value
        .chars()
        .filter(|c| c.is_alphanumeric() || is_cjk(*c))
        .collect()
}

fn is_cjk(c: char) -> bool {
    matches!(
        c,
        '\u{4e00}'..='\u{9fff}' | '\u{3400}'..='\u{4dbf}' | '\u{f900}'..='\u{faff}'
    )
}
