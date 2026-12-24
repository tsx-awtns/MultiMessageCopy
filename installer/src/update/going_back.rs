// Nexus Realm
// File: update/going_back.rs
// Purpose: Puts a Vencord or Equicord folder back to the commit and the changed files it had, also after Git stopped halfway, and finishes that later if files were locked.

use super::client_mod::{head, read};
use super::local_changes::{LOCK_FILE, LocalChanges, names, shown};
use crate::configuration::{backup_root, read_json, write_json_atomic};
use crate::detection::sources::SourceFolder;
use crate::engine::{Failure, exit};
use crate::installation::restore::{DAMAGED, Restored, repeat, write_back};
use crate::logging::Progress;
use crate::platform::run_capture;
use crate::transaction::SourceRecord;
use crate::verification::sha256_file;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;
use std::time::{Duration, SystemTime};

const NOTE: &str = "unfinished-rollback.json";
const CHANGED: &str = "another program changed it";
const DIFFERENT: &str = "it is not as before";

#[derive(Clone, Serialize, Deserialize)]
struct Unfinished {
    before: String,
    after: String,
    files: Vec<String>,
    shared: Vec<String>,
    saved: String,
    left: BTreeMap<String, String>,
    index: String,
}

fn fingerprint(file: &Path) -> String {
    if file.exists() {
        sha256_file(file).unwrap_or_else(|_| "unreadable".into())
    } else {
        "none".into()
    }
}

fn staged(source: &SourceFolder) -> String {
    read(&source.root, &["write-tree"]).unwrap_or_default()
}

fn differs(source: &SourceFolder, commit: &str) -> Result<Vec<String>, Failure> {
    Ok(names(&read(&source.root, &["diff", "--name-only", "--no-renames", "-z", commit])?))
}

fn blob(source: &SourceFolder, commit: &str, name: &str) -> Option<String> {
    read(&source.root, &["rev-parse", "--verify", "--quiet", &format!("{commit}:{name}")]).ok()
}

fn is_from(source: &SourceFolder, name: &str, trees: &[&str]) -> bool {
    read(&source.root, &["hash-object", "--", name]).is_ok_and(|now| trees.iter().any(|tree| blob(source, tree, name).is_some_and(|blob| blob == now)))
}

fn is_beginning(source: &SourceFolder, name: &str, trees: &[&str]) -> bool {
    let Ok(part) = std::fs::read(source.root.join(name)) else { return false };
    let Ok(git) = crate::installation::run::git() else { return false };
    trees.iter().any(|tree| {
        run_capture(&git, &["cat-file", "--filters", &format!("{tree}:{name}")], Some(&source.root))
            .is_ok_and(|output| output.status.success() && part.len() < output.stdout.len() && output.stdout.starts_with(&part))
    })
}

pub fn added(source: &SourceFolder, before: &str, after: &str) -> Result<Vec<String>, Failure> {
    Ok(names(&read(
        &source.root,
        &["diff", "--name-only", "--no-renames", "--diff-filter=A", "-z", before, after],
    )?))
}

fn remove_added(root: &Path, name: &str) -> std::io::Result<()> {
    let file = root.join(name);
    std::fs::remove_file(&file)?;
    let mut folder = file.parent();
    while let Some(parent) = folder.filter(|parent| *parent != root) {
        if std::fs::remove_dir(parent).is_err() {
            break;
        }
        folder = parent.parent();
    }
    Ok(())
}

fn round(source: &SourceFolder, before: &str, after: &str, shared: &[String]) -> Result<Restored, Failure> {
    let mut found = Restored::default();
    let new = added(source, before, after)?;
    let moved: Vec<String> = names(&read(&source.root, &["diff", "--name-only", "--no-renames", "-z", before, after])?);
    let mut wrong: Vec<String> = differs(source, before)?.into_iter().filter(|name| moved.contains(name) && !new.contains(name)).collect();
    wrong.extend(new.iter().filter(|name| source.root.join(name).exists()).cloned());
    wrong.retain(|name| !shared.contains(name));
    let unlike_after = if wrong.is_empty() { Vec::new() } else { differs(source, after)? };
    for name in &wrong {
        let file = source.root.join(name);
        let ours = !file.exists() || !unlike_after.contains(name) || is_from(source, name, &[after]) || is_beginning(source, name, &[after, before]);
        if !ours {
            found.foreign.push(name.clone());
            continue;
        }
        let result = if new.contains(name) {
            remove_added(&source.root, name).map_err(|error| error.to_string())
        } else {
            let origin = format!("--source={before}");
            read(&source.root, &["--literal-pathspecs", "restore", "--quiet", &origin, "--worktree", "--", name])
                .map(drop)
                .map_err(|failure| failure.message)
        };
        match result {
            Ok(()) => found.done += 1,
            Err(reason) => found.fail(name.clone(), reason),
        }
    }
    if head(source)? == after {
        read(&source.root, &["reset", "--quiet", "--mixed", before])?;
        found.done += 1;
    }
    Ok(found)
}

