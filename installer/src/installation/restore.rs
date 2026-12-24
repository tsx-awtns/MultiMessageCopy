// Nexus Realm
// File: installation/restore.rs
// Purpose: Remembers a folder file by file and puts it back: tries every file, removes only files that Setup itself wrote and reports what is still open or of unknown origin.

use crate::configuration::backup_root;
use crate::engine::{Failure, exit};
use crate::installation::files::copy_folder;
use crate::logging::Progress;
use crate::platform::is_link;
use crate::transaction::{FileRecord, FolderRecord};
use crate::update::local_changes::shown;
use crate::verification::sha256_file;
use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub const TRIES: usize = 6;
const PAUSE: Duration = Duration::from_millis(400);
const TOLERANCE: Duration = Duration::from_secs(2);
const NAMED: usize = 20;
pub const DAMAGED: &str = "its backup is missing or damaged";

#[derive(Debug, Default)]
pub struct Restored {
    pub done: usize,
    pub open: Vec<(String, String)>,
    pub foreign: Vec<String>,
    pub unsure: Vec<String>,
}

impl Restored {
    pub fn is_complete(&self) -> bool {
        self.open.is_empty() && self.unsure.is_empty()
    }

    pub fn fail(&mut self, name: impl Into<String>, reason: impl ToString) {
        self.open.push((name.into(), reason.to_string()));
    }

    pub fn join(mut self, other: Self) -> Self {
        self.done += other.done;
        self.open.extend(other.open);
        self.foreign.extend(other.foreign);
        self.unsure.extend(other.unsure);
        self
    }

    pub fn problems(&self) -> Vec<String> {
        let open = self.open.iter().map(|(name, reason)| format!("{name}: {reason}"));
        open.chain(self.unsure.iter().map(|name| format!("{name}: another program changed it"))).collect()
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
        if !self.unsure.is_empty() {
            let names = self.unsure.iter().take(NAMED).cloned().collect::<Vec<_>>().join(", ");
            let more = self.unsure.len().saturating_sub(NAMED);
            progress.warn(unsure_text(&if more > 0 { format!("{names} (+{more})") } else { names }));
        }
    }

