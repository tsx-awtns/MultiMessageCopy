// Nexus Realm
// File: privacy/mod.rs
// Purpose: The privacy documents shipped inside Setup, and the logs, backups, temporary files and private tools it can delete.

use crate::configuration::{backup_root, data_folder};
use crate::definitions;
use crate::detection::tools::managed_folder;
use crate::engine::Failure;
use crate::language;
use crate::platform::is_link;
use serde::Deserialize;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Block {
    P(String),
    Ul(Vec<String>),
}

#[derive(Debug, Deserialize)]
pub struct Section {
    pub title: String,
    pub blocks: Vec<Block>,
}

#[derive(Debug, Deserialize)]
pub struct Document {
    pub title: String,
    pub intro: String,
    pub sections: Vec<Section>,
}

#[derive(Debug, Deserialize)]
pub struct Texts {
    pub name: String,
    pub policy: Document,
    pub setup: Document,
}

#[derive(Debug, Deserialize)]
pub struct Info {
    pub version: String,
    pub date: String,
}

pub fn info() -> &'static Info {
    static INFO: OnceLock<Info> = OnceLock::new();
    INFO.get_or_init(|| serde_json::from_str(include_str!("../../../privacy/document.json")).expect("document.json is valid"))
}

pub fn texts(code: &str) -> &'static Texts {
    static ENGLISH: OnceLock<Texts> = OnceLock::new();
    static TRANSLATED: OnceLock<Option<Texts>> = OnceLock::new();
    let english = || ENGLISH.get_or_init(|| read(include_str!("../../../privacy/en.json")));
    if code == language::ENGLISH {
        return english();
    }
    TRANSLATED
        .get_or_init(|| language::LANGUAGES.iter().find(|item| item.code == language::current()).map(|item| read(item.privacy)))
        .as_ref()
        .unwrap_or_else(english)
}

fn read(text: &str) -> Texts {
    serde_json::from_str(text).expect("the privacy text is valid")
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    Logs,
    Backups,
    Records,
    Temporary,
    Tools,
}

pub const KINDS: [Kind; 5] = [Kind::Logs, Kind::Backups, Kind::Records, Kind::Temporary, Kind::Tools];

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Amount {
    pub count: usize,
    pub bytes: u64,
}

impl Kind {
    pub fn folder(self) -> PathBuf {
        match self {
            Self::Logs => crate::logging::log_folder(),
            Self::Backups => backup_root(),
            Self::Records => crate::transaction::transactions_folder(),
            Self::Temporary => std::env::temp_dir(),
            Self::Tools => managed_folder(),
        }
    }

    fn owns(self, name: &str) -> bool {
        let word = |text: &str| !text.is_empty() && text.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        match self {
            Self::Logs => crate::logging::is_log(name),
            Self::Backups => {
                let plugin = &definitions::get().plugin.name;
                name.strip_prefix(&format!("{plugin}-")).is_some_and(word)
                    || definitions::get().apps.iter().any(|app| {
                        name.strip_prefix(&format!("{}-state-", app.id))
                            .and_then(|rest| rest.strip_suffix(".json"))
                            .is_some_and(word)
                    })
            }
            Self::Records => name.strip_prefix("closed-").is_some_and(word) || crate::transaction::journal::key_of(name).is_some(),
            Self::Temporary => ["mmc-page-", "mmc-update-", "mmc-work-"].iter().any(|prefix| name.strip_prefix(prefix).is_some_and(word)),
            Self::Tools => definitions::get().tools.items.iter().any(|tool| {
                [format!("{}-", tool.id), format!("new-{}-", tool.id)]
                    .iter()
                    .any(|prefix| name.starts_with(prefix.as_str()))
            }),
        }
    }

    fn items(self) -> Vec<PathBuf> {
        std::fs::read_dir(self.folder())
            .into_iter()
            .flatten()
            .flatten()
            .filter(|entry| entry.file_name().to_str().is_some_and(|name| self.owns(name)))
            .filter(|entry| {
                self != Self::Temporary
                    || entry
                        .metadata()
                        .and_then(|meta| meta.modified())
                        .is_ok_and(|time| time.elapsed().is_ok_and(|age| age.as_secs() > 86_400))
            })
            .map(|entry| entry.path())
            .chain(if self == Self::Records { crate::diagnosis::reports() } else { Vec::new() })
            .filter(|path| !is_link(path))
            .collect()
    }

    pub fn amount(self) -> Amount {
        let items = self.items();
        Amount {
            count: items.len(),
            bytes: items.iter().map(|path| size(path)).sum(),
        }
    }

    pub fn delete(self) -> Result<Amount, Failure> {
        if !crate::installation::lock::nothing_runs() {
            return Err(Failure::refused("An installation is running. Wait until it is done. Nothing was deleted."));
        }
        let mut failed = 0;
        let protected = crate::transaction::protected_backups();
        let open: Vec<PathBuf> = crate::transaction::all().into_iter().filter(|found| found.is_open()).map(|found| found.folder).collect();
        let is_needed = |path: &Path| match self {
            Self::Backups => crate::transaction::is_protected(&protected, path),
            Self::Records => open.iter().any(|folder| folder == path),
            _ => false,
        };
        for path in self.items().into_iter().filter(|path| !is_needed(path)) {
            let done = if path.is_dir() { std::fs::remove_dir_all(&path) } else { std::fs::remove_file(&path) };
            failed += usize::from(done.is_err());
        }
        if failed > 0 {
            return Err(Failure::new(
                crate::engine::exit::FAILED,
                format!("{failed} items are in use and could not be deleted. Close other programs and try again."),
            ));
        }
        Ok(self.amount())
    }
}

fn size(path: &Path) -> u64 {
    if is_link(path) {
        return 0;
    }
    if !path.is_dir() {
        return std::fs::metadata(path).map(|meta| meta.len()).unwrap_or(0);
    }
    std::fs::read_dir(path).map(|entries| entries.flatten().map(|entry| size(&entry.path())).sum()).unwrap_or(0)
}

pub fn known_folders() -> [PathBuf; 2] {
    [data_folder(), crate::configuration::local_folder()]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_languages_have_the_same_shape() {
        let shape = |texts: &Texts| {
            [&texts.policy, &texts.setup].map(|document| {
                let blocks = |section: &Section| {
                    section
                        .blocks
                        .iter()
                        .map(|block| if let Block::Ul(items) = block { items.len() } else { 0 })
                        .collect::<Vec<_>>()
                };
                document.sections.iter().map(blocks).collect::<Vec<_>>()
            })
        };
        for item in language::LANGUAGES {
            assert_eq!(shape(&read(item.privacy)), shape(texts(language::ENGLISH)), "{}", item.code);
        }
        assert!(!info().version.is_empty() && info().date.len() == 10);
    }

    #[test]
    fn only_own_files_are_named() {
        assert!(Kind::Logs.owns("installer-2026-12-22.log") && !Kind::Logs.owns("discord.log"));
        assert!(Kind::Backups.owns("MultiMessageCopy-a976390742ad-20261222_101010"));
        assert!(Kind::Backups.owns("vesktop-state-20261222_101010.json") && !Kind::Backups.owns("settings.json"));
        assert!(Kind::Temporary.owns("mmc-work-12-1a") && !Kind::Temporary.owns("mmc-notes") && !Kind::Temporary.owns("other"));
        assert!(Kind::Tools.owns("node-24.24.0") && Kind::Tools.owns("git-2.56.1") && !Kind::Tools.owns("python-3"));
    }
}
