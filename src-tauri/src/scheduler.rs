use crate::config::{AppConfig, ConfigStore};
use crate::license::LicenseStore;
use crate::overlay::OverlayManager;
use crate::process;
use crate::stats::StatsStore;
use crate::system_notification;
use parking_lot::Mutex;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc;

const PRE_NOTICE_RETRY_SECS: u64 = 30;
const SCHEDULER_MAX_SLEEP_SECS: u64 = 60;

pub enum Cmd {
    /// 立即触发一次
    TriggerNow,
    /// 跳过已发送提前通知对应的待触发提醒
    SkipPending(Instant),
    /// 配置变化，重新计算
    Reload,
    /// 暂停倒计时，保留当前剩余时间
    Pause,
    /// 恢复倒计时，继续使用暂停时的剩余时间
    Resume,
    /// 停止 scheduler（退出时）
    Shutdown,
}

#[derive(Clone)]
pub struct SchedulerHandle {
    tx: mpsc::UnboundedSender<Cmd>,
    state: Arc<Mutex<State>>,
}

pub struct SchedulerTiming {
    pub next_fire_secs: u64,
    pub waiting_for_working_window: bool,
}

struct State {
    next_fire_at: Instant,
    paused_remaining: Option<Duration>,
    waiting_for_working_window: bool,
    pre_notice_sent: bool,
    pre_notice_retry_at: Option<Instant>,
}

impl SchedulerHandle {
    /// 请求调度器立即触发一轮提醒
    pub fn trigger_now(&self) {
        let _ = self.tx.send(Cmd::TriggerNow);
    }
    /// 配置或授权状态变化后重新计算下一次提醒时间
    pub fn reload(&self) {
        let _ = self.tx.send(Cmd::Reload);
    }
    /// 进入暂停时保存当前倒计时剩余时间
    pub fn pause(&self) {
        let _ = self.tx.send(Cmd::Pause);
    }
    /// 恢复暂停时继续之前保存的倒计时
    pub fn resume(&self) {
        let _ = self.tx.send(Cmd::Resume);
    }
    /// 应用退出时停止调度循环
    pub fn shutdown(&self) {
        let _ = self.tx.send(Cmd::Shutdown);
    }

    /// 返回距离下一次触发的秒数；暂停时返回 None
    pub fn next_fire_secs(&self, cfg_paused: bool) -> Option<u64> {
        if cfg_paused {
            return None;
        }
        Some(self.timing().next_fire_secs)
    }

    pub fn refresh_working_window_state(&self, cfg: &AppConfig) {
        sync_working_window_wait(&self.state, cfg);
    }

    pub fn timing(&self) -> SchedulerTiming {
        let g = self.state.lock();
        let now = Instant::now();
        let next_fire_secs = if g.next_fire_at <= now {
            0
        } else {
            (g.next_fire_at - now).as_secs()
        };
        SchedulerTiming {
            next_fire_secs,
            waiting_for_working_window: g.waiting_for_working_window,
        }
    }
}