fn commit_back(source: &SourceFolder, before: &str, after: &str, local: Option<&LocalChanges>, shared: &[String]) -> Restored {
    let mut easy = 0;
    if head(source).is_ok_and(|now| now == after) {
        if let Some(local) = local {
            local.release(source);
        }
        if read(&source.root, &["reset", "--quiet", "--keep", before]).is_ok() {
            easy = 1;
        }
    }
    let mut found = repeat(|| {
        round(source, before, after, shared).unwrap_or_else(|failure| {
            let mut found = Restored::default();
            found.fail(".git", failure.message);
            found
        })
    });
    found.done += easy;
    if !head(source).is_ok_and(|now| now == before) {
        found.fail(".git/HEAD", DIFFERENT);
    }
    found
}

fn is_untouched(source: &SourceFolder, name: &str, step: &SourceRecord, copies: &Path) -> bool {
    let (file, copy) = (source.root.join(name), copies.join(name));
    if !file.exists() || fingerprint(&file) == fingerprint(&copy) {
        return true;
    }
    if !step.shared.contains(&name.to_string()) {
        return false;
    }
    let mut trees = vec![step.before.as_str(), step.after.as_str()];
    trees.extend([&step.saved, &step.combined].into_iter().flatten().map(String::as_str));
    let half_copied = std::fs::read(&file).is_ok_and(|part| std::fs::read(&copy).is_ok_and(|whole| part.len() < whole.len() && whole.starts_with(&part)));
    half_copied || is_from(source, name, &trees) || is_beginning(source, name, &trees)
}

