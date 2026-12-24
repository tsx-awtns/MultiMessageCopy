// Nexus Realm
// File: detection/clients.rs
// Purpose: Finds Discord Stable, PTB and Canary, Vesktop and Equibop, and which mod build each of them loads.

use crate::configuration::read_json;
use crate::definitions;
use crate::platform::processes::RunningProcess;
use crate::platform::{self, is_inside, real_path, same_path};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub const OTHER_MOD: &str = "other";

#[derive(Debug, Clone, Default, Serialize)]
pub struct Client {
    pub key: String,
    pub name: String,
    pub app: Option<String>,
    pub channel: Option<String>,
    pub base: PathBuf,
    pub program: Option<PathBuf>,
    pub classic: Option<PathBuf>,
    pub resources: Option<PathBuf>,
    pub loads: Option<PathBuf>,
    pub loaded_mod: Option<String>,
    pub has_phoenix: bool,
    pub is_classic: bool,
    pub portable: bool,
    pub running: bool,
    #[serde(skip)]
    pub started: Option<SystemTime>,
    pub version: Option<String>,
}

impl Client {
    pub fn keeps_other_mod(&self, mod_id: &str) -> Option<String> {
        let loaded = self.loaded_mod.as_deref().filter(|loaded| self.app.is_none() && *loaded != mod_id)?;
        Some(definitions::get().find_mod(loaded).map_or("another client mod".into(), |item| item.label.clone()))
    }

    pub fn process_name(&self) -> String {
        format!("{}.exe", self.name.replace(' ', ""))
    }

    pub fn process_folder(&self) -> Option<PathBuf> {
        if self.app.is_some() {
            self.program.as_ref().and_then(|program| program.parent().map(Path::to_path_buf))
        } else {
            Some(self.base.clone())
        }
    }
}

pub fn loader_target(resources: &Path) -> Option<PathBuf> {
    let asar = resources.join("app.asar");
    let bytes = if asar.is_file() {
        if std::fs::metadata(&asar).ok()?.len() > 128 * 1024 {
            return None;
        }
        std::fs::read(&asar).ok()?
    } else {
        std::fs::read(resources.join("app").join("index.js")).ok()?
    };
    let text = String::from_utf8_lossy(&bytes);
    let start = text.find("require(\"")? + "require(".len();
    let rest = &text[start..];
    let mut end = 1;
    let chars: Vec<char> = rest.chars().collect();
    while end < chars.len() {
        if chars[end] == '\\' {
            end += 2;
            continue;
        }
        if chars[end] == '"' {
            break;
        }
        end += 1;
    }
    let literal: String = chars[..=end.min(chars.len() - 1)].iter().collect();
    serde_json::from_str::<String>(&literal).ok().map(PathBuf::from)
}

pub fn mod_of(loaded: &Path) -> String {
    if let Some(source) = loaded.ancestors().skip(1).take(4).find_map(super::sources::read_source) {
        return source.mod_id;
    }
    loaded
        .ancestors()
        .filter_map(|part| part.file_stem().and_then(|name| name.to_str()))
        .find_map(|name| definitions::get().mods.iter().find(|item| item.id.eq_ignore_ascii_case(name)))
        .map_or_else(|| OTHER_MOD.to_string(), |item| item.id.clone())
}

fn version_of(name: &str) -> Option<Vec<u64>> {
    let digits = name.strip_prefix("app-")?;
    digits.split('.').map(|part| part.parse().ok()).collect()
}

fn activity<'a>(processes: impl Iterator<Item = &'a RunningProcess>) -> (bool, Option<SystemTime>) {
    let started: Vec<Option<SystemTime>> = processes.map(|item| item.started).collect();
    (!started.is_empty(), started.into_iter().flatten().min())
}

pub fn discord_clients(processes: &[RunningProcess]) -> Vec<Client> {
    let mut found = Vec::new();
    for channel in &definitions::get().channels {
        let base = platform::local().join(&channel.folder);
        let Ok(entries) = std::fs::read_dir(&base) else { continue };
        let folders: Vec<PathBuf> = entries.flatten().filter(|entry| entry.path().is_dir()).map(|entry| entry.path()).collect();
        let classic = folders
            .iter()
            .filter(|folder| {
                let name = folder.file_name().and_then(|name| name.to_str()).unwrap_or("");
                version_of(name).is_some() && (folder.join("resources").join("app.asar").exists() || folder.join("resources").join("_app.asar").exists())
            })
            .max_by_key(|folder| version_of(folder.file_name().and_then(|name| name.to_str()).unwrap_or("")).unwrap_or_default())
            .cloned();
        let launcher = base.join("launcher_settings.toml");
        let active = std::fs::read_to_string(&launcher).ok().and_then(|text| {
            text.lines().find_map(|line| {
                let line = line.trim();
                let value = line.strip_prefix("distribution")?.trim_start().strip_prefix('=')?.trim();
                Some(value.trim_matches('"').to_string())
            })
        });
        let resources = classic.as_ref().map(|folder| folder.join("resources"));
        let loads = resources.as_deref().and_then(loader_target);
        let process = format!("{}.exe", channel.folder);
        let own = |item: &&RunningProcess| item.name.eq_ignore_ascii_case(&process) && item.path.as_deref().is_some_and(|path| is_inside(path, &base));
        let (running, started) = activity(processes.iter().filter(own));
        found.push(Client {
            key: format!("discord-{}", channel.id),
            name: channel.label.clone(),
            app: None,
            channel: Some(channel.id.clone()),
            loaded_mod: loads.as_deref().map(mod_of),
            loads,
            has_phoenix: folders
                .iter()
                .any(|folder| folder.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.starts_with("phoenix-"))),
            is_classic: classic.is_some() && active.as_deref().is_none_or(|value| value == "app"),
            running,
            started,
            version: classic
                .as_ref()
                .and_then(|folder| folder.file_name())
                .and_then(|name| name.to_str())
                .map(|name| name.trim_start_matches("app-").to_string()),
            program: Some(base.join(&process)),
            portable: false,
            classic,
            resources,
            base,
        });
    }
    found
}

