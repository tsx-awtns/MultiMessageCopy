// Nexus Realm
// File: installation/files.rs
// Purpose: Copies, backs up and restores the plugin folder and the build folder, and checks that the plugin folder is safe to touch.

use crate::configuration::{backup_root, installation_id, load_settings};
use crate::definitions;
use crate::detection::sources::SourceFolder;
use crate::engine::Failure;
use crate::installation::restore::Content;
use crate::logging::compact_stamp;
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
            crate::platform::flush_file(&target);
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

pub fn backup_name(prefix: &str) -> String {
    let name = format!("{}-{prefix}-{}", definitions::get().plugin.name, compact_stamp());
    let taken = |name: &str| backup_root().join(name).exists();
    if !taken(&name) {
        return name;
    }
    (2..).map(|number| format!("{name}_{number}")).find(|name| !taken(name)).unwrap_or(name)
}

pub fn build_backup_name(root: &Path) -> String {
    backup_name(&format!("build-{}", installation_id("build", "", root)))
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

pub fn prune_backups(id: &str, root: &Path) {
    let keep = load_settings().keep_backups.max(1);
    let protected = crate::transaction::protected_backups();
    let builds = format!("{}-build-{}-", definitions::get().plugin.name, installation_id("build", "", root));
    let mut old: Vec<PathBuf> = std::fs::read_dir(backup_root())
        .into_iter()
        .flatten()
        .flatten()
        .filter(|entry| entry.file_name().to_string_lossy().starts_with(&builds))
        .map(|entry| entry.path())
        .collect();
    old.sort();
    old.reverse();
    for folder in backups_for(id).into_iter().skip(keep).chain(old.into_iter().skip(keep)) {
        if !crate::transaction::is_protected(&protected, &folder) {
            let _ = std::fs::remove_dir_all(folder);
        }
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

pub fn plugin_label(source: &SourceFolder) -> String {
    source.plugin.strip_prefix(&source.root).unwrap_or(&source.plugin).to_string_lossy().replace('\\', "/")
}

pub fn installed_version_text(version: &str) -> String {
    let plugin = &definitions::get().plugin;
    let value = serde_json::json!({ "name": plugin.name, "version": version, "installedAt": crate::logging::timestamp(), "source": "github-release", "repo": plugin.repo, "installer": format!("MultiMessageCopy-Setup {}", crate::VERSION) });
    serde_json::to_string_pretty(&value).unwrap_or_default()
}