pub fn spawn(
    app: AppHandle,
    cfg_store: ConfigStore,
    license_store: LicenseStore,
    stats_store: StatsStore,
    overlay: OverlayManager,
) -> SchedulerHandle {
    let (tx, mut rx) = mpsc::unbounded_channel::<Cmd>();
    let initial_cfg = cfg_store.get();
    let (initial_delay, initial_waiting_for_working_window) =
        delay_until_next_fire(&initial_cfg, initial_cfg.interval_secs);
    let state = Arc::new(Mutex::new(State {
        next_fire_at: Instant::now() + Duration::from_secs(initial_delay),
        paused_remaining: None,
        waiting_for_working_window: initial_waiting_for_working_window,
        pre_notice_sent: false,
        pre_notice_retry_at: None,
    }));

    let handle = SchedulerHandle {
        tx: tx.clone(),
        state: state.clone(),
    };

    tauri::async_runtime::spawn(async move {
        loop {
            let cfg = cfg_store.get();
            let can_remind = license_store.is_entitled();
            if !cfg.paused && can_remind {
                sync_working_window_wait(&state, &cfg);
            }
            let sleep_dur = {
                let g = state.lock();
                if cfg.paused || !can_remind {
                    Duration::from_secs(3600)
                } else {
                    let now = Instant::now();
                    if g.next_fire_at <= now {
                        Duration::ZERO
                    } else if pre_notice_due(&g, &cfg, now) {
                        Duration::ZERO
                    } else {
                        time_until_next_wake(&g, &cfg, now)
                    }
                }
            };

            let cmd = tokio::select! {
                _ = tokio::time::sleep(sleep_dur) => None,
                cmd = rx.recv() => cmd,
            };

            match cmd {
                Some(Cmd::Shutdown) => break,
                Some(Cmd::Reload) => {
                    let cfg = cfg_store.get();
                    schedule_next_fire(&state, &cfg, cfg.interval_secs);
                    continue;
                }
                Some(Cmd::Pause) => {
                    let now = Instant::now();
                    let mut g = state.lock();
                    g.paused_remaining = Some(if g.next_fire_at <= now {
                        Duration::ZERO
                    } else {
                        g.next_fire_at - now
                    });
                    continue;
                }
                Some(Cmd::Resume) => {
                    let cfg = cfg_store.get();
                    let (remaining, waiting_for_working_window) = {
                        let mut g = state.lock();
                        (g.paused_remaining.take(), g.waiting_for_working_window)
                    };
                    if waiting_for_working_window && cfg.seconds_until_working_window().is_none() {
                        schedule_next_fire(&state, &cfg, cfg.interval_secs);
                        continue;
                    }
                    let Some(delay) = remaining else {
                        schedule_next_fire(&state, &cfg, cfg.interval_secs);
                        continue;
                    };
                    let mut g = state.lock();
                    g.next_fire_at = Instant::now() + delay;
                    g.pre_notice_retry_at = None;
                    continue;
                }
                Some(Cmd::TriggerNow) => {
                    fire(
                        &app,
                        &cfg_store,
                        &license_store,
                        &stats_store,
                        &overlay,
                        &state,
                        true,
                    )
                    .await;
                }
                Some(Cmd::SkipPending(expected_fire_at)) => {
                    let cfg = cfg_store.get();
                    if skip_pending_notice(&state, &cfg, expected_fire_at) {
                        log::info!("用户从提前系统通知跳过本轮提醒");
                        let _ = app.emit("scheduler:skipped", ());
                    }
                    continue;
                }
                None => {
                    if cfg.paused || !license_store.is_entitled() {
                        continue;
                    }
                    let now = Instant::now();
                    let (ready, waiting_for_working_window) = {
                        let g = state.lock();
                        (g.next_fire_at <= now, g.waiting_for_working_window)
                    };
                    if ready {
                        if waiting_for_working_window {
                            if cfg.seconds_until_working_window().is_some() {
                                sync_working_window_wait(&state, &cfg);
                                continue;
                            }
                            schedule_next_fire(&state, &cfg, cfg.interval_secs);
                            continue;
                        }
                        fire(
                            &app,
                            &cfg_store,
                            &license_store,
                            &stats_store,
                            &overlay,
                            &state,
                            false,
                        )
                        .await;
                    } else if pre_notice_due(&state.lock(), &cfg, now) {
                        maybe_send_pre_notice(&app, &cfg, &state, &tx);
                    }
                }
            }
        }
    });

    handle
}

