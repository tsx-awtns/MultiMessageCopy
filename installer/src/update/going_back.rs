// Nexus Realm
// File: update/going_back.rs
// Purpose: Puts a Vencord or Equicord folder back to the commit and the changed files it had, also after Git stopped halfway, and finishes that later if files were locked.

use super::client_mod::{head, read};
use super::local_changes::{LocalChanges, names, shown};
use crate::configuration::{read_json, write_json_atomic};
use crate::detection::sources::SourceFolder;
use crate::engine::{Failure, exit};
use crate::installation::restore::{Restored, repeat};
use crate::logging::Progress;
use crate::verification::sha256_file;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

const NOTE: &str = "unfinished-rollback.json";
const CHANGED: &str = "another program changed it";
const DIFFERENT: &str = "it is not as before";

#[derive(Serialize, Deserialize)]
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
        let ours = !file.exists()
            || !unlike_after.contains(name)
            || read(&source.root, &["hash-object", "--", name]).is_ok_and(|now| blob(source, after, name).is_some_and(|blob| blob == now));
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

fn commit_back(source: &SourceFolder, before: &str, after: &str, local: Option<&LocalChanges>) -> Restored {
    let shared = local.map(LocalChanges::shared).unwrap_or_default();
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

fn check(source: &SourceFolder, before: &str, local: Option<&LocalChanges>, found: &mut Restored) {
    if !found.is_complete() {
        return;
    }
    let right = match local {
        Some(local) => local.is_as_saved(source),
        None => differs(source, before).is_ok_and(|names| names.is_empty()),
    };
    if !right {
        found.fail(".git/index", DIFFERENT);
    }
}

pub fn go_back(source: &SourceFolder, before: &str, after: Option<&str>, local: Option<&LocalChanges>, progress: &Progress) -> Restored {
    let mut found = after.map(|after| commit_back(source, before, after, local)).unwrap_or_default();
    for name in std::mem::take(&mut found.foreign) {
        found.fail(name, CHANGED);
    }
    if let Some(local) = local {
        found = found.join(local.put_back(source, true));
    }
    check(source, before, local, &mut found);
    if !found.is_complete() {
        if let Some(local) = local {
            local.name_backup(progress);
        }
        if let Err(failure) = remember(source, before, after.unwrap_or(before), local) {
            progress.error(failure.message);
        }
    }
    found
}

fn remember(source: &SourceFolder, before: &str, after: &str, local: Option<&LocalChanges>) -> Result<(), Failure> {
    let files = local.map(LocalChanges::files).unwrap_or_default().to_vec();
    let folder = local.and_then(LocalChanges::backup).unwrap_or_else(|| LocalChanges::new_backup(source));
    let note = Unfinished {
        before: before.into(),
        after: after.into(),
        left: files.iter().map(|name| (name.clone(), fingerprint(&source.root.join(name)))).collect(),
        shared: local.map(LocalChanges::shared).unwrap_or_default().to_vec(),
        saved: local.map(|local| local.saved().to_string()).unwrap_or_default(),
        index: staged(source),
        files,
    };
    std::fs::create_dir_all(&folder)?;
    let value = serde_json::to_value(&note).map_err(|error| Failure::new(exit::FAILED, error.to_string()))?;
    write_json_atomic(&folder.join(NOTE), &value)?;
    Ok(())
}

pub fn is_unfinished(folder: &Path) -> bool {
    folder.join(NOTE).is_file()
}

pub fn finish_earlier(source: &SourceFolder, progress: &Progress) -> Result<(), Failure> {
    for folder in LocalChanges::backups(source).into_iter().filter(|folder| is_unfinished(folder)) {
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
        let local = (untouched && !note.files.is_empty()).then(|| LocalChanges::from_backup(rest, note.shared.clone(), note.saved.clone(), folder.clone()));
        let mut found = Restored::default();
        if untouched && note.before != note.after {
            found = commit_back(source, &note.before, &note.after, local.as_ref());
        }
        if let Some(local) = &local {
            found = found.join(local.put_back(source, same_index && edited.is_empty()));
        }
        if !found.is_complete() {
            found.report(progress);
            remember(source, &note.before, &note.after, local.as_ref())?;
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
