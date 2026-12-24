// Nexus Realm
// File: installation/lock.rs
// Purpose: Lets only one program at a time change a source folder. Windows frees the lock when the program ends, even after a crash.

use crate::configuration::{data_folder, installation_id};
use crate::engine::{Failure, exit};
use crate::platform::processes::{self, RunningProcess};
use crate::platform::real_path;
use std::fs::{File, OpenOptions};
use std::path::{Path, PathBuf};
use std::time::Duration;

const OLD_WORK_FOLDER: &str = "mmc-setup-";
const INSTALLER_NAME: &str = "multimessagecopy-setup";

pub struct FolderLock(#[allow(dead_code)] Vec<File>);

pub fn folder_key(root: &Path) -> String {
    installation_id("lock", "", &real_path(root))
}

pub fn folder_keys(root: &Path) -> Vec<String> {
    let mut keys = vec![folder_key(root), installation_id("lock", "", root)];
    keys.dedup();
    keys
}

pub fn lock_file(key: &str) -> PathBuf {
    data_folder().join("locks").join(format!("{key}.lock"))
}

fn installer_without_lock(temp: &Path, running: impl FnOnce() -> Vec<RunningProcess>) -> bool {
    let ids: Vec<u32> = std::fs::read_dir(temp)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| entry.file_name().to_str()?.strip_prefix(OLD_WORK_FOLDER)?.split('-').next()?.parse().ok())
        .collect();
    !ids.is_empty()
        && running()
            .iter()
            .any(|process| ids.contains(&process.id) && process.name.to_lowercase().starts_with(INSTALLER_NAME))
}

fn busy() -> Failure {
    Failure::new(
        exit::REFUSED,
        "Another installation is already running for this folder. Wait until it is done. Nothing was changed.",
    )
}

fn open(path: &Path) -> std::io::Result<File> {
    let mut options = OpenOptions::new();
    options.create(true).truncate(false).write(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(&mut options, 0);
    options.open(path)
}

pub fn nothing_runs() -> bool {
    std::fs::read_dir(data_folder().join("locks"))
        .into_iter()
        .flatten()
        .flatten()
        .all(|entry| open(&entry.path()).is_ok())
}

pub fn is_busy(root: &Path) -> bool {
    folder_keys(root).iter().map(|key| lock_file(key)).any(|file| file.exists() && open(&file).is_err())
}

impl FolderLock {
    pub fn take(root: &Path) -> Result<Self, Failure> {
        let files = folder_keys(root).iter().map(|key| Self::take_file(&lock_file(key))).collect::<Result<_, _>>()?;
        let lock = Self(files);
        if installer_without_lock(&std::env::temp_dir(), processes::list) {
            Err(busy())
        } else {
            Ok(lock)
        }
    }

    fn take_file(path: &Path) -> Result<File, Failure> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        for _ in 0..5 {
            if let Ok(file) = open(path) {
                return Ok(file);
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        Err(busy())
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn installers_without_the_lock_are_noticed() {
        let temp = std::env::temp_dir().join(format!("mmc-old-{}", std::process::id()));
        let process = |id, name: &str| RunningProcess {
            id,
            parent: 0,
            name: name.into(),
            path: None,
            started: None,
        };
        std::fs::create_dir_all(temp.join("mmc-work-7-1a")).unwrap();
        assert!(!installer_without_lock(&temp, || vec![process(7, "MultiMessageCopy-Setup.exe")]));
        std::fs::create_dir_all(temp.join("mmc-setup-42-1a")).unwrap();
        assert!(installer_without_lock(&temp, || vec![process(42, "MultiMessageCopy-Setup (1).exe")]));
        assert!(!installer_without_lock(&temp, || vec![
            process(42, "notepad.exe"),
            process(43, "MultiMessageCopy-Setup.exe")
        ]));
        assert!(!installer_without_lock(&temp, Vec::new));
        let _ = std::fs::remove_dir_all(temp);
    }

    #[test]
    fn only_one_change_at_a_time() {
        let path = std::env::temp_dir().join(format!("mmc-lock-{}", std::process::id())).join("a.lock");
        let first = FolderLock::take_file(&path).unwrap_or_else(|failure| panic!("{}", failure.message));
        assert_eq!(FolderLock::take_file(&path).err().map(|failure| failure.code), Some(exit::REFUSED));
        drop(first);
        assert!(FolderLock::take_file(&path).is_ok());
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}