/// 执行一次提醒，包含工作时段、白名单和覆盖窗口打开逻辑
async fn fire(
    app: &AppHandle,
    cfg_store: &ConfigStore,
    license_store: &LicenseStore,
    stats_store: &StatsStore,
    overlay: &OverlayManager,
    state: &Arc<Mutex<State>>,
    forced: bool,
) {
    let cfg = cfg_store.get();
    if !forced {
        if let Some(wait) = cfg.seconds_until_working_window() {
            set_next_fire_state(state, Instant::now() + Duration::from_secs(wait), true);
            return;
        }
    }

    if !forced && should_skip_for_end_of_day(&cfg, 0) {
        log::info!("距离工作时段结束过近，自动跳过本轮提醒");
        schedule_next_working_window(state, &cfg);
        let _ = app.emit("scheduler:skipped", ());
        return;
    }

    if !forced && process::should_skip(&cfg.skip_processes) {
        log::info!("命中白名单进程，跳过本轮");
        set_next_fire(
            state,
            Instant::now() + Duration::from_secs(cfg.interval_secs),
        );
        let _ = app.emit("scheduler:skipped", ());
        return;
    }

    if !forced && cfg.smart_dnd_enabled {
        if let Some(reason) = process::smart_dnd_reason() {
            log::info!("命中智能勿扰，跳过本轮：{reason}");
            let body = format!("智能勿扰检测到{reason}，本次未打开全屏提醒");
            if let Err(e) = system_notification::send(app, "已跳过本轮提醒", &body) {
                log::warn!("发送智能勿扰跳过通知失败：{e}");
            }
            set_next_fire(
                state,
                Instant::now() + Duration::from_secs(cfg.interval_secs),
            );
            let _ = app.emit("scheduler:skipped", ());
            return;
        }
    }

    if let Err(e) = overlay
        .show(
            app,
            &cfg,
            false,
            Some((license_store.clone(), stats_store.clone())),
        )
        .await
    {
        log::warn!("打开覆盖窗口失败：{e:#}");
    }
    // 下次时间从覆盖结束后开始算
    schedule_next_fire(state, &cfg, cfg.interval_secs + cfg.hold_secs as u64);
}

fn set_next_fire(state: &Arc<Mutex<State>>, next_fire_at: Instant) {
    set_next_fire_state(state, next_fire_at, false);
}

fn set_next_fire_state(
    state: &Arc<Mutex<State>>,
    next_fire_at: Instant,
    waiting_for_working_window: bool,
) {
    let mut g = state.lock();
    g.next_fire_at = next_fire_at;
    g.paused_remaining = None;
    g.waiting_for_working_window = waiting_for_working_window;
    g.pre_notice_sent = false;
    g.pre_notice_retry_at = None;
}

fn schedule_next_fire(
    state: &Arc<Mutex<State>>,
    cfg: &crate::config::AppConfig,
    base_delay_secs: u64,
) {
    let (delay, waiting_for_working_window) = delay_until_next_fire(cfg, base_delay_secs);
    set_next_fire_state(
        state,
        Instant::now() + Duration::from_secs(delay),
        waiting_for_working_window,
    );
}

fn sync_working_window_wait(state: &Arc<Mutex<State>>, cfg: &crate::config::AppConfig) {
    let Some(wait) = cfg.seconds_until_working_window() else {
        if state.lock().waiting_for_working_window {
            schedule_next_fire(state, cfg, cfg.interval_secs);
        }
        return;
    };

    if state.lock().waiting_for_working_window {
        return;
    }

    set_next_fire_state(state, Instant::now() + Duration::from_secs(wait), true);
}

fn schedule_next_working_window(state: &Arc<Mutex<State>>, cfg: &crate::config::AppConfig) {
    let delay = cfg
        .seconds_until_next_working_window_start()
        .unwrap_or(cfg.interval_secs);
    set_next_fire_state(state, Instant::now() + Duration::from_secs(delay), true);
}

fn time_until_next_wake(g: &State, cfg: &crate::config::AppConfig, now: Instant) -> Duration {
    let mut next = g.next_fire_at - now;
    if !g.pre_notice_sent {
        if let Some(notice_at) = pre_notice_at(g, cfg) {
            let retry_at = g.pre_notice_retry_at.unwrap_or(notice_at);
            let candidate = if retry_at > now {
                retry_at - now
            } else if notice_at > now {
                notice_at - now
            } else {
                Duration::ZERO
            };
            next = next.min(candidate);
        }
    }
    next.min(Duration::from_secs(SCHEDULER_MAX_SLEEP_SECS))
}

fn pre_notice_at(g: &State, cfg: &crate::config::AppConfig) -> Option<Instant> {
    if cfg.pre_notify_minutes == 0 {
        return None;
    }
    let lead = Duration::from_secs(u64::from(cfg.pre_notify_minutes) * 60);
    Some(g.next_fire_at.checked_sub(lead).unwrap_or(g.next_fire_at))
}

