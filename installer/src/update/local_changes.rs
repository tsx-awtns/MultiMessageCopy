// Nexus Realm
// File: update/local_changes.rs
// Purpose: Keeps files the user changed in a Vencord or Equicord folder: checks them against the new version first, saves them, combines them and puts them back exactly if the update fails.

use super::client_mod::read;
use crate::configuration::{backup_root, installation_id, load_settings};
use crate::definitions;
use crate::detection::sources::SourceFolder;
use crate::engine::{Failure, exit};
use crate::installation::restore::{Restored, repeat, write_back};
use crate::installation::run::{self, Runner};
use crate::logging::{Progress, compact_stamp};
use crate::platform::run_capture;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

const LOCK_FILE: &str = "pnpm-lock.yaml";
const SHOWN: usize = 4;

pub struct LocalChanges {
    files: Vec<String>,
    shared: Vec<String>,
    saved: String,
    combined: Option<String>,
    backup: OnceLock<PathBuf>,
}

pub fn names(text: &str) -> Vec<String> {
    text.split('\0').filter(|name| !name.is_empty()).map(String::from).collect()
}

pub fn shown(files: &[String]) -> String {
    let first = files.iter().take(SHOWN).cloned().collect::<Vec<_>>().join(", ");
    if files.len() > SHOWN { format!("{first} (+{})", files.len() - SHOWN) } else { first }
}

pub fn changed_files(source: &SourceFolder) -> Result<Vec<String>, Failure> {
    Ok(names(&read(&source.root, &["diff", "--name-only", "--no-renames", "-z", "HEAD"])?))
}

fn snapshot(source: &SourceFolder) -> Result<String, Failure> {
    let commit = read(&source.root, &["stash", "create"])?;
    let commit = if commit.is_empty() { "HEAD" } else { &commit };
    read(&source.root, &["rev-parse", &format!("{commit}^{{tree}}")])
}

fn present(source: &SourceFolder, tree: &str, files: &[String]) -> Result<Vec<String>, Failure> {
    let mut found = Vec::new();
    for part in files.chunks(100) {
        let mut arguments = vec!["ls-tree", "-r", "-z", "--name-only", tree, "--"];
        arguments.extend(part.iter().map(String::as_str));
        found.extend(names(&read(&source.root, &arguments)?));
    }
    found.retain(|name| files.contains(name));
    Ok(found)
}

fn take_from(source: &SourceFolder, tree: &str, files: &[String], staged: bool) -> Result<(), Failure> {
    let origin = format!("--source={tree}");
    for part in present(source, tree, files)?.chunks(100) {
        let mut arguments = vec!["--literal-pathspecs", "restore", "--quiet", &origin, "--worktree"];
        if staged {
            arguments.push("--staged");
        }
        arguments.push("--");
        arguments.extend(part.iter().map(String::as_str));
        read(&source.root, &arguments)?;
    }
    Ok(())
}

fn has_marks(text: &str) -> bool {
    text.lines().any(|line| line.starts_with("<<<<<<< ") || line.starts_with(">>>>>>> "))
}

fn combine(source: &SourceFolder, saved: &str, after: &str) -> Result<String, Failure> {
    let arguments = [
        "-c",
        "merge.renames=false",
        "-c",
        "merge.conflictStyle=merge",
        "merge-tree",
        "--write-tree",
        "-z",
        "--name-only",
        "--no-messages",
        "--merge-base=HEAD",
        saved,
        after,
    ];
    let output = run_capture(&run::git()?, &arguments, Some(&source.root))?;
    let errors = String::from_utf8_lossy(&output.stderr);
    if !matches!(output.status.code(), Some(0 | 1)) {
        return Err(Failure::refused(if errors.contains("usage:") {
            "Git 2.40 or newer is needed to combine your changes with the new version. Nothing was changed.".to_string()
        } else {
            format!("Git cannot read this folder: {} Nothing was changed.", errors.trim())
        }));
    }
    let mut found = names(&String::from_utf8_lossy(&output.stdout));
    if found.is_empty() {
        return Err(Failure::refused("Git could not apply the new version. Nothing was changed."));
    }
    let tree = found.remove(0);
    let settled_by_pnpm = |name: &String| name == LOCK_FILE && read(&source.root, &["show", &format!("{tree}:{LOCK_FILE}")]).is_ok_and(|text| has_marks(&text));
    found.retain(|name| !settled_by_pnpm(name));
    if output.status.success() || found.is_empty() { Ok(tree) } else { Err(conflict(&found)) }
}

