// Nexus Realm
// File: logging/mod.rs
// Purpose: Progress events for the window, the command line and the plugin, plus a local log file.

use serde::Serialize;
use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Step,
    Info,
    Ok,
    Warn,
    Error,
    Command,
    Output,
}

#[derive(Debug, Clone, Serialize)]
pub struct Event {
    pub level: Level,
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub percent: Option<f32>,
}

const KEEP_LOG_DAYS: u64 = 30;

type Sink = Box<dyn Fn(&Event) + Send + Sync>;

pub struct Progress {
    sink: Sink,
    log: Mutex<Option<File>>,
    cancel: Arc<AtomicBool>,
}

impl Progress {
    pub fn new(sink: impl Fn(&Event) + Send + Sync + 'static) -> Self {
        Self::with_cancel(sink, Arc::new(AtomicBool::new(false)))
    }

    pub fn with_cancel(sink: impl Fn(&Event) + Send + Sync + 'static, cancel: Arc<AtomicBool>) -> Self {
        Self {
            sink: Box::new(sink),
            log: Mutex::new(if cfg!(test) { None } else { open_log() }),
            cancel,
        }
    }

    pub fn quiet() -> Self {
        Self::new(|_| {})
    }

    pub fn cancel_flag(&self) -> Arc<AtomicBool> {
        self.cancel.clone()
    }

    pub fn cancelled(&self) -> bool {
        self.cancel.load(Ordering::Relaxed)
    }

    pub fn emit(&self, level: Level, text: impl Into<String>, percent: Option<f32>) {
        let event = Event {
            level,
            text: text.into(),
            percent,
        };
        if let Ok(mut log) = self.log.lock()
            && let Some(file) = log.as_mut()
        {
            let _ = writeln!(file, "{} [{:?}] {}", timestamp(), event.level, event.text);
        }
        (self.sink)(&event);
    }

    pub fn step(&self, text: impl Into<String>, percent: f32) {
        self.emit(Level::Step, text, Some(percent));
    }

    pub fn info(&self, text: impl Into<String>) {
        self.emit(Level::Info, text, None);
    }

    pub fn ok(&self, text: impl Into<String>) {
        self.emit(Level::Ok, text, None);
    }

    pub fn warn(&self, text: impl Into<String>) {
        self.emit(Level::Warn, text, None);
    }

    pub fn error(&self, text: impl Into<String>) {
        self.emit(Level::Error, text, None);
    }

    pub fn command(&self, text: impl Into<String>) {
        self.emit(Level::Command, text, None);
    }

    pub fn output(&self, text: impl Into<String>) {
        self.emit(Level::Output, text, None);
    }
}

pub fn log_folder() -> PathBuf {
    crate::configuration::data_folder().join("logs")
}

pub fn is_log(name: &str) -> bool {
    name.strip_prefix("installer-")
        .and_then(|rest| rest.strip_suffix(".log"))
        .is_some_and(|day| day.len() == 10 && day.chars().all(|c| c.is_ascii_digit() || c == '-'))
}

fn remove_old_logs(folder: &std::path::Path) {
    for entry in std::fs::read_dir(folder).into_iter().flatten().flatten() {
        let old = entry
            .metadata()
            .and_then(|meta| meta.modified())
            .is_ok_and(|time| time.elapsed().is_ok_and(|age| age.as_secs() > KEEP_LOG_DAYS * 86_400));
        if old && entry.file_name().to_str().is_some_and(is_log) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

fn open_log() -> Option<File> {
    let folder = log_folder();
    std::fs::create_dir_all(&folder).ok()?;
    remove_old_logs(&folder);
    let name = format!("installer-{}.log", &timestamp()[..10]);
    OpenOptions::new().create(true).append(true).open(folder.join(name)).ok()
}

pub fn timestamp() -> String {
    let seconds = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|time| time.as_secs()).unwrap_or(0) as i64;
    let days = seconds.div_euclid(86_400);
    let rest = seconds.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    format!("{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z", rest / 3600, rest % 3600 / 60, rest % 60)
}

pub fn compact_stamp() -> String {
    timestamp().replace(['-', ':'], "").replace('T', "_").trim_end_matches('Z').to_string()
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    let year = yoe + era * 400 + i64::from(month <= 2);
    (year, month, day)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn old_logs_are_removed() {
        let folder = std::env::temp_dir().join(format!("mmc-logs-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        for name in ["installer-2026-01-01.log", "installer-2026-12-21.log", "notes-2026-01-01.log"] {
            std::fs::write(folder.join(name), "x").unwrap();
        }
        let old = std::time::SystemTime::now() - std::time::Duration::from_secs(31 * 86_400);
        for name in ["installer-2026-01-01.log", "notes-2026-01-01.log"] {
            File::options().write(true).open(folder.join(name)).unwrap().set_modified(old).unwrap();
        }
        remove_old_logs(&folder);
        assert!(!folder.join("installer-2026-01-01.log").exists());
        assert!(folder.join("installer-2026-12-21.log").exists() && folder.join("notes-2026-01-01.log").exists());
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn civil_dates_are_right() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(20_808), (2026, 12, 21));
    }
}
