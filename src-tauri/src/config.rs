use anyhow::{Context, Result};
use chrono::{Datelike, Local, Timelike, Weekday};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Background {
    pub kind: String,
    pub value: String,
}

impl Default for Background {
    fn default() -> Self {
        Self {
            kind: "color".into(),
            value: "rgba(0,0,0,0.85)".into(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub interval_secs: u64,
    pub hold_secs: u32,
    pub message: String,
    pub message_size: String,
    pub countdown_style: String,
    pub progress_size: String,
    pub text_color: String,
    pub background: Background,
    pub custom_screensaver_image: String,
    pub screensaver_image_fit: String,
    pub skip_processes: Vec<String>,
    pub smart_dnd_enabled: bool,
    pub pre_notify_minutes: u8,
    pub end_of_day_skip_minutes: u8,
    pub autostart: bool,
    pub auto_update_enabled: bool,
    pub lightweight_mode_enabled: bool,
    pub hide_dock_icon_on_close: bool,
    pub paused: bool,
    /// 主题配色：light | dark | system
    pub theme: String,
    pub working_hours_enabled: bool,
    pub work_start_minute: u16,
    pub work_end_minute: u16,
    pub work_days: [bool; 7],
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            interval_secs: 30 * 60,
            hold_secs: 60,
            message: "提肛时间到".into(),
            message_size: "normal".into(),
            countdown_style: "classic".into(),
            progress_size: "normal".into(),
            text_color: "#ffffff".into(),
            background: Background::default(),
            custom_screensaver_image: String::new(),
            screensaver_image_fit: "cover".into(),
            skip_processes: vec![],
            smart_dnd_enabled: false,
            pre_notify_minutes: 3,
            end_of_day_skip_minutes: 0,
            autostart: false,
            auto_update_enabled: true,
            lightweight_mode_enabled: false,
            hide_dock_icon_on_close: false,
            paused: false,
            theme: "system".into(),
            working_hours_enabled: false,
            work_start_minute: 9 * 60,
            work_end_minute: 18 * 60,
            work_days: [true, true, true, true, true, false, false],
        }
    }
}

impl AppConfig {
    pub const INTERVAL_MIN_SECS: u64 = 30 * 60;
    pub const INTERVAL_MAX_SECS: u64 = 2 * 60 * 60;
    pub const HOLD_MIN_SECS: u32 = 30;
    pub const HOLD_MAX_SECS: u32 = 300;
    pub const PRE_NOTIFY_MAX_MINUTES: u8 = 10;
    pub const END_OF_DAY_SKIP_MAX_MINUTES: u8 = 30;

    /// 清洗用户配置，确保写入磁盘前始终落在业务允许范围内
    pub fn sanitize(mut self) -> Self {
        self.interval_secs = self
            .interval_secs
            .clamp(Self::INTERVAL_MIN_SECS, Self::INTERVAL_MAX_SECS);
        self.hold_secs = self
            .hold_secs
            .clamp(Self::HOLD_MIN_SECS, Self::HOLD_MAX_SECS);
        if !matches!(self.theme.as_str(), "light" | "dark" | "system") {
            self.theme = "system".into();
        }
        if !matches!(self.message_size.as_str(), "small" | "normal" | "large") {
            self.message_size = "normal".into();
        }
        if !matches!(
            self.countdown_style.as_str(),
            "classic" | "flip" | "windows" | "macos" | "ring"
        ) {
            self.countdown_style = "classic".into();
        }
        if !matches!(self.progress_size.as_str(), "small" | "normal" | "large") {
            self.progress_size = "normal".into();
        }
        if !matches!(
            self.screensaver_image_fit.as_str(),
            "cover" | "contain" | "stretch"
        ) {
            self.screensaver_image_fit = "cover".into();
        }
        self.pre_notify_minutes = self.pre_notify_minutes.min(Self::PRE_NOTIFY_MAX_MINUTES);
        self.end_of_day_skip_minutes = self
            .end_of_day_skip_minutes
            .min(Self::END_OF_DAY_SKIP_MAX_MINUTES);
        self.work_start_minute = self.work_start_minute.min(23 * 60 + 59);
        self.work_end_minute = self.work_end_minute.min(23 * 60 + 59);
        if self.work_start_minute >= self.work_end_minute {
            self.work_start_minute = 9 * 60;
            self.work_end_minute = 18 * 60;
        }
        self.skip_processes = self
            .skip_processes
            .into_iter()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty())
            .collect();
        self
    }