pub fn conflict(files: &[String]) -> Failure {
    Failure::refused(format!(
        "Your changes do not fit the new version: {}. They are left alone. Nothing was changed.",
        shown(files)
    ))
}

impl LocalChanges {
    pub fn plan(source: &SourceFolder, after: &str, progress: &Progress) -> Result<Option<Self>, Failure> {
        let files = changed_files(source)?;
        if files.is_empty() {
            return Ok(None);
        }
        let saved = snapshot(source)?;
        let newer = names(&read(&source.root, &["diff", "--name-only", "--no-renames", "-z", "HEAD", after])?);
        let shared: Vec<String> = files.iter().filter(|name| newer.contains(name)).cloned().collect();
        let mut combined = None;
        if !shared.is_empty() {
            let known = present(source, "HEAD", &shared)?;
            let added: Vec<String> = shared.iter().filter(|name| !known.contains(name)).cloned().collect();
            if !added.is_empty() {
                return Err(conflict(&added));
            }
            combined = Some(combine(source, &saved, after)?);
        }
        progress.info(format!("Files you changed: {}. They are kept.", shown(&files)));
        if !shared.is_empty() {
            progress.info(format!("Changed by you and in the new version, so they are combined: {}", shown(&shared)));
        }
        Ok(Some(Self {
            files,
            shared,
            saved,
            combined,
            backup: OnceLock::new(),
        }))
    }

    pub fn note(&self) -> String {
        format!("Your own changes are still there: {}", shown(&self.files))
    }

    pub fn is_saved(&self) -> bool {
        self.backup.get().is_some()
    }

    fn prefix(source: &SourceFolder) -> String {
        format!("{}-changes-{}-", definitions::get().plugin.name, installation_id("changes", "", &source.root))
    }

    fn index(source: &SourceFolder) -> Result<PathBuf, Failure> {
        Ok(source.root.join(read(&source.root, &["rev-parse", "--git-path", "index"])?))
    }

    pub fn new_backup(source: &SourceFolder) -> PathBuf {
        backup_root().join(format!("{}{}", Self::prefix(source), compact_stamp()))
    }

    pub fn backups(source: &SourceFolder) -> Vec<PathBuf> {
        let prefix = Self::prefix(source);
        let mut found: Vec<PathBuf> = std::fs::read_dir(backup_root())
            .into_iter()
            .flatten()
            .flatten()
            .filter(|entry| entry.file_name().to_string_lossy().starts_with(&prefix))
            .map(|entry| entry.path())
            .collect();
        found.sort();
        found.reverse();
        found
    }

    pub fn from_backup(files: Vec<String>, shared: Vec<String>, saved: String, folder: PathBuf) -> Self {
        Self {
            files,
            shared,
            saved,
            combined: None,
            backup: OnceLock::from(folder),
        }
    }

    pub fn files(&self) -> &[String] {
        &self.files
    }

    pub fn shared(&self) -> &[String] {
        &self.shared
    }

    pub fn saved(&self) -> &str {
        &self.saved
    }

    pub fn backup(&self) -> Option<PathBuf> {
        self.backup.get().cloned()
    }

    pub fn is_as_saved(&self, source: &SourceFolder) -> bool {
        snapshot(source).is_ok_and(|now| now == self.saved)
    }

