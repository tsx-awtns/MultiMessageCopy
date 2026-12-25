// Nexus Realm
// File: configuration/mod.rs
// Purpose: Reads and writes mmc-config.json in the same form as the PowerShell scripts, and the installer settings.

use crate::definitions;
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SavedInstall {
    #[serde(default)]
    pub id: String,
    pub target: String,
    #[serde(default)]
    pub app: Option<String>,
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub root: String,
    #[serde(default)]
    pub version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub theme: String,
    pub keep_backups: usize,
    pub reduce_motion: bool,
    pub hide_unused: bool,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub browsers: BTreeMap<String, crate::browser::Confirmed>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "system".into(),
            keep_backups: 10,
            reduce_motion: false,
            hide_unused: false,
            browsers: BTreeMap::new(),
        }
    }
}

pub fn data_folder() -> PathBuf {
    crate::platform::roaming().join(&definitions::get().plugin.data_folder)
}

pub fn config_file() -> PathBuf {
    data_folder().join(&definitions::get().plugin.config_file)
}

pub fn backup_root() -> PathBuf {
    data_folder().join(&definitions::get().plugin.backup_folder)
}

pub fn settings_file() -> PathBuf {
    data_folder().join("installer-settings.json")
}

pub fn local_folder() -> PathBuf {
    crate::platform::local().join(&definitions::get().plugin.data_folder)
}

pub fn installed_setup() -> PathBuf {
    local_folder().join("Setup").join(&definitions::get().plugin.setup_asset)
}

pub fn installation_id(target: &str, app: &str, root: &Path) -> String {
    let text = format!("{target}|{app}|{}", root.to_string_lossy().to_lowercase());
    let hash = Sha256::digest(text.as_bytes());
    hash.iter().take(6).map(|byte| format!("{byte:02x}")).collect()
}

pub fn read_json(path: &Path) -> Option<Value> {
    let text = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()
}

pub fn write_json_atomic(path: &Path, value: &Value) -> std::io::Result<()> {
    crate::platform::write_durable(path, serde_json::to_string_pretty(value).unwrap_or_default().as_bytes())
}

pub fn saved_installs() -> Vec<SavedInstall> {
    let Some(config) = read_json(&config_file()) else { return Vec::new() };
    let mut installs: Vec<SavedInstall> = match config.get("installs") {
        Some(Value::Array(items)) => items.iter().filter_map(|item| serde_json::from_value(item.clone()).ok()).collect(),
        Some(item @ Value::Object(_)) => serde_json::from_value(item.clone()).ok().into_iter().collect(),
        _ => Vec::new(),
    };
    for install in &mut installs {
        if install.id.is_empty() {
            install.id = installation_id(&install.target, install.app.as_deref().unwrap_or(""), Path::new(&install.root));
        }
    }
    installs
}

pub fn saved_folders() -> Vec<PathBuf> {
    let Some(config) = read_json(&config_file()) else { return Vec::new() };
    let mut folders = Vec::new();
    if let Some(Value::String(path)) = config.get("vencordPath") {
        folders.push(PathBuf::from(path));
    }
    match config.get("folders") {
        Some(Value::Array(items)) => folders.extend(items.iter().filter_map(Value::as_str).map(PathBuf::from)),
        Some(Value::String(path)) => folders.push(PathBuf::from(path)),
        _ => {}
    }
    folders
}

pub fn save_install(install: &SavedInstall) -> std::io::Result<()> {
    let mut config = match read_json(&config_file()) {
        Some(Value::Object(map)) => map,
        _ => Map::new(),
    };
    let mut installs: Vec<SavedInstall> = saved_installs()
        .into_iter()
        .filter(|item| !(item.root.eq_ignore_ascii_case(&install.root) && item.target == install.target && item.app == install.app))
        .collect();
    installs.push(install.clone());
    let mut folders: Vec<String> = vec![install.root.clone()];
    for folder in saved_folders() {
        let text = folder.to_string_lossy().to_string();
        if !folders.iter().any(|item| item.eq_ignore_ascii_case(&text)) {
            folders.push(text);
        }
    }
    config.insert("vencordPath".into(), json!(install.root));
    config.insert("mod".into(), json!(install.mod_id));
    config.insert("installedVersion".into(), json!(install.version));
    config.insert("folders".into(), json!(folders));
    config.insert("installs".into(), serde_json::to_value(installs).unwrap_or(Value::Array(Vec::new())));
    write_json_atomic(&config_file(), &Value::Object(config))
}

pub fn remove_install(id: &str) -> std::io::Result<()> {
    let Some(Value::Object(mut config)) = read_json(&config_file()) else { return Ok(()) };
    let installs: Vec<SavedInstall> = saved_installs().into_iter().filter(|item| item.id != id).collect();
    config.insert("installs".into(), serde_json::to_value(installs).unwrap_or(Value::Array(Vec::new())));
    write_json_atomic(&config_file(), &Value::Object(config))
}

pub fn load_settings() -> Settings {
    read_json(&settings_file()).and_then(|value| serde_json::from_value(value).ok()).unwrap_or_default()
}

pub fn save_settings(settings: &Settings) -> std::io::Result<()> {
    write_json_atomic(&settings_file(), &serde_json::to_value(settings).unwrap_or(Value::Null))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_match_the_shared_vectors() {
        for vector in &definitions::get().id_vectors {
            assert_eq!(installation_id(&vector.target, &vector.app, Path::new(&vector.root)), vector.id, "{}", vector.root);
        }
    }
}
