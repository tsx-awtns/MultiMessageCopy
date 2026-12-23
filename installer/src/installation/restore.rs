// Nexus Realm
// File: installation/restore.rs
// Purpose: Remembers a folder file by file and puts it back exactly: tries every file, removes only what this run created and reports what is still open.

use crate::engine::{Failure, exit};
use crate::installation::files::copy_folder;
use crate::logging::Progress;
use crate::platform::is_link;
use crate::update::local_changes::shown;
use crate::verification::sha256_file;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub const TRIES: usize = 6;
const PAUSE: Duration = Duration::from_millis(400);
const TOLERANCE: Duration = Duration::from_secs(2);
const NAMED: usize = 20;

#[derive(Debug, Default)]
pub struct Restored {
    pub done: usize,
    pub open: Vec<(String, String)>,
    pub foreign: Vec<String>,
}

impl Restored {
    pub fn is_complete(&self) -> bool {
        self.open.is_empty()
    }

    pub fn fail(&mut self, name: impl Into<String>, reason: impl ToString) {
        self.open.push((name.into(), reason.to_string()));
    }

    pub fn join(mut self, other: Self) -> Self {
        self.done += other.done;
        self.open.extend(other.open);
        self.foreign.extend(other.foreign);
        self
    }

    pub fn names(&self) -> String {
        shown(&self.open.iter().map(|(name, _)| name.clone()).collect::<Vec<_>>())
    }

    pub fn report(&self, progress: &Progress) {
        for (name, reason) in self.open.iter().take(NAMED) {
            progress.error(format!("Rollback: {name} could not be restored: {reason}"));
        }
        if !self.foreign.is_empty() {
            progress.info(format!("These files are not from this run, so they were left alone: {}", shown(&self.foreign)));
        }
    }

    pub fn failure(&self) -> Failure {
        let start = if self.done > 0 {
            "The rollback is only partly complete."
        } else {
            "The rollback failed."
        };
        Failure::new(
            exit::ROLLBACK,
            format!("{start} Not restored: {}. All backups were kept. Read the messages above.", self.names()),
        )
    }
}

pub fn repeat(mut round: impl FnMut() -> Restored) -> Restored {
    let mut done = 0;
    for attempt in 1.. {
        let mut found = round();
        done += found.done;
        if found.is_complete() || attempt == TRIES {
            found.done = done;
            return found;
        }
        std::thread::sleep(PAUSE);
    }
    unreachable!()
}

#[derive(Debug, PartialEq, Eq)]
struct Entry {
    size: u64,
    modified: Option<SystemTime>,
    sha256: String,
}

#[derive(Debug, Default)]
pub struct Content {
    files: BTreeMap<PathBuf, Entry>,
    folders: BTreeSet<PathBuf>,
}

impl Content {
    pub fn read(root: &Path) -> std::io::Result<Self> {
        let mut found = Self::default();
        if root.is_dir() {
            found.collect(root, Path::new(""))?;
        }
        Ok(found)
    }

    fn collect(&mut self, root: &Path, inner: &Path) -> std::io::Result<()> {
        for entry in std::fs::read_dir(root.join(inner))? {
            let entry = entry?;
            let kind = entry.file_type()?;
            let name = inner.join(entry.file_name());
            if kind.is_symlink() {
                continue;
            }
            if kind.is_dir() {
                self.collect(root, &name)?;
                self.folders.insert(name);
            } else {
                let meta = entry.metadata()?;
                let sha256 = sha256_file(&entry.path())?;
                self.files.insert(
                    name,
                    Entry {
                        size: meta.len(),
                        modified: meta.modified().ok(),
                        sha256,
                    },
                );
            }
        }
        Ok(())
    }

    pub fn same_files(&self, other: &Self) -> bool {
        self.folders == other.folders
            && self.files.len() == other.files.len()
            && self
                .files
                .iter()
                .zip(&other.files)
                .all(|((name, entry), (copy, copied))| name == copy && entry.sha256 == copied.sha256)
    }
}

pub struct SavedFolder {
    pub folder: PathBuf,
    existed: bool,
    content: Content,
    since: SystemTime,
}

