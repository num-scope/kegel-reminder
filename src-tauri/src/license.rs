use anyhow::{bail, Context, Result};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use parking_lot::RwLock;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::path::PathBuf;
use std::process::Command;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

const PRODUCT_ID: &str = "kegel-reminder";
const LICENSE_PREFIX: &str = "KR1";
const TRIAL_SECS: u64 = 7 * 24 * 60 * 60;
const CLOCK_ROLLBACK_TOLERANCE_SECS: u64 = 120;
const LAST_SEEN_UPDATE_INTERVAL_SECS: u64 = 60;

struct PublicKey {
    id: &'static str,
    value: &'static str,
}

const PUBLIC_KEYS_B64: &[PublicKey] = &[PublicKey {
    id: "main",
    value: "XNfLFSPeJUTLpEvAh-E_0ZUDViAAZN2lL3fyPdX7aZM",
}];

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LicensePayload {
    pub product: String,
    #[serde(default)]
    pub key_id: Option<String>,
    pub license_id: String,
    pub email: Option<String>,
    pub plan: String,
    pub issued_at: u64,
    pub expires_at: Option<u64>,
    #[serde(default)]
    pub machine_code: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LicenseInfo {
    pub license_id: String,
    #[serde(default)]
    pub key_id: Option<String>,
    pub email: Option<String>,
    pub plan: String,
    pub issued_at: u64,
    pub expires_at: Option<u64>,
    #[serde(default)]
    pub machine_code: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LicenseStatus {
    pub state: String,
    pub trial_started_at: u64,
    pub trial_ends_at: u64,
    pub trial_remaining_secs: u64,
    pub machine_code: String,
    pub license: Option<LicenseInfo>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
struct LicenseRecord {
    trial_started_at: u64,
    last_seen_at: u64,
    license_key: Option<String>,
    license: Option<LicenseInfo>,
}

#[derive(Clone)]
pub struct LicenseStore {
    path: PathBuf,
    machine_code: String,
    state: Arc<RwLock<LicenseRecord>>,
}

impl LicenseStore {
    pub fn load_or_default(path: PathBuf) -> Result<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).context("创建授权目录失败")?;
        }

        let now = now_secs();
        let record = if path.exists() {
            let raw = std::fs::read_to_string(&path).context("读取授权配置失败")?;
            serde_json::from_str::<LicenseRecord>(&raw).unwrap_or_else(|_| LicenseRecord {
                trial_started_at: now,
                last_seen_at: now,
                license_key: None,
                license: None,
            })
        } else {
            LicenseRecord {
                trial_started_at: now,
                last_seen_at: now,
                license_key: None,
                license: None,
            }
        };

        let machine_code =
            machine_code().unwrap_or_else(|_| machine_code_from_seed(&path.to_string_lossy()));
        let store = Self {
            path,
            machine_code,
            state: Arc::new(RwLock::new(record)),
        };
        store.touch()?;
        Ok(store)
    }

    pub fn status(&self) -> LicenseStatus {
        self.touch().ok();
        self.current_status()
    }

    pub fn is_entitled(&self) -> bool {
        self.touch().ok();
        matches!(self.current_status().state.as_str(), "trial" | "licensed")
    }

    pub fn activate(&self, key: String) -> Result<LicenseStatus> {
        if self.is_clock_rolled_back() {
            bail!("系统时间异常，请恢复正确时间后再激活");
        }
        let key = key.trim().to_string();
        let payload = verify_license_key(&key)?;
        let now = self.effective_now();
        if let Some(expires_at) = payload.expires_at {
            if expires_at <= now {
                bail!("授权已过期");
            }
        }

        if let Some(machine_code) = payload.machine_code.as_deref().filter(|s| !s.is_empty()) {
            let current_machine_code = self.machine_code();
            if normalize_machine_code(machine_code) != current_machine_code {
                bail!("License Key 与当前机器不匹配");
            }
        }

        let license = LicenseInfo {
            license_id: payload.license_id,
            key_id: payload.key_id,
            email: payload.email,
            plan: payload.plan,
            issued_at: payload.issued_at,
            expires_at: payload.expires_at,
            machine_code: payload
                .machine_code
                .map(|machine_code| normalize_machine_code(&machine_code)),
        };

        {
            let mut g = self.state.write();
            g.last_seen_at = g.last_seen_at.max(now_secs());
            g.license_key = Some(key);
            g.license = Some(license);
        }
        self.persist_current()?;
        Ok(self.current_status())
    }

    pub fn deactivate(&self) -> Result<LicenseStatus> {
        {
            let mut g = self.state.write();
            g.license_key = None;
            g.license = None;
        }
        self.touch()?;
        self.persist_current()?;
        Ok(self.current_status())
    }

    fn current_status(&self) -> LicenseStatus {
        let machine_code = self.machine_code.clone();
        let g = self.state.read();
        let system_now = now_secs();
        let clock_rolled_back = system_now + CLOCK_ROLLBACK_TOLERANCE_SECS < g.last_seen_at;
        let now = system_now.max(g.last_seen_at);
        let trial_ends_at = g.trial_started_at + TRIAL_SECS;
        let trial_remaining_secs = trial_ends_at.saturating_sub(now);
        let license = g.license.clone().filter(|license| {
            let not_expired = license
                .expires_at
                .map(|expires_at| expires_at > now)
                .unwrap_or(true);
            let matches_machine = license
                .machine_code
                .as_deref()
                .filter(|s| !s.is_empty())
                .map(|bound| normalize_machine_code(bound) == machine_code)
                .unwrap_or(true);
            not_expired && matches_machine
        });
        let state = if clock_rolled_back {
            "clockTampered"
        } else if license.is_some() {
            "licensed"
        } else if trial_remaining_secs > 0 {
            "trial"
        } else {
            "expired"
        };

        LicenseStatus {
            state: state.into(),
            trial_started_at: g.trial_started_at,
            trial_ends_at,
            trial_remaining_secs,
            machine_code,
            license,
        }
    }

    fn machine_code(&self) -> String {
        self.machine_code.clone()
    }

    fn touch(&self) -> Result<()> {
        let now = now_secs();
        let changed = {
            let mut g = self.state.write();
            if now
                >= g.last_seen_at
                    .saturating_add(LAST_SEEN_UPDATE_INTERVAL_SECS)
            {
                g.last_seen_at = now;
                true
            } else {
                false
            }
        };
        if changed {
            self.persist_current()?;
        }
        Ok(())
    }

    fn effective_now(&self) -> u64 {
        let g = self.state.read();
        now_secs().max(g.last_seen_at)
    }

    fn is_clock_rolled_back(&self) -> bool {
        let g = self.state.read();
        now_secs() + CLOCK_ROLLBACK_TOLERANCE_SECS < g.last_seen_at
    }

    fn persist_current(&self) -> Result<()> {
        let raw = {
            let g = self.state.read();
            serde_json::to_string_pretty(&*g)?
        };
        std::fs::write(&self.path, raw).context("写入授权配置失败")?;
        Ok(())
    }
}

