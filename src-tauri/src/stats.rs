use anyhow::{Context, Result};
use chrono::{Duration, Local, NaiveDate};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Arc;

const MAX_DAILY_RECORDS: usize = 90;

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct DailyStats {
    pub date: String,
    pub completed: u32,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
#[serde(rename_all = "camelCase")]
pub struct ReminderStats {
    pub total_completed: u64,
    pub current_streak_days: u32,
    pub last_completed_date: Option<String>,
    pub last_completed_at: Option<u64>,
    pub days: Vec<DailyStats>,
}

#[derive(Clone)]
pub struct StatsStore {
    path: PathBuf,
    state: Arc<RwLock<ReminderStats>>,
}

impl StatsStore {
    /// 从本地统计文件加载提醒完成记录，文件不存在时创建空统计
    pub fn load_or_default(path: PathBuf) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).context("创建统计目录失败")?;
        }
        let stats = if path.exists() {
            let raw = std::fs::read_to_string(&path).context("读取统计失败")?;
            serde_json::from_str::<ReminderStats>(&raw)
                .unwrap_or_default()
                .sanitized()
        } else {
            ReminderStats::default()
        };
        Ok(Self {
            path,
            state: Arc::new(RwLock::new(stats)),
        })
    }

    /// 返回当前统计快照，供设置页展示
    pub fn get(&self) -> ReminderStats {
        self.state.read().clone()
    }

    /// 记录一次自然完成的提醒，并做短时间去重避免多屏窗口重复上报
    pub fn record_completed(&self) -> Result<ReminderStats> {
        let now = Local::now();
        let now_secs = now.timestamp().max(0) as u64;
        let today = now.date_naive();
        let today_key = today.format("%Y-%m-%d").to_string();

        let mut stats = self.state.write();
        if stats
            .last_completed_at
            .is_some_and(|last| now_secs.saturating_sub(last) < 5)
        {
            return Ok(stats.clone());
        }

        let last_date = stats.last_completed_date.as_deref().and_then(parse_date);
        if last_date != Some(today) {
            stats.current_streak_days = match last_date {
                Some(date) if date + Duration::days(1) == today => {
                    stats.current_streak_days.saturating_add(1).max(1)
                }
                Some(date) if date > today => stats.current_streak_days.max(1),
                _ => 1,
            };
            stats.last_completed_date = Some(today_key.clone());
        }

        stats.total_completed = stats.total_completed.saturating_add(1);
        stats.last_completed_at = Some(now_secs);
        if let Some(day) = stats.days.iter_mut().find(|item| item.date == today_key) {
            day.completed = day.completed.saturating_add(1);
        } else {
            stats.days.push(DailyStats {
                date: today_key,
                completed: 1,
            });
        }
        *stats = stats.clone().sanitized();
        let snapshot = stats.clone();
        drop(stats);
        self.persist(&snapshot)?;
        Ok(snapshot)
    }

    /// 清空本地统计，用于用户想重新开始记录时
    pub fn reset(&self) -> Result<ReminderStats> {
        let stats = ReminderStats::default();
        *self.state.write() = stats.clone();
        self.persist(&stats)?;
        Ok(stats)
    }

    fn persist(&self, stats: &ReminderStats) -> Result<()> {
        let raw = serde_json::to_string_pretty(stats)?;
        std::fs::write(&self.path, raw).context("写入统计失败")?;
        Ok(())
    }
}

impl ReminderStats {
    fn sanitized(mut self) -> Self {
        self.days.retain(|item| parse_date(&item.date).is_some());
        self.days.sort_by(|a, b| a.date.cmp(&b.date));
        if self.days.len() > MAX_DAILY_RECORDS {
            let drain = self.days.len() - MAX_DAILY_RECORDS;
            self.days.drain(0..drain);
        }
        self
    }
}

fn parse_date(value: &str) -> Option<NaiveDate> {
    NaiveDate::parse_from_str(value, "%Y-%m-%d").ok()
}