fn pre_notice_due(g: &State, cfg: &crate::config::AppConfig, now: Instant) -> bool {
    if g.waiting_for_working_window {
        return false;
    }
    if g.pre_notice_sent {
        return false;
    }
    if let Some(retry_at) = g.pre_notice_retry_at {
        if retry_at > now {
            return false;
        }
    }
    pre_notice_at(g, cfg)
        .map(|notice_at| now >= notice_at && now < g.next_fire_at)
        .unwrap_or(false)
}

fn maybe_send_pre_notice(
    app: &AppHandle,
    cfg: &crate::config::AppConfig,
    state: &Arc<Mutex<State>>,
    tx: &mpsc::UnboundedSender<Cmd>,
) {
    if cfg.seconds_until_working_window().is_some() {
        log::info!("提前系统通知跳过：非提醒时段");
        state.lock().pre_notice_retry_at =
            Some(Instant::now() + Duration::from_secs(PRE_NOTICE_RETRY_SECS));
        return;
    }

    if process::should_skip(&cfg.skip_processes) {
        log::info!("提前系统通知跳过：命中白名单");
        state.lock().pre_notice_retry_at =
            Some(Instant::now() + Duration::from_secs(PRE_NOTICE_RETRY_SECS));
        return;
    }

    let (remaining_secs, expected_fire_at) = {
        let g = state.lock();
        (
            g.next_fire_at
                .saturating_duration_since(Instant::now())
                .as_secs(),
            g.next_fire_at,
        )
    };

    if should_skip_for_end_of_day(cfg, remaining_secs) {
        log::info!("下次提醒距离工作时段结束过近，自动跳过本轮提醒");
        schedule_next_working_window(state, cfg);
        let _ = app.emit("scheduler:skipped", ());
        return;
    }

    let remaining_minutes = ((remaining_secs + 59) / 60).max(1);
    let dnd_reason = if cfg.smart_dnd_enabled {
        process::smart_dnd_reason()
    } else {
        None
    };
    let body = if let Some(reason) = dnd_reason {
        format!(
            "{remaining_minutes} 分钟后进入提醒；当前智能勿扰检测到{reason}，若状态持续将自动跳过全屏：{}",
            cfg.message
        )
    } else {
        format!("{remaining_minutes} 分钟后进入全屏提醒：{}", cfg.message)
    };

    log::info!("发送提前系统通知：{body}");
    let skip_tx = tx.clone();
    if let Err(e) = system_notification::send_with_action(
        app,
        "即将提醒",
        &body,
        "skip-local-reminder",
        "跳过本次",
        move || {
            let _ = skip_tx.send(Cmd::SkipPending(expected_fire_at));
        },
    ) {
        log::warn!("发送提前系统通知失败：{e}");
        state.lock().pre_notice_retry_at =
            Some(Instant::now() + Duration::from_secs(PRE_NOTICE_RETRY_SECS));
        return;
    }

    let mut g = state.lock();
    g.pre_notice_sent = true;
    g.pre_notice_retry_at = None;
}

fn skip_pending_notice(
    state: &Arc<Mutex<State>>,
    cfg: &crate::config::AppConfig,
    expected_fire_at: Instant,
) -> bool {
    let mut g = state.lock();
    if g.next_fire_at != expected_fire_at {
        return false;
    }

    let (delay, waiting_for_working_window) = delay_until_next_fire(cfg, cfg.interval_secs);
    g.next_fire_at = Instant::now() + Duration::from_secs(delay);
    g.paused_remaining = None;
    g.waiting_for_working_window = waiting_for_working_window;
    g.pre_notice_sent = false;
    g.pre_notice_retry_at = None;
    true
}

fn should_skip_for_end_of_day(cfg: &crate::config::AppConfig, secs_until_fire: u64) -> bool {
    should_skip_for_end_of_day_seconds(
        cfg.end_of_day_skip_minutes,
        cfg.seconds_until_work_end(),
        secs_until_fire,
    )
}

fn should_skip_for_end_of_day_seconds(
    skip_minutes: u8,
    secs_until_end: Option<u64>,
    secs_until_fire: u64,
) -> bool {
    if skip_minutes == 0 {
        return false;
    }

    let Some(secs_until_end) = secs_until_end else {
        return false;
    };
    let threshold_secs = u64::from(skip_minutes) * 60;
    secs_until_end <= secs_until_fire.saturating_add(threshold_secs)
}

