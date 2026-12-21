// Nexus Realm
// File: detection/sources.rs
// Purpose: Recognizes Vencord and Equicord source folders and reads which MultiMessageCopy version they hold.

use crate::configuration::read_json;
use crate::definitions;
use crate::platform::normalize;
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
pub struct SourceFolder {
    pub root: PathBuf,
    pub mod_id: String,
    pub label: String,
    pub mod_version: String,
    pub plugin: PathBuf,
    pub has_plugin: bool,
    pub plugin_version: Option<String>,
    pub plugin_is_git: bool,
    pub plugin_is_link: bool,
    pub is_git: bool,
    pub pnpm_version: Option<String>,
    pub node_major: u32,
    pub problem: Option<String>,
}

impl SourceFolder {
    pub fn dist(&self) -> PathBuf {
        self.root.join("dist")
    }

    pub fn desktop_dist(&self) -> PathBuf {
        self.root.join(&definitions::get().find_mod(&self.mod_id).expect("known mod").dist)
    }

    pub fn web_dist(&self) -> PathBuf {
        self.root.join(&definitions::get().find_mod(&self.mod_id).expect("known mod").web)
    }

    pub fn script_name(&self) -> &'static str {
        &definitions::get().find_mod(&self.mod_id).expect("known mod").script
    }
}

pub fn plugin_version(folder: &Path) -> Option<String> {
    let constants = folder.join("src").join("constants.ts");
    if let Ok(text) = std::fs::read_to_string(&constants)
        && let Some(version) = quoted_after(&text, "PLUGIN_VERSION")
    {
        return Some(version);
    }
    for name in ["installed-version.json", "version.json"] {
        if let Some(version) = read_json(&folder.join(name)).and_then(|value| value.get("version").and_then(|item| item.as_str()).map(String::from)) {
            return Some(version);
        }
    }
    None
}

fn quoted_after(text: &str, name: &str) -> Option<String> {
    let start = text.find(name)? + name.len();
    let rest = text[start..].trim_start();
    let rest = rest.strip_prefix('=')?.trim_start().strip_prefix('"')?;
    Some(rest[..rest.find('"')?].to_string())
}

pub fn read_source(path: &Path) -> Option<SourceFolder> {
    let text = path.to_string_lossy();
    let trimmed = text.trim().trim_matches('"').trim_matches('\'');
    if trimmed.is_empty() {
        return None;
    }
    let root = normalize(Path::new(trimmed));
    let package = read_json(&root.join("package.json"))?;
    let mod_id = package.get("name")?.as_str()?.to_string();
    let definition = definitions::get().find_mod(&mod_id)?;
    if !root.join("src").is_dir() {
        return None;
    }
    let missing: Vec<&str> = definitions::get().mod_files.iter().filter(|file| !root.join(file).exists()).map(String::as_str).collect();
    let problem = if root.join("Cargo.toml").exists() || root.join("phoenix").exists() {
        Some(format!("This is a Discord Phoenix version of {}. Phoenix is not supported.", definition.label))
    } else if !missing.is_empty() {
        Some(format!("Files of {} are missing: {}", definition.label, missing.join(", ")))
    } else {
        None
    };
    let plugin = root.join(&definitions::get().plugin.subpath);
    let pnpm_version = package
        .get("packageManager")
        .and_then(|item| item.as_str())
        .and_then(|text| text.strip_prefix("pnpm@"))
        .map(|text| text.split(['+', '-']).next().unwrap_or(text).to_string())
        .filter(|text| text.split('.').count() == 3);
    let node_major = package
        .get("engines")
        .and_then(|item| item.get("node"))
        .and_then(|item| item.as_str())
        .and_then(|text| {
            text.chars()
                .skip_while(|c| !c.is_ascii_digit())
                .take_while(char::is_ascii_digit)
                .collect::<String>()
                .parse()
                .ok()
        })
        .unwrap_or(18);
    Some(SourceFolder {
        mod_version: package.get("version").and_then(|item| item.as_str()).unwrap_or("").to_string(),
        label: definition.label.clone(),
        has_plugin: plugin.join("index.tsx").is_file(),
        plugin_version: plugin_version(&plugin),
        plugin_is_git: plugin.join(".git").exists(),
        plugin_is_link: crate::platform::is_link(&plugin),
        is_git: root.join(".git").exists(),
        plugin,
        pnpm_version,
        node_major,
        problem,
        mod_id,
        root,
    })
}

pub fn candidate_folders(extra: &[PathBuf], loader_paths: &[PathBuf]) -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = extra.to_vec();
    paths.extend(crate::configuration::saved_folders());
    paths.extend(crate::configuration::saved_installs().into_iter().map(|install| PathBuf::from(install.root)));
    for loaded in loader_paths {
        let mut folder = Some(loaded.as_path());
        for _ in 0..4 {
            let Some(current) = folder else { break };
            paths.push(current.to_path_buf());
            folder = current.parent();
        }
    }
    let home = crate::platform::home();
    let drive = std::env::var("SystemDrive")
        .map(|drive| PathBuf::from(format!("{drive}\\")))
        .unwrap_or_else(|_| PathBuf::from("C:\\"));
    for base in [home.clone(), home.join("Documents"), home.join("Desktop"), crate::platform::local(), drive] {
        for definition in &definitions::get().mods {
            paths.push(base.join(&definition.label));
        }
    }
    paths
}

pub fn find_sources(extra: &[PathBuf], loader_paths: &[PathBuf]) -> Vec<SourceFolder> {
    let mut found: Vec<SourceFolder> = Vec::new();
    for path in candidate_folders(extra, loader_paths) {
        let Some(source) = read_source(&path) else { continue };
        if found.iter().any(|item| crate::platform::same_path(&item.root, &source.root)) {
            continue;
        }
        found.push(source);
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_plugin_version() {
        assert_eq!(quoted_after("export const PLUGIN_VERSION = \"6.3.0\";", "PLUGIN_VERSION").as_deref(), Some("6.3.0"));
        assert_eq!(quoted_after("PLUGIN_VERSION: 6", "PLUGIN_VERSION"), None);
    }
}