    /// 判断保存配置后是否需要重新计算下一次提醒时间
    pub fn requires_scheduler_reload(&self, next: &Self) -> bool {
        self.interval_secs != next.interval_secs
            || self.working_hours_enabled != next.working_hours_enabled
            || self.work_start_minute != next.work_start_minute
            || self.work_end_minute != next.work_end_minute
            || self.work_days != next.work_days
            || self.end_of_day_skip_minutes != next.end_of_day_skip_minutes
    }

    /// 返回距离下一个工作时段开始的秒数，当前可提醒时返回 None
    pub fn seconds_until_working_window(&self) -> Option<u64> {
        let now = Local::now();
        self.seconds_until_working_window_at(&now)
    }

    fn seconds_until_working_window_at<T: Datelike + Timelike>(&self, now: &T) -> Option<u64> {
        if !self.working_hours_enabled {
            return None;
        }
        if self.work_days.iter().all(|enabled| !enabled) {
            return Some(365 * 24 * 60 * 60);
        }

        let weekday = weekday_index(now.weekday());
        let current_minute = (now.hour() * 60 + now.minute()) as i64;
        let start = i64::from(self.work_start_minute);
        let end = i64::from(self.work_end_minute);

        if self.work_days[weekday] && current_minute >= start && current_minute < end {
            return None;
        }

        self.seconds_until_next_working_window_start_at(now)
    }

    /// 返回距离下一个工作时段起点的秒数，当前已在工作时段内时返回下一次可提醒日期的起点
    pub fn seconds_until_next_working_window_start(&self) -> Option<u64> {
        let now = Local::now();
        self.seconds_until_next_working_window_start_at(&now)
    }

    fn seconds_until_next_working_window_start_at<T: Datelike + Timelike>(
        &self,
        now: &T,
    ) -> Option<u64> {
        if !self.working_hours_enabled {
            return None;
        }
        if self.work_days.iter().all(|enabled| !enabled) {
            return Some(365 * 24 * 60 * 60);
        }

        let weekday = weekday_index(now.weekday());
        let current_minute = (now.hour() * 60 + now.minute()) as i64;
        let start = i64::from(self.work_start_minute);
        let current_week_minute = weekday as i64 * 24 * 60 + current_minute;
        for offset in 0..=7 {
            let day = (weekday + offset) % 7;
            if !self.work_days[day] {
                continue;
            }
            let candidate = weekday as i64 * 24 * 60 + offset as i64 * 24 * 60 + start;
            if candidate <= current_week_minute {
                continue;
            }
            let seconds = (candidate - current_week_minute) * 60 - i64::from(now.second());
            return Some(seconds.max(0) as u64);
        }

        Some(365 * 24 * 60 * 60)
    }

    /// 返回当前工作时段距离结束的秒数，非工作时段返回 None
    pub fn seconds_until_work_end(&self) -> Option<u64> {
        let now = Local::now();
        self.seconds_until_work_end_at(&now)
    }

    fn seconds_until_work_end_at<T: Datelike + Timelike>(&self, now: &T) -> Option<u64> {
        if !self.working_hours_enabled {
            return None;
        }

        let weekday = weekday_index(now.weekday());
        let current_minute = (now.hour() * 60 + now.minute()) as i64;
        let start = i64::from(self.work_start_minute);
        let end = i64::from(self.work_end_minute);

        if !self.work_days[weekday] || current_minute < start || current_minute >= end {
            return None;
        }

        let seconds = (end - current_minute) * 60 - i64::from(now.second());
        Some(seconds.max(0) as u64)
    }
}