fn verify_license_key(key: &str) -> Result<LicensePayload> {
    let mut parts = key.split('.');
    let prefix = parts.next().unwrap_or_default();
    let payload_b64 = parts.next().unwrap_or_default();
    let sig_b64 = parts.next().unwrap_or_default();
    if prefix != LICENSE_PREFIX
        || payload_b64.is_empty()
        || sig_b64.is_empty()
        || parts.next().is_some()
    {
        bail!("License Key 格式不正确");
    }

    let payload_bytes = URL_SAFE_NO_PAD
        .decode(payload_b64)
        .context("License Key 内容无法解析")?;
    let sig_bytes = URL_SAFE_NO_PAD
        .decode(sig_b64)
        .context("License Key 签名无法解析")?;
    let signature = Signature::from_slice(&sig_bytes).context("License Key 签名长度不正确")?;
    let payload: LicensePayload =
        serde_json::from_slice(&payload_bytes).context("License Key 内容无效")?;

    let candidates: Vec<&PublicKey> =
        if let Some(key_id) = payload.key_id.as_deref().filter(|s| !s.is_empty()) {
            PUBLIC_KEYS_B64
                .iter()
                .filter(|public_key| public_key.id == key_id)
                .collect()
        } else {
            PUBLIC_KEYS_B64.iter().collect()
        };
    if candidates.is_empty() {
        bail!("License Key 使用了未知密钥");
    }

    let verified = candidates.iter().any(|candidate| {
        let Ok(pub_bytes) = URL_SAFE_NO_PAD.decode(candidate.value) else {
            return false;
        };
        let Ok(public_key) = VerifyingKey::from_bytes(match pub_bytes.as_slice().try_into() {
            Ok(bytes) => bytes,
            Err(_) => return false,
        }) else {
            return false;
        };
        public_key.verify(&payload_bytes, &signature).is_ok()
    });
    if !verified {
        bail!("License Key 签名无效");
    }

    if payload.product != PRODUCT_ID {
        bail!("License Key 不属于当前产品");
    }
    if payload.license_id.trim().is_empty() {
        bail!("License Key 缺少授权编号");
    }
    Ok(payload)
}

