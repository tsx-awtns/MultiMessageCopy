// Nexus Realm
// File: definitions.rs
// Purpose: Loads scripts/definitions.json, the install rules the PowerShell scripts are generated from.

use serde::Deserialize;
use std::sync::OnceLock;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Plugin {
    pub name: String,
    pub repo: String,
    pub release_api: String,
    pub release_asset: String,
    pub setup_asset: String,
    pub checksum_asset: String,
    pub script_assets: Vec<String>,
    pub subpath: String,
    pub data_folder: String,
    pub config_file: String,
    pub backup_folder: String,
}

#[derive(Debug, Deserialize)]
pub struct PackageFolder {
    pub path: String,
    pub extensions: Vec<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackageRules {
    pub manifest_version: u32,
    pub manifest_file: String,
    pub files: Vec<String>,
    pub folders: Vec<PackageFolder>,
    pub exclude: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct Mod {
    pub id: String,
    pub label: String,
    pub repo: String,
    pub dist: String,
    pub web: String,
    pub script: String,
}

#[derive(Debug, Deserialize)]
pub struct ManagedTool {
    pub id: String,
    pub label: String,
    pub version: String,
    pub minimum: u64,
    pub site: String,
    pub url: String,
    pub sha256: String,
    pub bytes: u64,
    pub root: String,
    pub programs: String,
}

#[derive(Debug, Deserialize)]
pub struct ToolRules {
    pub folder: String,
    pub items: Vec<ManagedTool>,
}

#[derive(Debug, Deserialize)]
pub struct Target {
    pub id: String,
    pub label: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct App {
    pub id: String,
    pub label: String,
    pub repo: String,
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub setting: String,
    pub data_variable: String,
    pub portable: bool,
    pub marker: String,
    pub files: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct Channel {
    pub id: String,
    pub folder: String,
    pub label: String,
}

#[derive(Debug, Deserialize)]
pub struct IdVector {
    pub target: String,
    pub app: String,
    pub root: String,
    pub id: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Definitions {
    pub plugin: Plugin,
    pub package: PackageRules,
    pub runtime_files: Vec<String>,
    pub mod_files: Vec<String>,
    pub build_files: Vec<String>,
    pub mods: Vec<Mod>,
    pub tools: ToolRules,
    pub targets: Vec<Target>,
    pub apps: Vec<App>,
    pub channels: Vec<Channel>,
    pub id_vectors: Vec<IdVector>,
}

impl Definitions {
    pub fn find_mod(&self, id: &str) -> Option<&Mod> {
        self.mods.iter().find(|item| item.id == id)
    }

    pub fn find_tool(&self, id: &str) -> &ManagedTool {
        self.tools.items.iter().find(|item| item.id == id).expect("known tool")
    }

    pub fn find_app(&self, id: &str) -> Option<&App> {
        self.apps.iter().find(|item| item.id == id)
    }

    pub fn target_label<'a>(&'a self, id: &'a str) -> &'a str {
        self.targets.iter().find(|item| item.id == id).map_or(id, |item| item.label.as_str())
    }
}

pub fn get() -> &'static Definitions {
    static DEFINITIONS: OnceLock<Definitions> = OnceLock::new();
    DEFINITIONS.get_or_init(|| serde_json::from_str(include_str!("../../scripts/definitions.json")).expect("definitions.json is valid"))
}