fn clear_locks(source: &SourceFolder, since: SystemTime) -> Result<(), String> {
    let branch = read(&source.root, &["symbolic-ref", "--quiet", "HEAD"]).unwrap_or_default();
    for name in ["index", "HEAD", branch.as_str()].into_iter().filter(|name| !name.is_empty()) {
        let Ok(path) = read(&source.root, &["rev-parse", "--git-path", &format!("{name}.lock")]) else {
            continue;
        };
        let file = source.root.join(path);
        let Ok(meta) = std::fs::metadata(&file) else { continue };
        if !meta.modified().is_ok_and(|time| time >= since) {
            return Err(format!("Git is locked by {}", file.display()));
        }
        let runs = || crate::platform::processes::list().iter().any(|process| process.name.eq_ignore_ascii_case("git.exe"));
        for _ in 0..10 {
            if !runs() {
                break;
            }
            std::thread::sleep(Duration::from_millis(500));
        }
        if runs() {
            return Err("Git is still running".into());
        }
        std::fs::remove_file(&file).map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn return_to(source: &SourceFolder, step: &SourceRecord, since: SystemTime, later: bool, progress: &Progress) -> Restored {
    let mut found = Restored::default();
    if let Err(reason) = clear_locks(source, since) {
        found.fail(".git", reason);
        return found;
    }
    match head(source) {
        Ok(now) if now == step.before || now == step.after => {}
        Ok(_) => {
            found.fail(".git/HEAD", CHANGED);
            return found;
        }
        Err(failure) => {
            found.fail(".git", failure.message);
            return found;
        }
    }
    let folder = step.backup.as_ref().map(|name| backup_root().join(name));
    let copies = folder.as_ref().map(|folder| folder.join("files")).unwrap_or_default();
    if folder.as_ref().is_some_and(|folder| !folder.join("index").is_file()) {
        found.fail(".git/index", DAMAGED);
        return found;
    }
    let is_settled = |name: &String| name == LOCK_FILE && step.shared.contains(name);
    let edited: Vec<String> = step
        .files
        .iter()
        .filter(|name| !is_settled(name) && !is_untouched(source, name, step, &copies))
        .cloned()
        .collect();
    if let Some(folder) = folder.as_ref().filter(|_| step.shared.iter().any(|name| name == LOCK_FILE)) {
        let _ = write_back(&source.root.join(LOCK_FILE), &folder.join("replaced").join(LOCK_FILE));
    }
    let without = |names: &[String]| names.iter().filter(|name| !edited.contains(name)).cloned().collect::<Vec<_>>();
    let local = folder.map(|folder| LocalChanges::from_backup(without(&step.files), without(&step.shared), step.saved.clone().unwrap_or_default(), folder));
    found = found.join(commit_back(source, &step.before, &step.after, local.as_ref(), &step.shared));
    if let Some(local) = &local {
        found = found.join(local.put_back(source, edited.is_empty()));
    } else if read(&source.root, &["diff", "--cached", "--name-only", &step.before]).is_ok_and(|names| !names.is_empty())
        && let Err(failure) = read(&source.root, &["reset", "--quiet", "--mixed", &step.before])
    {
        found.fail(".git/index", failure.message);
    }
    let foreign = found.foreign.iter().cloned().chain(edited).collect::<Vec<_>>();
    if foreign.is_empty() {
        let right = match &local {
            Some(local) => local.is_as_saved(source),
            None => differs(source, &step.before).is_ok_and(|names| names.is_empty()),
        };
        if found.is_complete() && !right {
            found.fail(".git/index", DIFFERENT);
        }
    } else if later {
        progress.warn(format!("You changed these files after the interruption, so they are left alone: {}", shown(&foreign)));
        found.foreign = foreign;
    } else {
        found.foreign.clear();
        for name in foreign {
            found.fail(name, CHANGED);
        }
    }
    found
}

fn remember(source: &SourceFolder, folder: &Path, note: &Unfinished) -> Result<(), Failure> {
    let note = Unfinished {
        left: note.files.iter().map(|name| (name.clone(), fingerprint(&source.root.join(name)))).collect(),
        index: staged(source),
        ..note.clone()
    };
    let value = serde_json::to_value(&note).map_err(|error| Failure::new(exit::FAILED, error.to_string()))?;
    write_json_atomic(&folder.join(NOTE), &value)?;
    Ok(())
}

pub fn close_notes(root: &Path) -> std::io::Result<()> {
    for folder in LocalChanges::backups_of(root).into_iter().filter(|folder| is_unfinished(folder)) {
        std::fs::rename(folder.join(NOTE), folder.join(format!("closed-{NOTE}")))?;
    }
    Ok(())
}

pub fn is_unfinished(folder: &Path) -> bool {
    folder.join(NOTE).is_file()
}

pub fn finish_earlier(source: &SourceFolder, progress: &Progress) -> Result<(), Failure> {
    for folder in LocalChanges::backups_of(&source.root).into_iter().filter(|folder| is_unfinished(folder)) {
        let file = folder.join(NOTE);
        let Some(note) = read_json(&file).and_then(|value| serde_json::from_value::<Unfinished>(value).ok()) else {
            continue;
        };
        let now = head(source)?;
        if now != note.before && now != note.after {
            std::fs::remove_file(&file)?;
            continue;
        }
        let copies = folder.join("files");
        let edited: Vec<String> = note
            .files
            .iter()
            .filter(|name| {
                let now = fingerprint(&source.root.join(name));
                note.left.get(*name) != Some(&now) && fingerprint(&copies.join(name)) != now
            })
            .cloned()
            .collect();
        let rest: Vec<String> = note.files.iter().filter(|name| !edited.contains(name)).cloned().collect();
        let same_index = staged(source) == note.index;
        let untouched = now == note.before || edited.is_empty();
        let local = (untouched && !note.files.is_empty()).then(|| LocalChanges::from_backup(rest.clone(), note.shared.clone(), note.saved.clone(), folder.clone()));
        let mut found = Restored::default();
        if untouched && note.before != note.after {
            found = commit_back(source, &note.before, &note.after, local.as_ref(), &note.shared);
        }
        if let Some(local) = &local {
            found = found.join(local.put_back(source, same_index && edited.is_empty()));
        }
        if !found.is_complete() {
            found.report(progress);
            remember(source, &folder, &Unfinished { files: rest, ..note })?;
            return Err(Failure::new(
                exit::ROLLBACK,
                format!(
                    "The rollback of an earlier run is not complete. Not restored: {}. Close the programs that use these files and try again.",
                    found.names()
                ),
            ));
        }
        std::fs::remove_file(&file)?;
        found.foreign.extend(edited);
        found.foreign.sort();
        found.foreign.dedup();
        if found.foreign.is_empty() {
            progress.ok("The unfinished rollback of an earlier run is now complete.");
        } else {
            progress.warn(format!(
                "You changed these files after the failed rollback, so they are left alone: {}",
                shown(&found.foreign)
            ));
            progress.info(format!("Your changes were saved in {}", folder.display()));
        }
    }
    Ok(())
}