/// 根据工作时段修正下一次触发延迟，非提醒时段只等待到下一个时段起点
fn delay_until_next_fire(cfg: &crate::config::AppConfig, base_delay_secs: u64) -> (u64, bool) {
    delay_until_next_fire_from_window(cfg.seconds_until_working_window(), base_delay_secs)
}

fn delay_until_next_fire_from_window(
    working_window_wait: Option<u64>,
    base_delay_secs: u64,
) -> (u64, bool) {
    working_window_wait
        .map(|wait| (wait, true))
        .unwrap_or((base_delay_secs, false))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::AppConfig;

    fn state_with_next_fire(next_fire_at: Instant) -> Arc<Mutex<State>> {
        Arc::new(Mutex::new(State {
            next_fire_at,
            paused_remaining: Some(Duration::from_secs(5)),
            waiting_for_working_window: true,
            pre_notice_sent: true,
            pre_notice_retry_at: Some(Instant::now()),
        }))
    }

    #[test]
    fn next_fire_waits_for_working_window_instead_of_counting_down() {
        assert_eq!(
            delay_until_next_fire_from_window(Some(12 * 60 * 60), 45 * 60),
            (12 * 60 * 60, true)
        );
    }

    #[test]
    fn next_fire_uses_full_interval_when_working_window_is_available() {
        assert_eq!(
            delay_until_next_fire_from_window(None, 45 * 60),
            (45 * 60, false)
        );
    }

    #[test]
    fn end_of_day_skip_respects_disabled_and_boundary_states() {
        assert!(!should_skip_for_end_of_day_seconds(0, Some(60), 0));
        assert!(!should_skip_for_end_of_day_seconds(10, None, 0));
        assert!(should_skip_for_end_of_day_seconds(
            10,
            Some(15 * 60),
            5 * 60
        ));
        assert!(!should_skip_for_end_of_day_seconds(
            10,
            Some(16 * 60),
            5 * 60
        ));
    }

    #[test]
    fn skip_pending_notice_resets_to_full_interval_and_clears_notice_state() {
        let mut cfg = AppConfig::default();
        cfg.interval_secs = 45 * 60;
        let expected_fire_at = Instant::now() + Duration::from_secs(60);
        let state = state_with_next_fire(expected_fire_at);

        assert!(skip_pending_notice(&state, &cfg, expected_fire_at));

        let g = state.lock();
        let remaining = g.next_fire_at.saturating_duration_since(Instant::now());
        assert!(remaining <= Duration::from_secs(45 * 60));
        assert!(remaining > Duration::from_secs(44 * 60));
        assert!(!g.waiting_for_working_window);
        assert!(!g.pre_notice_sent);
        assert!(g.pre_notice_retry_at.is_none());
        assert!(g.paused_remaining.is_none());
    }

    #[test]
    fn skip_pending_notice_ignores_stale_notification_actions() {
        let mut cfg = AppConfig::default();
        cfg.interval_secs = 45 * 60;
        let expected_fire_at = Instant::now() + Duration::from_secs(60);
        let state = state_with_next_fire(expected_fire_at);

        assert!(!skip_pending_notice(
            &state,
            &cfg,
            expected_fire_at + Duration::from_secs(1)
        ));

        assert!(state.lock().pre_notice_sent);
    }

    #[test]
    fn sync_working_window_wait_recovers_when_window_is_available() {
        let mut cfg = AppConfig::default();
        cfg.interval_secs = 45 * 60;
        let state = state_with_next_fire(Instant::now() + Duration::from_secs(12 * 60 * 60));

        sync_working_window_wait(&state, &cfg);

        let g = state.lock();
        let remaining = g.next_fire_at.saturating_duration_since(Instant::now());
        assert!(remaining <= Duration::from_secs(45 * 60));
        assert!(remaining > Duration::from_secs(44 * 60));
        assert!(!g.waiting_for_working_window);
        assert!(g.paused_remaining.is_none());
    }
}