    pub fn failure(&self) -> Failure {
        if self.open.is_empty() {
            return Failure::new(
                exit::ROLLBACK,
                format!("The rollback is only partly complete. {} Read the messages above.", unsure_text(&shown(&self.unsure))),
            );
        }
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

fn unsure_text(names: &str) -> String {
    format!("It is not certain whether these files are from this run, so they were left alone: {names}. All backups were kept.")
}

pub fn repeat(mut round: impl FnMut() -> Restored) -> Restored {
    let mut done = 0;
    for attempt in 1.. {
        let mut found = round();
        done += found.done;
        if found.open.is_empty() || attempt == TRIES {
            found.done = done;
            return found;
        }
        std::thread::sleep(PAUSE);
    }
    unreachable!()
}

pub fn repeat_io(mut attempt: impl FnMut() -> std::io::Result<()>) -> std::io::Result<()> {
    for _ in 1..TRIES {
        if attempt().is_ok() {
            return Ok(());
        }
        std::thread::sleep(PAUSE);
    }
    attempt()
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

    pub fn remove_from(&self, target: &Path) -> std::io::Result<()> {
        for name in self.files.keys() {
            std::fs::remove_file(target.join(name))?;
        }
        for name in self.folders.iter().rev().map(PathBuf::as_path).chain([Path::new("")]) {
            let _ = std::fs::remove_dir(target.join(name));
        }
        Ok(())
    }

    pub fn records(&self) -> Vec<FileRecord> {
        self.files
            .iter()
            .map(|(name, entry)| FileRecord {
                path: key_of(name),
                size: entry.size,
                sha256: entry.sha256.clone(),
            })
            .collect()
    }

    pub fn is(&self, records: &[FileRecord]) -> bool {
        self.files.len() == records.len()
            && records.iter().all(|record| {
                self.files
                    .get(&record.path.split('/').collect::<PathBuf>())
                    .is_some_and(|entry| entry.sha256 == record.sha256 && entry.size == record.size)
            })
    }

    pub fn hash_of(&self, name: &Path) -> Option<&str> {
        self.files.get(name).map(|entry| entry.sha256.as_str())
    }

    pub fn names(&self) -> impl Iterator<Item = &PathBuf> {
        self.files.keys()
    }

    pub fn bytes(&self) -> u64 {
        self.files.values().map(|entry| entry.size).sum()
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

pub type Written = BTreeMap<PathBuf, String>;

pub const PART: &str = ".mmc-part";

pub struct SavedFolder {
    folder: PathBuf,
    existed: bool,
    content: Content,
    since: SystemTime,
    written: Written,
    planned: PathBuf,
}

pub fn save_folder(from: &Path, to: &Path) -> Result<Content, Failure> {
    let failed = |error: std::io::Error| Failure::new(exit::FAILED, format!("The backup failed: {error}. Nothing was changed."));
    copy_folder(from, to).map_err(failed)?;
    let content = Content::read(from).map_err(failed)?;
    if !Content::read(to).map_err(failed)?.same_files(&content) {
        return Err(Failure::new(exit::FAILED, "Files are missing in the backup. Nothing was changed."));
    }
    Ok(content)
}

fn key_of(path: &Path) -> String {
    path.to_string_lossy().replace('\\', "/")
}

pub fn to_records(files: &Written) -> Vec<FileRecord> {
    files
        .iter()
        .map(|(path, sha256)| FileRecord {
            path: key_of(path),
            size: 0,
            sha256: sha256.clone(),
        })
        .collect()
}

pub fn from_records(files: &[FileRecord]) -> Written {
    files.iter().map(|file| (file.path.split('/').collect(), file.sha256.clone())).collect()
}

impl SavedFolder {
    pub fn of_record(record: &FolderRecord, since: SystemTime, planned: PathBuf) -> std::io::Result<Self> {
        let folder = record.backup.as_ref().map(|name| backup_root().join(name)).unwrap_or_default();
        let content = if record.existed { Content::read(&folder)? } else { Content::default() };
        if record.existed && (!folder.is_dir() || is_link(&folder) || !content.is(&record.files)) {
            return Err(std::io::Error::other(DAMAGED));
        }
        Ok(Self {
            folder,
            existed: record.existed,
            content,
            since,
            written: from_records(&record.written),
            planned,
        })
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
            if self.is_changed_by_others(name, &path, entry) {
                found.unsure.push(shown(name));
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

    fn is_written(&self, name: &Path, path: &Path) -> bool {
        self.written.get(name).is_some_and(|hash| !is_link(path) && sha256_file(path).is_ok_and(|now| now == *hash))
    }

    fn is_changed_by_others(&self, name: &Path, path: &Path, entry: &Entry) -> bool {
        std::fs::symlink_metadata(path).is_ok()
            && !same_content(path, entry)
            && !self.is_written(name, path)
            && !is_beginning_of(path, &self.folder.join(name))
            && !is_beginning_of(path, &self.planned.join(name))
    }

    fn is_part(&self, name: &Path) -> bool {
        name.to_string_lossy()
            .strip_suffix(PART)
            .map(PathBuf::from)
            .is_some_and(|name| self.content.files.contains_key(&name) || self.written.contains_key(&name))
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
            if !self.is_written(&name, &path) && !self.is_part(&name) {
                found.foreign.push(shown(&name));
                continue;
            }
            match std::fs::remove_file(&path) {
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

fn is_beginning_of(path: &Path, whole: &Path) -> bool {
    let (Ok(part), Ok(whole)) = (std::fs::read(path), std::fs::read(whole)) else {
        return false;
    };
    part.len() < whole.len() && whole.starts_with(&part)
}

pub fn part_of(path: &Path) -> PathBuf {
    let mut name = path.as_os_str().to_os_string();
    name.push(PART);
    PathBuf::from(name)
}

fn overwrite(from: &Path, to: &Path) -> std::io::Result<()> {
    let bytes = std::fs::read(from)?;
    let mut file = std::fs::OpenOptions::new().write(true).open(to)?;
    file.set_len(0)?;
    std::io::Write::write_all(&mut file, &bytes)?;
    if let Ok(time) = std::fs::metadata(from).and_then(|meta| meta.modified()) {
        file.set_modified(time)?;
    }
    file.sync_all()
}

pub fn write_back(from: &Path, to: &Path) -> std::io::Result<()> {
    write_over(from, to, || Ok(()))
}

#[allow(clippy::permissions_set_readonly_false)]
pub fn write_over(from: &Path, to: &Path, before_overwriting: impl FnOnce() -> std::io::Result<()>) -> std::io::Result<()> {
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
    let part = part_of(to);
    let moved = std::fs::copy(from, &part).and_then(|_| {
        crate::platform::flush_file(&part);
        crate::platform::move_over(&part, to)
    });
    if moved.is_ok() {
        return Ok(());
    }
    let _ = std::fs::remove_file(&part);
    if !to.is_file() {
        return moved;
    }
    before_overwriting()?;
    overwrite(from, to)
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

        fn save(&self, written: &[(&str, &str)]) -> SavedFolder {
            let existed = self.dist().is_dir();
            let content = if existed {
                save_folder(&self.dist(), &self.0.join("backup")).unwrap_or_else(|failure| panic!("{}", failure.message))
            } else {
                Content::default()
            };
            SavedFolder {
                folder: self.0.join("backup"),
                existed,
                content,
                since: SystemTime::now() - TOLERANCE,
                written: written
                    .iter()
                    .map(|(name, text)| (PathBuf::from(name), crate::verification::sha256_bytes(text.as_bytes())))
                    .collect(),
                planned: self.0.join("planned"),
            }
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
        let saved = folder.save(&[("a.js", "new"), ("b.js", "new"), ("c.js", "new"), ("deep/d.js", "new")]);
        folder.write("a.js", "new");
        std::fs::create_dir_all(folder.dist().join("extra")).unwrap();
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
        let saved = folder.save(&[("a.js", "new"), ("b.js", "new"), ("c.js", "new"), ("deep/d.js", "new")]);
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
        let saved = folder.save(&[("a.js", "new"), ("b.js", "new"), ("c.js", "new"), ("deep/d.js", "new")]);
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
        let saved = folder.save(&[]);
        std::fs::rename(&own, folder.dist().join("own.txt")).unwrap();
        let found = saved.put_back(&folder.dist(), "dist");
        assert!(found.is_complete() && found.foreign == ["dist/own.txt"]);
        assert!(folder.dist().join("own.txt").exists());
    }

    #[test]
    fn a_folder_that_was_not_there_is_removed_again() {
        let folder = Folder::new("none");
        std::fs::remove_dir_all(folder.dist()).unwrap();
        let saved = folder.save(&[]);
        std::fs::create_dir_all(folder.dist()).unwrap();
        assert!(saved.put_back(&folder.dist(), "dist").is_complete());
        assert!(!folder.dist().exists());
    }

    #[test]
    fn a_half_written_file_is_replaced() {
        let folder = Folder::new("half");
        folder.write("a.js", "the old content");
        let saved = folder.save(&[("a.js", "a much newer content"), ("new.js", "x")]);
        std::fs::create_dir_all(folder.0.join("planned")).unwrap();
        std::fs::write(folder.0.join("planned").join("a.js"), "a much newer content").unwrap();
        for text in ["", "the old", "a much new"] {
            folder.write("a.js", text);
            folder.write("new.js.mmc-part", "?");
            let found = saved.put_back(&folder.dist(), "dist");
            assert!(found.is_complete() && found.foreign.is_empty(), "{:?}", found.unsure);
            assert_eq!(std::fs::read_to_string(folder.dist().join("a.js")).unwrap(), "the old content");
            assert!(!folder.dist().join("new.js.mmc-part").exists());
        }
    }

    #[test]
    fn a_file_that_cannot_be_replaced_is_overwritten() {
        let folder = Folder::new("loaded");
        let from = folder.0.join("from.js");
        std::fs::write(&from, "newer").unwrap();
        let loaded = OpenOptions::new().read(true).share_mode(3).open(folder.dist().join("a.js")).unwrap();
        let mut asked = false;
        write_over(&from, &folder.dist().join("a.js"), || {
            asked = true;
            Ok(())
        })
        .unwrap();
        drop(loaded);
        assert!(asked && std::fs::read_to_string(folder.dist().join("a.js")).unwrap() == "newer");
        assert!(!folder.dist().join("a.js.mmc-part").exists());
    }

    #[test]
    fn only_files_that_setup_wrote_are_removed_from_the_plugin() {
        let folder = Folder::new("written");
        let saved = folder.save(&[("a.js", "new"), ("b.js", "new"), ("added.js", "new"), ("same-name.js", "new")]);
        folder.write("a.js", "new");
        folder.write("b.js", "edited by somebody else");
        folder.write("added.js", "new");
        folder.write("same-name.js", "mine");
        folder.write("notes.txt", "mine");
        let found = saved.put_back(&folder.dist(), "plugin");
        assert!(found.open.is_empty() && !found.is_complete());
        assert_eq!(found.unsure, ["plugin/b.js"]);
        let mut foreign = found.foreign;
        foreign.sort();
        assert_eq!(foreign, ["plugin/notes.txt", "plugin/same-name.js"]);
        assert_eq!(std::fs::read_to_string(folder.dist().join("a.js")).unwrap(), "old");
        assert_eq!(std::fs::read_to_string(folder.dist().join("b.js")).unwrap(), "edited by somebody else");
        assert!(!folder.dist().join("added.js").exists() && folder.dist().join("notes.txt").exists());
    }
}
