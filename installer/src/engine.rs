// Nexus Realm
// File: engine.rs
// Purpose: The operations of the installer and their results, used the same way by the window, the command line and the plugin.

use crate::detection::{self, Detection, Installation};
use crate::logging::Progress;
use crate::update::release::ReleaseSource;
use serde::Serialize;
use std::path::PathBuf;

pub mod exit {
    pub const OK: i32 = 0;
    pub const FAILED: i32 = 1;
    pub const USAGE: i32 = 2;
    pub const NOT_FOUND: i32 = 3;
    pub const REFUSED: i32 = 4;
    pub const DOWNLOAD: i32 = 5;
    pub const BUILD: i32 = 6;
    pub const ROLLBACK: i32 = 7;
    pub const CANCELLED: i32 = 8;
    pub const RECOVERY: i32 = 9;
    pub const UP_TO_DATE: i32 = 10;
}

#[derive(Debug, Clone, Serialize)]
pub struct Failure {
    pub code: i32,
    pub message: String,
}

impl Failure {
    pub fn new(code: i32, message: impl Into<String>) -> Self {
        Self { code, message: message.into() }
    }

    pub fn refused(message: impl Into<String>) -> Self {
        Self::new(exit::REFUSED, message)
    }
}

impl From<std::io::Error> for Failure {
    fn from(error: std::io::Error) -> Self {
        Self::new(exit::FAILED, error.to_string())
    }
}

#[derive(Debug, Clone, Serialize, Default)]
pub struct Outcome {
    pub ok: bool,
    pub code: i32,
    pub message: String,
    pub installation_id: Option<String>,
    pub version: Option<String>,
    pub previous_version: Option<String>,
    pub backup: Option<PathBuf>,
    pub notes: Vec<String>,
}

impl Outcome {
    pub fn success(message: impl Into<String>) -> Self {
        Self {
            ok: true,
            code: exit::OK,
            message: message.into(),
            ..Default::default()
        }
    }

    pub fn from_failure(failure: Failure) -> Self {
        Self {
            ok: false,
            code: failure.code,
            message: failure.message,
            ..Default::default()
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Operation {
    Install,
    Update,
    Repair,
    Rollback,
    Uninstall,
    Verify,
    UpdateMod,
    UpdateTools,
}

impl Operation {
    pub fn label(self) -> &'static str {
        match self {
            Self::Install => "Install",
            Self::Update => "Update",
            Self::Repair => "Repair",
            Self::Rollback => "Roll back",
            Self::Uninstall => "Uninstall",
            Self::Verify => "Verify",
            Self::UpdateMod => "Update the client mod",
            Self::UpdateTools => "Update the build tools",
        }
    }
}

#[derive(Debug, Clone)]
pub struct Options {
    pub close_clients: bool,
    pub restart: bool,
    pub allow_downgrade: bool,
    pub force: bool,
    pub setup_tools: bool,
    pub replace_mod: bool,
    pub update_mod: bool,
    pub update_tools: Vec<String>,
    pub release: ReleaseSource,
}

impl Default for Options {
    fn default() -> Self {
        Self {
            close_clients: false,
            restart: false,
            allow_downgrade: false,
            force: false,
            setup_tools: false,
            replace_mod: false,
            update_mod: false,
            update_tools: Vec::new(),
            release: ReleaseSource::official(),
        }
    }
}

#[derive(Debug, Clone)]
pub struct NewTarget {
    pub target: String,
    pub app: Option<String>,
    pub mod_id: String,
    pub source: Option<PathBuf>,
    pub new_source_parent: Option<PathBuf>,
    pub client: Option<String>,
}

pub fn detect(extra: &[PathBuf]) -> Detection {
    detection::detect(extra)
}

pub fn find(detection: &Detection, id: &str) -> Result<Installation, Failure> {
    if !(id.len() == 12 && id.chars().all(|c| c.is_ascii_hexdigit())) {
        return Err(Failure::new(exit::USAGE, "An installation ID has 12 characters from 0-9 and a-f."));
    }
    detection
        .find(id)
        .cloned()
        .ok_or_else(|| Failure::new(exit::NOT_FOUND, format!("There is no installation with the ID {id}. Run --detect to list them.")))
}

pub fn run(operation: Operation, id: &str, options: &Options, progress: &Progress) -> Outcome {
    let detection = detect(&[]);
    let mut installation = match find(&detection, id) {
        Ok(installation) => installation,
        Err(failure) => return Outcome::from_failure(failure),
    };
    if operation != Operation::Verify {
        crate::recovery::discard_unstarted();
    }
    let _lock = if operation == Operation::Verify {
        None
    } else {
        match crate::installation::lock::FolderLock::take(&installation.source.root) {
            Ok(lock) => Some(lock),
            Err(failure) => return finish(Err(failure), Some(id), progress),
        }
    };
    if !matches!(operation, Operation::Verify | Operation::UpdateTools)
        && let Err(failure) = crate::recovery::guard(&installation.source.root)
    {
        return finish(Err(failure), Some(id), progress);
    }
    if let Some(source) = detection::sources::read_source(&installation.source.root) {
        installation.source = source;
    }
    let result = match operation {
        Operation::Install | Operation::Update => crate::update::update(&detection, &installation, options, progress),
        Operation::Repair => crate::repair::repair(&detection, &installation, options, progress),
        Operation::Rollback => crate::rollback::rollback(&detection, &installation, options, progress),
        Operation::Uninstall => crate::uninstall::uninstall(&detection, &installation, options, progress),
        Operation::UpdateMod => crate::update::client_mod::update(&detection, &installation, options, progress),
        Operation::UpdateTools => crate::environment::update_tools(options, progress),
        Operation::Verify => Ok(crate::verification::report(&detection, &installation)),
    };
    let result = result.map(|mut outcome| {
        if matches!(operation, Operation::Rollback | Operation::UpdateMod) && outcome.code == exit::OK && installation.target == "web" {
            let next = crate::browser::look(&installation.source, &installation.id).next_step();
            outcome.notes.extend(next.map(String::from));
        }
        outcome
    });
    finish(result, Some(&installation.id), progress)
}

pub fn install_new(request: &NewTarget, options: &Options, progress: &Progress) -> Outcome {
    let result = crate::installation::install_new(request, options, progress);
    finish(result, None, progress)
}

pub fn recover(id: &str, roots: &[PathBuf], choice: crate::recovery::Choice, options: &Options, progress: &Progress) -> Outcome {
    finish(crate::recovery::recover(id, roots, choice, options, progress), None, progress)
}

pub fn source_roots(detection: &Detection) -> Vec<PathBuf> {
    detection.sources.iter().map(|source| source.root.clone()).collect()
}

pub fn finish(result: Result<Outcome, Failure>, id: Option<&str>, progress: &Progress) -> Outcome {
    let mut outcome = match result {
        Ok(outcome) => outcome,
        Err(failure) => Outcome::from_failure(failure),
    };
    if outcome.installation_id.is_none() {
        outcome.installation_id = id.map(String::from);
    }
    if outcome.ok {
        progress.ok(outcome.message.clone())
    } else {
        progress.error(outcome.message.clone())
    }
    outcome
}