    fn save(&self, source: &SourceFolder, progress: &Progress) -> Result<(), Failure> {
        let folder = Self::new_backup(source);
        let copied = Self::index(source).and_then(|index| {
            write_back(&index, &folder.join("index"))?;
            for name in &self.files {
                let file = source.root.join(name);
                if file.is_file() {
                    let copy = folder.join("files").join(name);
                    write_back(&file, &copy)?;
                    if std::fs::read(&file)? != std::fs::read(&copy)? {
                        return Err(Failure::refused("Files are missing in the backup."));
                    }
                }
            }
            Ok(())
        });
        copied.map_err(|error| Failure::refused(format!("The backup failed: {}. Nothing was changed.", error.message.trim_end_matches('.'))))?;
        progress.ok(format!("Your changes were saved in {}", folder.display()));
        let _ = self.backup.set(folder);
        Ok(())
    }

    pub fn set_aside(&self, source: &SourceFolder, progress: &Progress) -> Result<(), Failure> {
        if snapshot(source)? != self.saved {
            return Err(Failure::refused("Your files changed in the meantime. Start the update again."));
        }
        self.save(source, progress)?;
        take_from(source, "HEAD", &self.shared, true)
    }

    pub fn bring_back(&self, source: &SourceFolder) -> Result<(), Failure> {
        match &self.combined {
            Some(tree) => take_from(source, tree, &self.shared, false),
            None => Ok(()),
        }
    }

    pub fn settle_packages(&self, source: &SourceFolder, runner: &Runner, progress: &Progress) -> Result<(), Failure> {
        if !self.shared.iter().any(|name| name == LOCK_FILE) {
            return Ok(());
        }
        let mut arguments = runner.prefix.clone();
        arguments.extend(run::args(&["install", "--lockfile-only", "--no-frozen-lockfile"]));
        let code = run::run_tool(&source.root, &runner.program, &arguments, progress)?;
        if code != 0 || std::fs::read_to_string(source.root.join(LOCK_FILE)).map_or(true, |text| has_marks(&text)) {
            return Err(Failure::new(exit::FAILED, format!("pnpm could not combine {LOCK_FILE} with the new version.")));
        }
        Ok(())
    }

    pub fn release(&self, source: &SourceFolder) {
        for name in &self.shared {
            let _ = take_from(source, "HEAD", std::slice::from_ref(name), true);
        }
    }

    pub fn put_back(&self, source: &SourceFolder, with_index: bool) -> Restored {
        let Some(folder) = self.backup.get() else { return Restored::default() };
        repeat(|| {
            let mut found = Restored::default();
            for name in &self.files {
                match put_file_back(&folder.join("files").join(name), &source.root.join(name)) {
                    Ok(true) => found.done += 1,
                    Ok(false) => {}
                    Err(error) => found.fail(name.clone(), error),
                }
            }
            if with_index && let Err(failure) = Self::index(source).and_then(|index| Ok(write_back(&folder.join("index"), &index)?)) {
                found.fail(".git/index", failure.message);
            }
            found
        })
    }

    pub fn name_backup(&self, progress: &Progress) {
        if let Some(folder) = self.backup.get() {
            progress.error(format!("Your changes could not be put back completely. They are saved in {}", folder.display()));
        }
    }

    pub fn prune(&self, source: &SourceFolder) {
        for folder in Self::backups(source).into_iter().skip(load_settings().keep_backups.max(1)) {
            if !super::going_back::is_unfinished(&folder) {
                let _ = std::fs::remove_dir_all(folder);
            }
        }
    }
}

fn put_file_back(copy: &Path, file: &Path) -> std::io::Result<bool> {
    if !copy.is_file() {
        if !file.exists() {
            return Ok(false);
        }
        std::fs::remove_file(file)?;
        return Ok(true);
    }
    let bytes = std::fs::read(copy)?;
    if std::fs::read(file).is_ok_and(|now| now == bytes) {
        return Ok(false);
    }
    write_back(copy, file)?;
    if std::fs::read(file)? == bytes {
        Ok(true)
    } else {
        Err(std::io::Error::other("it is not as before"))
    }
}