impl SavedFolder {
    pub fn save(from: &Path, to: &Path) -> Result<Self, Failure> {
        let since = SystemTime::now() - TOLERANCE;
        let existed = from.is_dir();
        let failed = |error: std::io::Error| Failure::new(exit::FAILED, format!("The backup failed: {error}. Nothing was changed."));
        if existed {
            copy_folder(from, to).map_err(failed)?;
        }
        let content = Content::read(from).map_err(failed)?;
        if !Content::read(to).map_err(failed)?.same_files(&content) {
            return Err(Failure::new(exit::FAILED, "Files are missing in the backup. Nothing was changed."));
        }
        Ok(Self {
            folder: to.to_path_buf(),
            existed,
            content,
            since,
        })
    }

    pub fn of_backup(backup: Option<&Path>, since: &Self) -> std::io::Result<Self> {
        Ok(Self {
            folder: backup.map(Path::to_path_buf).unwrap_or_default(),
            existed: backup.is_some(),
            content: backup.map(Content::read).transpose()?.unwrap_or_default(),
            since: since.since,
        })
    }

    pub fn existed(&self) -> bool {
        self.existed
    }

    pub fn put_back(&self, target: &Path, label: &str) -> Restored {
        repeat(|| self.round(target, label))
    }

    fn round(&self, target: &Path, label: &str) -> Restored {
        let mut found = Restored::default();
        let shown = |name: &Path| format!("{label}/{}", name.to_string_lossy().replace('\\', "/"));
        if self.existed
            && let Err(error) = std::fs::create_dir_all(target)
        {
            found.fail(label, error);
        }
        for name in &self.content.folders {
            if let Err(error) = std::fs::create_dir_all(target.join(name)) {
                found.fail(shown(name), error);
            }
        }
        for (name, entry) in &self.content.files {
            let path = target.join(name);
            if same_content(&path, entry) && same_time(&path, entry) {
                continue;
            }
            let copied = write_back(&self.folder.join(name), &path);
            if same_content(&path, entry) {
                found.done += 1;
            } else {
                found.fail(shown(name), copied.err().map_or_else(|| "it is not as before".to_string(), |error| error.to_string()));
            }
        }
        if target.is_dir()
            && !is_link(target)
            && let Err(error) = self.remove_new(target, Path::new(""), &shown, &mut found)
        {
            found.fail(label, error);
        }
        if !self.existed {
            let _ = std::fs::remove_dir(target);
        }
        found
    }

    fn is_new(&self, path: &Path) -> bool {
        std::fs::symlink_metadata(path).and_then(|meta| meta.created()).is_ok_and(|created| created >= self.since)
    }

    fn remove_new(&self, target: &Path, inner: &Path, shown: &dyn Fn(&Path) -> String, found: &mut Restored) -> std::io::Result<()> {
        for entry in std::fs::read_dir(target.join(inner))? {
            let path = entry?.path();
            let name = inner.join(path.file_name().unwrap_or_default());
            let folder = path.is_dir();
            if folder && !is_link(&path) {
                self.remove_new(target, &name, shown, found)?;
                if !self.content.folders.contains(&name) && self.is_new(&path) && std::fs::remove_dir(&path).is_ok() {
                    found.done += 1;
                }
                continue;
            }
            if self.content.files.contains_key(&name) {
                continue;
            }
            if !self.is_new(&path) {
                found.foreign.push(shown(&name));
                continue;
            }
            match if folder { std::fs::remove_dir(&path) } else { std::fs::remove_file(&path) } {
                Ok(()) => found.done += 1,
                Err(error) => found.fail(shown(&name), error),
            }
        }
        Ok(())
    }
}

fn same_content(path: &Path, entry: &Entry) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.is_file() && meta.len() == entry.size) && sha256_file(path).is_ok_and(|now| now == entry.sha256)
}

fn same_time(path: &Path, entry: &Entry) -> bool {
    let now = std::fs::metadata(path).and_then(|meta| meta.modified()).ok();
    match (now, entry.modified) {
        (Some(now), Some(before)) => now.duration_since(before).unwrap_or_else(|error| error.duration()) <= TOLERANCE,
        _ => true,
    }
}

