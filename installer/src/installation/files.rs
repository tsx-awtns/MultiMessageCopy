// Nexus Realm
// File: installation/files.rs
// Purpose: Copies, backs up and restores the plugin folder and the build folder, and checks that the plugin folder is safe to touch.

use crate::configuration::{backup_root, installation_id, load_settings};
use crate::definitions;
use crate::detection::sources::SourceFolder;
use crate::engine::Failure;
use crate::installation::restore::{Content, Restored, SavedFolder, Written};
use crate::logging::{Progress, compact_stamp};
use std::path::{Path, PathBuf};

pub fn copy_folder(from: &Path, to: &Path) -> std::io::Result<u64> {
    std::fs::create_dir_all(to)?;
    let mut count = 0;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        let target = to.join(entry.file_name());
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            count += copy_folder(&entry.path(), &target)?;
        } else {
            std::fs::copy(entry.path(), &target)?;
            count += 1;
        }
    }
    Ok(count)
}

pub fn count_files(folder: &Path) -> u64 {
    std::fs::read_dir(folder)
        .map(|entries| entries.flatten().map(|entry| if entry.path().is_dir() { count_files(&entry.path()) } else { 1 }).sum())
        .unwrap_or(0)
}

pub fn assert_plugin_folder(source: &SourceFolder) -> Result<(), Failure> {
    let expected = source.root.join(&definitions::get().plugin.subpath);
    if expected != source.plugin || !expected.ends_with(Path::new(&definitions::get().plugin.subpath)) {
        return Err(Failure::refused(format!(
            "Safety check failed: '{}' is not the plugin folder. Nothing was changed.",
            source.plugin.display()
        )));
    }
    if source.plugin_is_link || crate::platform::is_link(&expected) {
        return Err(Failure::refused(format!(
            "The plugin folder is a link to another folder. Nothing was changed. {}",
            expected.display()
        )));
    }
    if source.plugin_is_git {
        return Err(Failure::refused(format!(
            "The plugin folder is a Git repository. It is left alone, so no work of yours is lost. Run 'git pull' in {} and then 'pnpm build' in {}.",
            expected.display(),
            source.root.display()
        )));
    }
    if source.problem.is_some() {
        return Err(Failure::refused(format!("{} Nothing was changed.", source.problem.clone().unwrap_or_default())));
    }
    Ok(())
}

pub fn backup_plugin(source: &SourceFolder, id: &str) -> Result<Option<PathBuf>, Failure> {
    if !source.plugin.exists() {
        return Ok(None);
    }
    let folder = backup_root().join(format!("{}-{id}-{}", definitions::get().plugin.name, compact_stamp()));
    copy_folder(&source.plugin, &folder).map_err(|error| Failure::new(crate::engine::exit::FAILED, format!("The backup failed: {error}. Nothing was changed.")))?;
    if count_files(&source.plugin) != count_files(&folder) || !Content::read(&source.plugin)?.same_files(&Content::read(&folder)?) {
        return Err(Failure::new(crate::engine::exit::FAILED, "Files are missing in the backup. Nothing was changed."));
    }
    Ok(Some(folder))
}

pub fn backups_for(id: &str) -> Vec<PathBuf> {
    let name = &definitions::get().plugin.name;
    let Ok(entries) = std::fs::read_dir(backup_root()) else { return Vec::new() };
    let mut found: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_dir())
        .filter(|path| {
            let file = path.file_name().and_then(|name| name.to_str()).unwrap_or("");
            file.starts_with(&format!("{name}-{id}-"))
        })
        .filter(|path| path.join("index.tsx").is_file())
        .collect();
    found.sort();
    found.reverse();
    found
}

pub fn prune_backups(id: &str, keep: usize) {
    for old in backups_for(id)
        .into_iter()
        .filter(|path| path.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.contains(id)))
        .skip(keep.max(1))
    {
        let _ = std::fs::remove_dir_all(old);
    }
}

pub fn remove_plugin(source: &SourceFolder, backup: Option<&Path>) -> Result<(), Failure> {
    let changed = || Failure::refused("Your files changed in the meantime. Start the update again.");
    let saved = backup.map(Content::read).transpose()?.unwrap_or_default();
    if !Content::read(&source.plugin)?.same_files(&saved) {
        return Err(changed());
    }
    saved.remove_from(&source.plugin)?;
    if count_files(&source.plugin) > 0 { Err(changed()) } else { Ok(()) }
}

pub fn replace_plugin(source: &SourceFolder, backup: Option<&Path>, package: &crate::package::Package) -> Result<(), Failure> {
    remove_plugin(source, backup)?;
    Ok(crate::package::install(package, &source.plugin)?)
}

pub fn restore(source: &SourceFolder, backup: Option<&Path>, written: Written, saved_build: &SavedFolder, progress: &Progress) -> Restored {
    let name = source.plugin.strip_prefix(&source.root).unwrap_or(&source.plugin).to_string_lossy().replace('\\', "/");
    let plugin = match SavedFolder::of_backup(backup, saved_build, written) {
        Ok(saved) => saved.put_back(&source.plugin, &name),
        Err(error) => {
            let mut found = Restored::default();
            found.fail(name, error);
            found
        }
    };
    if plugin.is_complete() {
        progress.ok(if backup.is_some() {
            "Rollback: your previous plugin version is back."
        } else {
            "Rollback: the new plugin files were removed."
        });
    } else if let Some(backup) = backup {
        progress.info(format!("Copy this folder back by hand: {} to {}", backup.display(), source.plugin.display()));
    }
    plugin.join(restore_build(source, saved_build, progress))
}

pub fn restore_build(source: &SourceFolder, saved: &SavedFolder, progress: &Progress) -> Restored {
    let mut found = saved.put_back(&source.dist(), "dist");
    if found.is_complete() {
        if saved.existed() {
            progress.ok(format!("Rollback: your previous {} build is back.", source.label));
        }
        return found;
    }
    if saved.existed() {
        match keep_build(source, saved) {
            Ok(folder) => progress.info(format!("The backup of the build is in {}", folder.display())),
            Err(error) => found.fail("dist", error),
        }
    }
    found
}

fn keep_build(source: &SourceFolder, saved: &SavedFolder) -> std::io::Result<PathBuf> {
    let prefix = format!("{}-build-{}-", definitions::get().plugin.name, installation_id("build", "", &source.root));
    let folder = backup_root().join(format!("{prefix}{}", compact_stamp()));
    copy_folder(&saved.folder, &folder)?;
    let mut old: Vec<PathBuf> = std::fs::read_dir(backup_root())?
        .flatten()
        .filter(|entry| entry.file_name().to_string_lossy().starts_with(&prefix))
        .map(|entry| entry.path())
        .collect();
    old.sort();
    let extra = old.len().saturating_sub(load_settings().keep_backups.max(1));
    for folder in &old[..extra] {
        let _ = std::fs::remove_dir_all(folder);
    }
    Ok(folder)
}

pub fn write_installed_version(source: &SourceFolder, version: &str) -> std::io::Result<()> {
    let plugin = &definitions::get().plugin;
    let value = serde_json::json!({ "name": plugin.name, "version": version, "installedAt": crate::logging::timestamp(), "source": "github-release", "repo": plugin.repo, "installer": format!("MultiMessageCopy-Setup {}", crate::VERSION) });
    std::fs::write(source.plugin.join("installed-version.json"), serde_json::to_string_pretty(&value).unwrap_or_default())
}
