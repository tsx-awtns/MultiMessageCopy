// Nexus Realm
// File: transaction/mod.rs
// Purpose: One lasting record per change of a source folder: what is planned, what was saved, how far it came and whether it was finished.

pub mod change;
pub mod journal;

use crate::configuration::{SavedInstall, data_folder, load_settings};
use crate::engine::{Failure, exit};
use crate::installation::lock::folder_key;
use crate::installation::restore::Restored;
use crate::logging::{compact_stamp, timestamp};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime};

pub const FORMAT_VERSION: u32 = 1;
const KEPT_RECORDS: usize = 20;
const TOLERANCE: Duration = Duration::from_secs(2);

static TESTING: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum State {
    Preparing,
    Prepared,
    Applying,
    Building,
    Verifying,
    Committed,
    RollingBack,
    RolledBack,
    RecoveryRequired,
    Failed,
}

impl State {
    pub fn is_open(self) -> bool {
        !matches!(self, Self::Committed | Self::RolledBack | Self::Failed)
    }

    pub fn may_follow(self, before: Self) -> bool {
        match self {
            Self::Preparing => false,
            Self::Prepared => before == Self::Preparing,
            Self::Applying => matches!(before, Self::Prepared | Self::Building | Self::Applying),
            Self::Building => matches!(before, Self::Applying | Self::Building),
            Self::Verifying => matches!(before, Self::Applying | Self::Verifying),
            Self::Committed => before == Self::Verifying,
            Self::RollingBack => before.is_open(),
            Self::RolledBack => matches!(before, Self::RollingBack | Self::Preparing),
            Self::RecoveryRequired => before == Self::RollingBack,
            Self::Failed => before.is_open(),
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct FileRecord {
    pub path: String,
    #[serde(default)]
    pub size: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct FolderRecord {
    pub existed: bool,
    pub backup: Option<String>,
    pub files: Vec<FileRecord>,
    pub written: Vec<FileRecord>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct SourceRecord {
    pub before: String,
    pub after: String,
    pub files: Vec<String>,
    pub shared: Vec<String>,
    pub saved: Option<String>,
    pub combined: Option<String>,
    pub backup: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PackagesRecord {
    pub existed: bool,
    pub touched: bool,
    pub complete: bool,
    pub state: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ToolRecord {
    pub target: String,
    pub working: String,
    pub aside: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Moment {
    pub state: State,
    pub step: String,
    pub time: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Record {
    pub id: String,
    pub key: String,
    pub sequence: u64,
    pub program: String,
    pub program_version: String,
    pub process: u32,
    pub operation: String,
    pub state: State,
    pub step: String,
    pub started: String,
    pub started_at: u64,
    pub updated: String,
    pub root: String,
    #[serde(default)]
    pub mod_id: String,
    #[serde(default)]
    pub target: String,
    #[serde(default)]
    pub app: Option<String>,
    #[serde(default)]
    pub version_before: Option<String>,
    #[serde(default)]
    pub version_after: Option<String>,
    #[serde(default)]
    pub plugin: Option<FolderRecord>,
    #[serde(default)]
    pub build: Option<FolderRecord>,
    #[serde(default)]
    pub source: Option<SourceRecord>,
    #[serde(default)]
    pub packages: PackagesRecord,
    #[serde(default)]
    pub installs: Option<Vec<SavedInstall>>,
    #[serde(default)]
    pub partial: Option<String>,
    #[serde(default)]
    pub tools: Vec<ToolRecord>,
    #[serde(default)]
    pub problems: Vec<String>,
    #[serde(default)]
    pub history: Vec<Moment>,
}

impl Record {
    pub fn since(&self) -> SystemTime {
        SystemTime::UNIX_EPOCH + Duration::from_secs(self.started_at) - TOLERANCE
    }

    pub fn backups(&self) -> Vec<&str> {
        [&self.plugin, &self.build]
            .into_iter()
            .flatten()
            .filter_map(|folder| folder.backup.as_deref())
            .chain(self.source.as_ref().and_then(|source| source.backup.as_deref()))
            .collect()
    }

    pub fn by_script(&self) -> bool {
        self.program == "script"
    }
}

pub struct Plan<'a> {
    pub operation: &'a str,
    pub root: &'a Path,
    pub mod_id: &'a str,
    pub target: &'a str,
    pub app: Option<&'a str>,
}

pub struct Transaction {
    folder: PathBuf,
    pub record: Record,
}

pub fn transactions_folder() -> PathBuf {
    data_folder().join("transactions")
}

pub fn allow_test_points() {
    TESTING.store(true, Ordering::Relaxed);
}

pub fn point(name: &str) {
    if TESTING.load(Ordering::Relaxed) && std::env::var("MMC_TEST_STOP_AT").is_ok_and(|wanted| wanted == name) {
        std::process::abort();
    }
}

fn random() -> String {
    use std::hash::{BuildHasher, Hasher};
    let hash = std::collections::hash_map::RandomState::new().build_hasher().finish();
    format!("{:08x}", hash as u32)
}

impl Transaction {
    pub fn begin(plan: &Plan) -> Result<Self, Failure> {
        let key = folder_key(plan.root);
        let id = format!("{}-{key}-{}", compact_stamp(), random());
        let now = timestamp();
        let started_at = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).map(|time| time.as_secs()).unwrap_or(0);
        let mut transaction = Self {
            folder: transactions_folder().join(&id),
            record: Record {
                id,
                key,
                sequence: 0,
                program: "setup".into(),
                program_version: crate::VERSION.into(),
                process: std::process::id(),
                operation: plan.operation.into(),
                state: State::Preparing,
                step: "plan".into(),
                started: now.clone(),
                started_at,
                updated: now,
                root: plan.root.to_string_lossy().to_string(),
                mod_id: plan.mod_id.into(),
                target: plan.target.into(),
                app: plan.app.map(String::from),
                version_before: None,
                version_after: None,
                plugin: None,
                build: None,
                source: None,
                packages: PackagesRecord::default(),
                installs: None,
                partial: None,
                tools: Vec::new(),
                problems: Vec::new(),
                history: Vec::new(),
            },
        };
        transaction.save()?;
        point("begin");
        Ok(transaction)
    }

    pub fn of(folder: PathBuf, record: Record) -> Self {
        Self { folder, record }
    }

    pub fn planned(&self, kind: &str) -> PathBuf {
        self.folder.join("files").join(kind)
    }

    pub fn forget_planned(&self) {
        let _ = std::fs::remove_dir_all(self.folder.join("files"));
    }

    pub fn update(&mut self, change: impl FnOnce(&mut Record)) -> Result<(), Failure> {
        change(&mut self.record);
        self.save()
    }

    pub fn announce(&mut self, change: impl FnOnce(&mut Record)) -> Result<(), Failure> {
        self.update(change)?;
        self.save()
    }

    pub fn enter(&mut self, state: State, step: &str) -> Result<(), Failure> {
        if !state.may_follow(self.record.state) {
            return Err(Failure::new(exit::FAILED, format!("The transaction cannot go from {:?} to {state:?}.", self.record.state)));
        }
        point(&format!("before-{step}"));
        let before = (self.record.state, std::mem::replace(&mut self.record.step, step.into()));
        self.record.state = state;
        if let Err(failure) = self.save() {
            (self.record.state, self.record.step) = before;
            return Err(failure);
        }
        point(step);
        Ok(())
    }

    pub fn close(&mut self, restored: &Restored) -> Result<(), Failure> {
        self.record.problems = restored.problems();
        if restored.is_complete() {
            self.enter(State::RolledBack, "rolled-back")
        } else {
            self.enter(State::RecoveryRequired, "recovery-required")
        }
    }

    fn save(&mut self) -> Result<(), Failure> {
        self.record.sequence += 1;
        self.record.updated = timestamp();
        self.record.history.push(Moment {
            state: self.record.state,
            step: self.record.step.clone(),
            time: self.record.updated.clone(),
        });
        self.record.history.dedup_by(|next, earlier| next.state == earlier.state && next.step == earlier.step);
        journal::write(&self.folder, &self.record).map_err(|error| Failure::new(exit::FAILED, format!("The recovery information could not be saved: {error}.")))
    }
}

#[derive(Debug, Clone)]
pub struct Found {
    pub folder: PathBuf,
    pub key: String,
    pub content: Result<Record, journal::Damage>,
}

impl Found {
    pub fn is_open(&self) -> bool {
        match &self.content {
            Ok(record) => record.state.is_open(),
            Err(_) => true,
        }
    }

    pub fn blocks(&self) -> bool {
        match &self.content {
            Ok(record) => record.state.is_open() && record.state != State::Preparing,
            Err(_) => true,
        }
    }
}

pub fn all() -> Vec<Found> {
    let mut found: Vec<Found> = std::fs::read_dir(transactions_folder())
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.path().is_dir() && !crate::platform::is_link(&entry.path()))
        .filter_map(|entry| {
            let name = entry.file_name().to_str()?.to_string();
            let key = journal::key_of(&name)?;
            Some(Found {
                content: journal::read(&entry.path(), &name),
                folder: entry.path(),
                key,
            })
        })
        .collect();
    found.sort_by(|left, right| left.folder.cmp(&right.folder));
    found
}

pub fn open_for(root: &Path) -> Vec<Found> {
    let key = folder_key(root);
    all().into_iter().filter(|found| found.key == key && found.blocks()).collect()
}

pub fn protected_backups() -> Option<Vec<String>> {
    let mut names = Vec::new();
    for found in all().into_iter().filter(Found::is_open) {
        names.extend(found.content.ok()?.backups().into_iter().map(String::from));
    }
    Some(names)
}

pub fn is_protected(protected: &Option<Vec<String>>, path: &Path) -> bool {
    let name = path.file_name().map(|name| name.to_string_lossy().to_string()).unwrap_or_default();
    protected.as_ref().is_none_or(|names| names.contains(&name)) || crate::update::going_back::is_unfinished(path)
}

pub fn prune_records() {
    let closed: Vec<Found> = all().into_iter().filter(|found| !found.is_open()).collect();
    let extra = closed.len().saturating_sub(KEPT_RECORDS.max(load_settings().keep_backups));
    for found in &closed[..extra] {
        let _ = std::fs::remove_dir_all(&found.folder);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn success_needs_the_verification() {
        let all = [
            State::Preparing,
            State::Prepared,
            State::Applying,
            State::Building,
            State::Verifying,
            State::Committed,
            State::RollingBack,
            State::RolledBack,
            State::RecoveryRequired,
            State::Failed,
        ];
        for before in all {
            assert_eq!(State::Committed.may_follow(before), before == State::Verifying);
            for next in all.into_iter().filter(|_| !before.is_open()) {
                assert!(!next.may_follow(before), "{before:?} is final");
            }
        }
        assert!(State::RollingBack.may_follow(State::RollingBack) && State::RollingBack.may_follow(State::RecoveryRequired));
        assert_eq!(serde_json::to_string(&State::RecoveryRequired).unwrap(), "\"RECOVERY_REQUIRED\"");
    }
}