#[allow(clippy::permissions_set_readonly_false)]
pub fn write_back(from: &Path, to: &Path) -> std::io::Result<()> {
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent)?;
    }
    if let Ok(meta) = std::fs::metadata(to)
        && meta.permissions().readonly()
    {
        let mut permissions = meta.permissions();
        permissions.set_readonly(false);
        std::fs::set_permissions(to, permissions)?;
    }
    std::fs::copy(from, to).map(drop)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::fs::{File, OpenOptions};
    use std::os::windows::fs::OpenOptionsExt;

    struct Folder(PathBuf);

    impl Folder {
        fn new(name: &str) -> Self {
            let root = std::env::temp_dir().join(format!("mmc-restore-{name}-{}", std::process::id()));
            let _ = std::fs::remove_dir_all(&root);
            let folder = Self(root);
            for file in ["a.js", "b.js", "c.js", "deep/d.js"] {
                folder.write(file, "old");
            }
            std::fs::create_dir_all(folder.dist().join("empty")).unwrap();
            folder
        }

        fn dist(&self) -> PathBuf {
            self.0.join("dist")
        }

        fn write(&self, name: &str, text: &str) {
            let path = self.dist().join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }

        fn save(&self) -> SavedFolder {
            SavedFolder::save(&self.dist(), &self.0.join("backup")).unwrap_or_else(|failure| panic!("{}", failure.message))
        }

        fn lock(&self, name: &str) -> File {
            OpenOptions::new().read(true).share_mode(1).open(self.dist().join(name)).unwrap()
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn open(found: &Restored) -> Vec<&str> {
        found.open.iter().map(|(name, _)| name.as_str()).collect()
    }

    #[test]
    fn a_folder_is_exactly_as_before() {
        let folder = Folder::new("exact");
        let before = Content::read(&folder.dist()).unwrap();
        let saved = folder.save();
        folder.write("a.js", "new");
        folder.write("extra/new.js", "new");
        std::fs::remove_dir_all(folder.dist().join("deep")).unwrap();
        std::fs::remove_dir(folder.dist().join("empty")).unwrap();
        let found = saved.put_back(&folder.dist(), "dist");
        assert!(found.is_complete(), "{:?}", found.open);
        let after = Content::read(&folder.dist()).unwrap();
        assert!(before.same_files(&after) && !folder.dist().join("extra").exists());
    }

    #[test]
    fn locked_files_do_not_stop_the_others() {
        let folder = Folder::new("locked");
        let saved = folder.save();
        for name in ["a.js", "b.js", "c.js", "deep/d.js"] {
            folder.write(name, "new");
        }
        let locks = [folder.lock("a.js"), folder.lock("b.js")];
        let found = saved.put_back(&folder.dist(), "dist");
        assert_eq!(open(&found), ["dist/a.js", "dist/b.js"]);
        assert!(
            found
                .failure()
                .message
                .starts_with("The rollback is only partly complete. Not restored: dist/a.js, dist/b.js.")
        );
        assert_eq!(std::fs::read_to_string(folder.dist().join("deep/d.js")).unwrap(), "old");
        drop(locks);
        assert!(saved.put_back(&folder.dist(), "dist").is_complete());
        assert_eq!(std::fs::read_to_string(folder.dist().join("a.js")).unwrap(), "old");
    }

    #[test]
    fn a_lock_that_ends_soon_is_waited_for() {
        let folder = Folder::new("short");
        let saved = folder.save();
        folder.write("a.js", "new");
        let lock = folder.lock("a.js");
        let end = std::thread::spawn(move || {
            std::thread::sleep(PAUSE * 2);
            drop(lock);
        });
        assert!(saved.put_back(&folder.dist(), "dist").is_complete());
        end.join().unwrap();
    }

    #[test]
    fn files_of_others_stay() {
        let folder = Folder::new("foreign");
        let own = folder.0.join("own.txt");
        std::fs::write(&own, "mine").unwrap();
        std::thread::sleep(TOLERANCE + Duration::from_millis(100));
        let saved = folder.save();
        std::fs::rename(&own, folder.dist().join("own.txt")).unwrap();
        let found = saved.put_back(&folder.dist(), "dist");
        assert!(found.is_complete() && found.foreign == ["dist/own.txt"]);
        assert!(folder.dist().join("own.txt").exists());
    }

    #[test]
    fn a_folder_that_was_not_there_is_removed_again() {
        let folder = Folder::new("none");
        std::fs::remove_dir_all(folder.dist()).unwrap();
        let saved = folder.save();
        folder.write("new.js", "new");
        assert!(saved.put_back(&folder.dist(), "dist").is_complete());
        assert!(!folder.dist().exists());
    }
}
