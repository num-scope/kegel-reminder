use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};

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

fn normalize_name(value: &str) -> String {
    value.trim().to_lowercase()
}
