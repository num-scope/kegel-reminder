use crate::config::ConfigStore;
use crate::license::LicenseStore;
use crate::overlay::OverlayManager;
use crate::process;
use crate::stats::StatsStore;
use parking_lot::Mutex;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc;

pub enum Cmd {
    /// 立即触发一次
    TriggerNow,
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

struct State {
    next_fire_at: Instant,
    paused_remaining: Option<Duration>,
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
        let g = self.state.lock();
        let now = Instant::now();
        Some(if g.next_fire_at <= now {
            0
        } else {
            (g.next_fire_at - now).as_secs()
        })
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
    let state = Arc::new(Mutex::new(State {
        next_fire_at: Instant::now()
            + Duration::from_secs(delay_until_next_fire(
                &initial_cfg,
                initial_cfg.interval_secs,
            )),
        paused_remaining: None,
    }));

    let handle = SchedulerHandle {
        tx: tx.clone(),
        state: state.clone(),
    };

    tauri::async_runtime::spawn(async move {
        loop {
            let cfg = cfg_store.get();
            let can_remind = license_store.is_entitled();
            let sleep_dur = {
                let g = state.lock();
                if cfg.paused || !can_remind {
                    Duration::from_secs(3600)
                } else {
                    let now = Instant::now();
                    if g.next_fire_at <= now {
                        Duration::ZERO
                    } else {
                        (g.next_fire_at - now).min(Duration::from_secs(3600))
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
                    let mut g = state.lock();
                    g.next_fire_at = Instant::now()
                        + Duration::from_secs(delay_until_next_fire(&cfg, cfg.interval_secs));
                    g.paused_remaining = None;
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
                    let remaining = {
                        let mut g = state.lock();
                        g.paused_remaining.take()
                    };
                    let delay = remaining.unwrap_or_else(|| {
                        Duration::from_secs(delay_until_next_fire(&cfg, cfg.interval_secs))
                    });
                    state.lock().next_fire_at = Instant::now() + delay;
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
                None => {
                    if cfg.paused || !license_store.is_entitled() {
                        continue;
                    }
                    let now = Instant::now();
                    let ready = state.lock().next_fire_at <= now;
                    if ready {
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
            state.lock().next_fire_at =
                Instant::now() + Duration::from_secs(wait.min(cfg.interval_secs));
            return;
        }
    }

    if !forced && process::should_skip(&cfg.skip_processes) {
        log::info!("命中白名单进程，跳过本轮");
        state.lock().next_fire_at = Instant::now() + Duration::from_secs(cfg.interval_secs);
        let _ = app.emit("scheduler:skipped", ());
        return;
    }

    if !forced && cfg.smart_dnd_enabled {
        if let Some(reason) = process::smart_dnd_reason() {
            log::info!("命中智能勿扰，跳过本轮：{reason}");
            state.lock().next_fire_at = Instant::now() + Duration::from_secs(cfg.interval_secs);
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
    state.lock().next_fire_at = Instant::now()
        + Duration::from_secs(delay_until_next_fire(
            &cfg,
            cfg.interval_secs + cfg.hold_secs as u64,
        ));
}

/// 根据工作时段修正下一次触发延迟，避免非工作时段显示超长倒计时
fn delay_until_next_fire(cfg: &crate::config::AppConfig, base_delay_secs: u64) -> u64 {
    cfg.seconds_until_working_window()
        .map(|wait| wait.min(base_delay_secs))
        .unwrap_or(base_delay_secs)
}