fn machine_code() -> Result<String> {
    let raw = platform_machine_id().context("无法获取系统机器标识")?;
    Ok(machine_code_from_seed(&format!("{PRODUCT_ID}:{raw}")))
}

fn machine_code_from_seed(seed: &str) -> String {
    let digest = Sha256::digest(seed.as_bytes());
    let mut encoded = crockford_base32(&digest);
    if encoded.len() < 32 {
        encoded.push_str(&"X".repeat(32 - encoded.len()));
    }
    let mut code: Vec<char> = encoded.chars().take(32).collect();
    code[12] = 'K';
    format!(
        "{}{}{}{}{}{}{}{}-{}{}{}{}-{}{}{}{}-{}{}{}{}-{}{}{}{}{}{}{}{}{}{}{}{}",
        code[0],
        code[1],
        code[2],
        code[3],
        code[4],
        code[5],
        code[6],
        code[7],
        code[8],
        code[9],
        code[10],
        code[11],
        code[12],
        code[13],
        code[14],
        code[15],
        code[16],
        code[17],
        code[18],
        code[19],
        code[20],
        code[21],
        code[22],
        code[23],
        code[24],
        code[25],
        code[26],
        code[27],
        code[28],
        code[29],
        code[30],
        code[31],
    )
}

fn normalize_machine_code(value: &str) -> String {
    value
        .trim()
        .chars()
        .filter(|c| !c.is_whitespace())
        .flat_map(|c| c.to_uppercase())
        .collect()
}

fn crockford_base32(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let mut out = String::new();
    let mut buffer = 0u16;
    let mut bits = 0u8;

    for byte in bytes {
        buffer = (buffer << 8) | *byte as u16;
        bits += 8;
        while bits >= 5 {
            let index = ((buffer >> (bits - 5)) & 0b11111) as usize;
            out.push(ALPHABET[index] as char);
            bits -= 5;
        }
    }

    if bits > 0 {
        let index = ((buffer << (5 - bits)) & 0b11111) as usize;
        out.push(ALPHABET[index] as char);
    }

    out
}

#[cfg(target_os = "macos")]
fn platform_machine_id() -> Result<String> {
    let output = Command::new("ioreg")
        .args(["-rd1", "-c", "IOPlatformExpertDevice"])
        .output()
        .context("读取 macOS 机器标识失败")?;
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines()
        .find_map(|line| {
            line.split_once("IOPlatformUUID")
                .and_then(|(_, value)| value.rsplit('"').nth(1).map(str::to_string))
        })
        .filter(|s| !s.trim().is_empty())
        .context("macOS 机器标识为空")
}

#[cfg(target_os = "windows")]
fn platform_machine_id() -> Result<String> {
    let output = Command::new("reg")
        .args([
            "query",
            r"HKLM\SOFTWARE\Microsoft\Cryptography",
            "/v",
            "MachineGuid",
        ])
        .output()
        .context("读取 Windows 机器标识失败")?;
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines()
        .find_map(|line| {
            if line.contains("MachineGuid") {
                line.split_whitespace().last().map(str::to_string)
            } else {
                None
            }
        })
        .filter(|s| !s.trim().is_empty())
        .context("Windows 机器标识为空")
}

#[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
fn platform_machine_id() -> Result<String> {
    for path in ["/etc/machine-id", "/var/lib/dbus/machine-id"] {
        if let Ok(value) = std::fs::read_to_string(path) {
            let value = value.trim().to_string();
            if !value.is_empty() {
                return Ok(value);
            }
        }
    }
    let output = Command::new("hostname")
        .output()
        .context("读取 Linux 机器标识失败")?;
    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if text.is_empty() {
        bail!("Linux 机器标识为空");
    }
    Ok(text)
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}