/// 将 chrono 的周序号转换为配置数组使用的周一开头索引
fn weekday_index(weekday: Weekday) -> usize {
    match weekday {
        Weekday::Mon => 0,
        Weekday::Tue => 1,
        Weekday::Wed => 2,
        Weekday::Thu => 3,
        Weekday::Fri => 4,
        Weekday::Sat => 5,
        Weekday::Sun => 6,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::{FixedOffset, TimeZone};

    fn at(
        year: i32,
        month: u32,
        day: u32,
        hour: u32,
        minute: u32,
        second: u32,
    ) -> impl Datelike + Timelike {
        FixedOffset::east_opt(8 * 3600)
            .unwrap()
            .with_ymd_and_hms(year, month, day, hour, minute, second)
            .single()
            .unwrap()
    }

    fn working_cfg() -> AppConfig {
        AppConfig {
            working_hours_enabled: true,
            work_start_minute: 9 * 60,
            work_end_minute: 18 * 60,
            work_days: [true, true, true, true, true, false, false],
            ..AppConfig::default()
        }
    }

    #[test]
    fn working_window_returns_none_inside_work_hours() {
        let cfg = working_cfg();
        let now = at(2026, 6, 29, 9, 0, 0);

        assert_eq!(cfg.seconds_until_working_window_at(&now), None);
    }

    #[test]
    fn working_window_waits_until_same_day_start_before_work() {
        let cfg = working_cfg();
        let now = at(2026, 6, 29, 8, 50, 15);

        assert_eq!(cfg.seconds_until_working_window_at(&now), Some(9 * 60 + 45));
    }

    #[test]
    fn working_window_waits_until_next_enabled_day_after_work() {
        let cfg = working_cfg();
        let now = at(2026, 7, 3, 18, 0, 0);

        assert_eq!(
            cfg.seconds_until_working_window_at(&now),
            Some(63 * 60 * 60)
        );
    }

    #[test]
    fn next_working_window_start_skips_current_window() {
        let cfg = working_cfg();
        let now = at(2026, 6, 29, 10, 30, 0);

        assert_eq!(
            cfg.seconds_until_next_working_window_start_at(&now),
            Some(22 * 60 * 60 + 30 * 60)
        );
    }

    #[test]
    fn work_end_seconds_only_exist_inside_working_window() {
        let cfg = working_cfg();
        let inside = at(2026, 6, 29, 17, 59, 30);
        let outside = at(2026, 6, 29, 18, 0, 0);

        assert_eq!(cfg.seconds_until_work_end_at(&inside), Some(30));
        assert_eq!(cfg.seconds_until_work_end_at(&outside), None);
    }

    #[test]
    fn end_of_day_skip_minutes_is_clamped_and_zero_kept_disabled() {
        let mut cfg = AppConfig {
            end_of_day_skip_minutes: 99,
            ..AppConfig::default()
        }
        .sanitize();
        assert_eq!(
            cfg.end_of_day_skip_minutes,
            AppConfig::END_OF_DAY_SKIP_MAX_MINUTES
        );

        cfg.end_of_day_skip_minutes = 0;
        assert_eq!(cfg.sanitize().end_of_day_skip_minutes, 0);
    }

    #[test]
    fn old_config_without_end_of_day_skip_minutes_uses_default() {
        let cfg = serde_json::from_str::<AppConfig>(r#"{"intervalSecs":2700}"#)
            .unwrap()
            .sanitize();

        assert_eq!(cfg.interval_secs, 2700);
        assert_eq!(cfg.end_of_day_skip_minutes, 0);
    }
}

#[derive(Clone)]
pub struct ConfigStore {
    path: PathBuf,
    state: Arc<RwLock<AppConfig>>,
}

impl ConfigStore {
    /// 从配置文件加载设置，文件不存在时使用默认配置
    pub fn load_or_default(path: PathBuf) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).context("创建配置目录失败")?;
        }
        let cfg = if path.exists() {
            let raw = std::fs::read_to_string(&path).context("读取配置失败")?;
            serde_json::from_str::<AppConfig>(&raw)
                .unwrap_or_default()
                .sanitize()
        } else {
            AppConfig::default()
        };
        Ok(Self {
            path,
            state: Arc::new(RwLock::new(cfg)),
        })
    }

    /// 返回当前配置快照，避免调用方持有锁
    pub fn get(&self) -> AppConfig {
        self.state.read().clone()
    }

    /// 用完整配置替换当前配置，并持久化到磁盘
    pub fn replace(&self, next: AppConfig) -> Result<AppConfig> {
        let next = next.sanitize();
        *self.state.write() = next.clone();
        self.persist(&next)?;
        Ok(next)
    }

    /// 在锁内修改局部字段，随后统一清洗和持久化
    pub fn mutate<F: FnOnce(&mut AppConfig)>(&self, f: F) -> Result<AppConfig> {
        let mut g = self.state.write();
        f(&mut g);
        let snap = g.clone().sanitize();
        *g = snap.clone();
        drop(g);
        self.persist(&snap)?;
        Ok(snap)
    }

    /// 将配置写入用户配置目录
    fn persist(&self, cfg: &AppConfig) -> Result<()> {
        let raw = serde_json::to_string_pretty(cfg)?;
        std::fs::write(&self.path, raw).context("写入配置失败")?;
        Ok(())
    }
}
