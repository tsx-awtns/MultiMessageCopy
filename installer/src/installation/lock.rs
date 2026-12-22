// Nexus Realm
// File: installation/lock.rs
// Purpose: Lets only one program at a time change a source folder. Windows frees the lock when the program ends, even after a crash.

use crate::configuration::{data_folder, installation_id};
use crate::engine::{Failure, exit};
use std::fs::{File, OpenOptions};
use std::path::{Path, PathBuf};
use std::time::Duration;

pub struct FolderLock(#[allow(dead_code)] File);

pub fn lock_file(root: &Path) -> PathBuf {
    data_folder().join("locks").join(format!("{}.lock", installation_id("lock", "", root)))
}

fn open(path: &Path) -> std::io::Result<File> {
    let mut options = OpenOptions::new();
    options.create(true).truncate(false).write(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(&mut options, 0);
    options.open(path)
}

impl FolderLock {
    pub fn take(root: &Path) -> Result<Self, Failure> {
        Self::take_file(&lock_file(root))
    }

    fn take_file(path: &Path) -> Result<Self, Failure> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        for _ in 0..5 {
            if let Ok(file) = open(path) {
                return Ok(Self(file));
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        Err(Failure::new(
            exit::REFUSED,
            "Another installation is already running for this folder. Wait until it is done. Nothing was changed.",
        ))
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn only_one_change_at_a_time() {
        let path = std::env::temp_dir().join(format!("mmc-lock-{}", std::process::id())).join("a.lock");
        let first = FolderLock::take_file(&path).unwrap_or_else(|failure| panic!("{}", failure.message));
        assert_eq!(FolderLock::take_file(&path).err().expect("the second one waits").code, exit::REFUSED);
        drop(first);
        assert!(FolderLock::take_file(&path).is_ok());
        let _ = std::fs::remove_dir_all(path.parent().unwrap());
    }
}