pub fn app_clients(processes: &[RunningProcess], extra: &[PathBuf]) -> Vec<Client> {
    let mut found = Vec::new();
    for app in &definitions::get().apps {
        let exe = format!("{}.exe", app.label);
        let mut folders: Vec<PathBuf> = processes
            .iter()
            .filter(|item| item.name.eq_ignore_ascii_case(&exe))
            .filter_map(|item| item.path.as_ref().and_then(|path| path.parent().map(Path::to_path_buf)))
            .collect();
        if let Some(data) = platform::env_path(&app.data_variable)
            && let Some(parent) = data.parent()
        {
            folders.push(parent.to_path_buf());
        }
        folders.extend(extra.iter().cloned());
        folders.extend(platform::registry_uninstall_folders(&app.label));
        for base in [
            platform::local().join("Programs"),
            platform::local(),
            platform::env_path("ProgramFiles").unwrap_or_default(),
        ] {
            if !base.as_os_str().is_empty() {
                folders.push(base.join(&app.id));
            }
        }
        let mut programs: Vec<(PathBuf, PathBuf, bool)> = Vec::new();
        for folder in folders {
            let program = folder.join(&exe);
            if !program.is_file() || programs.iter().any(|(known, _, _)| same_path(known, &program)) {
                continue;
            }
            let portable = app.portable && !folder.join(format!("Uninstall {}.exe", app.label)).exists();
            let local_data = folder.join("Data");
            let data = if portable || local_data.join("sessionData").exists() {
                local_data
            } else {
                platform::roaming().join(&app.id)
            };
            programs.push((program, data, portable));
        }
        let mut datas: Vec<PathBuf> = platform::env_path(&app.data_variable).into_iter().collect();
        datas.extend(programs.iter().map(|(_, data, _)| data.clone()));
        datas.push(platform::roaming().join(&app.id));
        let mut seen: Vec<PathBuf> = Vec::new();
        for data in datas {
            if seen.iter().any(|item| same_path(item, &data)) || !data.join("sessionData").exists() {
                continue;
            }
            seen.push(data.clone());
            let owner = programs.iter().find(|(_, owned, _)| same_path(owned, &data));
            let state = read_json(&data.join("state.json"));
            let program = owner.map(|(program, _, _)| program.clone());
            let own = |item: &&RunningProcess| matches!((&item.path, &program), (Some(path), Some(program)) if same_path(path, program));
            let (running, started) = activity(processes.iter().filter(own));
            found.push(Client {
                key: format!("{}-{}", app.id, crate::configuration::installation_id("client", &app.id, &data)),
                name: app.label.clone(),
                app: Some(app.id.clone()),
                channel: None,
                loaded_mod: Some(app.mod_id.clone()),
                loads: state.as_ref().and_then(|value| value.get(&app.setting)).and_then(|item| item.as_str()).map(PathBuf::from),
                has_phoenix: false,
                is_classic: false,
                portable: owner.is_some_and(|(_, _, portable)| *portable),
                running,
                started,
                version: program.as_deref().and_then(platform::file_version),
                classic: None,
                resources: None,
                program,
                base: data,
            });
        }
    }
    found
}

pub fn loads_source(client: &Client, mod_id: &str, root: &Path) -> bool {
    let Some(loaded) = &client.loads else { return false };
    if let Some(app) = &client.app {
        let Some(definition) = definitions::get().find_app(app) else { return false };
        return definition.mod_id == mod_id && same_path(loaded, &root.join("dist"));
    }
    is_inside(&real_path(loaded), &real_path(&root.join("dist")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mods_without_source_are_recognized() {
        for (path, expected) in [
            ("C:\\Users\\you\\AppData\\Roaming\\Vencord\\dist\\patcher.js", "vencord"),
            ("C:\\Users\\you\\AppData\\Roaming\\Equicord\\equicord.asar", "equicord"),
            ("C:\\Users\\you\\AppData\\Roaming\\BetterDiscord\\data\\betterdiscord.asar", OTHER_MOD),
        ] {
            assert_eq!(mod_of(Path::new(path)), expected);
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_folder_loaded_through_another_path_is_recognized() {
        let base = platform::temp_folder("mmc-other-path-").unwrap();
        let root = base.join("Vencord");
        std::fs::create_dir_all(root.join("dist")).unwrap();
        std::fs::create_dir_all(base.join("Other").join("dist")).unwrap();
        platform::link_folder(&base.join("Short"), &root).unwrap();
        for (app, file) in [(None, "dist\\patcher.js"), (Some("vesktop".to_string()), "dist")] {
            let client = Client {
                app,
                loads: Some(base.join("Short").join(file)),
                ..Default::default()
            };
            assert!(loads_source(&client, "vencord", &root));
            assert!(!loads_source(&client, "vencord", &base.join("Other")));
        }
        std::fs::remove_dir(base.join("Short")).unwrap();
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn reads_a_loader_path() {
        let folder = std::env::temp_dir().join(format!("mmc-loader-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(
            folder.join("app.asar"),
            b"\x04\x00\x00\x00junk require(\"C:\\\\Mods\\\\Equicord\\\\dist\\\\desktop\\\\patcher.js\"); more",
        )
        .unwrap();
        assert_eq!(loader_target(&folder), Some(PathBuf::from("C:\\Mods\\Equicord\\dist\\desktop\\patcher.js")));
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
