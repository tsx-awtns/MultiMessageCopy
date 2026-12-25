// Nexus Realm
// File: browser/mod.rs
// Purpose: The supported browsers, the check of the built extension, and what the user confirmed about it. No browser profile is read or changed.

use crate::detection::sources::SourceFolder;
use crate::detection::{build_files, build_has_version};
use crate::verification::sha256_file;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

pub const DISCORD: &str = "https://discord.com/app";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Engine {
    Chromium,
    Firefox,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Definition {
    pub id: &'static str,
    pub name: &'static str,
    pub program: &'static str,
    pub page: &'static str,
    pub engine: Engine,
}

const fn chromium(id: &'static str, name: &'static str, program: &'static str, page: &'static str) -> Definition {
    Definition {
        id,
        name,
        program,
        page,
        engine: Engine::Chromium,
    }
}

pub static BROWSERS: [Definition; 6] = [
    chromium("edge", "Microsoft Edge", "msedge.exe", "edge://extensions/"),
    chromium("chrome", "Google Chrome", "chrome.exe", "chrome://extensions/"),
    chromium("brave", "Brave", "brave.exe", "brave://extensions/"),
    chromium("opera", "Opera", "opera.exe", "opera://extensions/"),
    chromium("vivaldi", "Vivaldi", "vivaldi.exe", "vivaldi://extensions/"),
    Definition {
        id: "firefox",
        name: "Firefox",
        program: "firefox.exe",
        page: "about:debugging#/runtime/this-firefox",
        engine: Engine::Firefox,
    },
];

#[derive(Debug, Clone, Serialize)]
pub struct Browser {
    pub id: &'static str,
    pub name: String,
    pub path: PathBuf,
    pub version: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Extension {
    pub name: String,
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Confirmed {
    pub browser: String,
    pub build: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Setup {
    ToLoad,
    ToReload(String),
    Confirmed(String),
}

#[derive(Debug, Clone, Serialize)]
pub struct Web {
    pub chromium: Result<Extension, String>,
    pub firefox: Result<Extension, String>,
    pub build: String,
    pub setup: Setup,
}

pub fn definition(id: &str) -> Option<&'static Definition> {
    BROWSERS.iter().find(|item| item.id == id)
}

pub fn detect() -> Vec<Browser> {
    BROWSERS
        .iter()
        .filter_map(|item| {
            let path = crate::platform::app_path(item.program)?;
            Some(Browser {
                id: item.id,
                name: item.name.into(),
                version: crate::platform::file_version(&path),
                path,
            })
        })
        .collect()
}

pub fn folder(source: &SourceFolder, engine: Engine) -> PathBuf {
    source.web_dist().join(match engine {
        Engine::Chromium => "chromium-unpacked",
        Engine::Firefox => "firefox-unpacked",
    })
}

pub fn userscript(source: &SourceFolder) -> PathBuf {
    source.root.join("dist").join(format!("{}.user.js", source.script_name()))
}

fn named_files(manifest: &Value) -> Vec<String> {
    let text = |value: Option<&Value>| value.and_then(Value::as_str).map(String::from);
    let list = |value: Option<&Value>| -> Vec<String> {
        let items = value.and_then(Value::as_array).into_iter().flatten();
        items.filter_map(Value::as_str).map(String::from).collect()
    };
    let mut files = Vec::new();
    for script in manifest.get("content_scripts").and_then(Value::as_array).into_iter().flatten() {
        files.extend(list(script.get("js")));
        files.extend(list(script.get("css")));
    }
    if let Some(background) = manifest.get("background") {
        files.extend(text(background.get("service_worker")));
        files.extend(list(background.get("scripts")));
    }
    let rules = manifest.pointer("/declarative_net_request/rule_resources").and_then(Value::as_array);
    files.extend(rules.into_iter().flatten().filter_map(|rule| text(rule.get("path"))));
    files.extend(
        manifest
            .get("icons")
            .and_then(Value::as_object)
            .into_iter()
            .flat_map(|icons| icons.values())
            .filter_map(Value::as_str)
            .map(String::from),
    );
    files
}

pub fn check(folder: &Path, engine: Engine) -> Result<Extension, String> {
    if !folder.is_dir() {
        return Err(format!("The extension folder is missing: {}.", folder.display()));
    }
    let unreadable = || "The manifest.json of the extension cannot be read.".to_string();
    let manifest = crate::configuration::read_json(&folder.join("manifest.json")).ok_or_else(unreadable)?;
    let text = |name: &str| manifest.get(name).and_then(Value::as_str).filter(|text| !text.trim().is_empty()).map(String::from);
    let wanted = if engine == Engine::Chromium { 3..=3 } else { 2..=3 };
    let known = manifest.get("manifest_version").and_then(Value::as_u64).is_some_and(|version| wanted.contains(&version));
    let (Some(name), Some(version), true) = (text("name"), text("version"), known) else {
        return Err(unreadable());
    };
    let files = named_files(&manifest);
    if !files.iter().any(|file| file.ends_with(".js")) {
        return Err(unreadable());
    }
    for file in files {
        let path = Path::new(file.trim_start_matches('/'));
        let inside = path.components().all(|part| matches!(part, Component::Normal(_)));
        if !inside || std::fs::metadata(folder.join(path)).map_or(true, |meta| !meta.is_file() || meta.len() == 0) {
            return Err(format!("The extension is incomplete: {file} is missing."));
        }
    }
    Ok(Extension { name, version })
}

fn setup(build: &str, confirmed: Option<&Confirmed>) -> Setup {
    match confirmed.filter(|item| definition(&item.browser).is_some()) {
        None => Setup::ToLoad,
        Some(item) if !build.is_empty() && item.build == build => Setup::Confirmed(item.browser.clone()),
        Some(item) => Setup::ToReload(item.browser.clone()),
    }
}

pub fn look(source: &SourceFolder, id: &str) -> Web {
    let files = build_files(source, "web", None);
    let checked = |engine: Engine, file: &PathBuf| {
        let found = check(&folder(source, engine), engine)?;
        let version = source.plugin_version.as_deref().unwrap_or_default();
        if build_has_version(file, version) {
            Ok(found)
        } else {
            Err("The build does not contain the installed plugin version. A repair builds it again.".to_string())
        }
    };
    let build = sha256_file(&files[0]).unwrap_or_default();
    Web {
        chromium: checked(Engine::Chromium, &files[0]),
        firefox: checked(Engine::Firefox, &files[1]),
        setup: setup(&build, crate::configuration::load_settings().browsers.get(id)),
        build,
    }
}

impl Web {
    pub fn extension(&self, engine: Engine) -> &Result<Extension, String> {
        match engine {
            Engine::Chromium => &self.chromium,
            Engine::Firefox => &self.firefox,
        }
    }

    pub fn next_step(&self) -> Option<&'static str> {
        match self.setup {
            Setup::ToLoad => Some("Load the extension in your browser."),
            Setup::ToReload(_) => Some("Reload the extension in your browser."),
            Setup::Confirmed(_) => None,
        }
    }
}

pub fn open(browser: &Browser, address: Option<&str>) -> bool {
    let mut command = Command::new(&browser.path);
    command.args(address);
    command.spawn().is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    const MANIFEST: &str = r#"{"manifest_version":3,"name":"Vencord Web","version":"1.2.3","content_scripts":[{"js":["content.js"]},{"js":["dist/Vencord.js"]}],"background":{"service_worker":"service-worker.js"},"declarative_net_request":{"rule_resources":[{"path":"rules.json"}]},"icons":{"128":"icon.png"}}"#;

    fn extension() -> PathBuf {
        let folder = crate::platform::temp_folder("mmc-extension-").unwrap();
        std::fs::create_dir_all(folder.join("dist")).unwrap();
        for file in ["content.js", "dist/Vencord.js", "service-worker.js", "rules.json", "icon.png"] {
            std::fs::write(folder.join(file), "x").unwrap();
        }
        std::fs::write(folder.join("manifest.json"), MANIFEST).unwrap();
        folder
    }

    #[test]
    fn a_complete_extension_is_accepted_with_the_name_the_browser_shows() {
        let folder = extension();
        let found = check(&folder, Engine::Chromium).unwrap();
        assert_eq!((found.name.as_str(), found.version.as_str()), ("Vencord Web", "1.2.3"));
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn a_missing_or_damaged_extension_is_refused() {
        let folder = extension();
        for file in ["content.js", "dist/Vencord.js", "service-worker.js", "rules.json", "icon.png"] {
            std::fs::write(folder.join(file), "").unwrap();
            assert_eq!(check(&folder, Engine::Chromium), Err(format!("The extension is incomplete: {file} is missing.")));
            std::fs::write(folder.join(file), "x").unwrap();
        }
        for manifest in [
            "",
            "{",
            "[]",
            r#"{"manifest_version":3,"name":"x","version":"1"}"#,
            &MANIFEST.replace("\"manifest_version\":3", "\"manifest_version\":2"),
            &MANIFEST.replace("1.2.3", " "),
        ] {
            std::fs::write(folder.join("manifest.json"), manifest).unwrap();
            assert!(check(&folder, Engine::Chromium).unwrap_err().contains("cannot be read"), "{manifest}");
        }
        std::fs::write(folder.join("manifest.json"), MANIFEST.replace("content.js", "../content.js")).unwrap();
        assert!(check(&folder, Engine::Chromium).unwrap_err().contains("incomplete"));
        std::fs::remove_dir_all(&folder).unwrap();
        assert!(check(&folder, Engine::Chromium).unwrap_err().contains("folder is missing"));
    }

    #[test]
    fn only_the_confirmed_build_counts_as_set_up() {
        let confirmed = |build: &str| Confirmed {
            browser: "edge".into(),
            build: build.into(),
        };
        assert_eq!(setup("a", None), Setup::ToLoad);
        assert_eq!(setup("a", Some(&confirmed("a"))), Setup::Confirmed("edge".into()));
        assert_eq!(setup("b", Some(&confirmed("a"))), Setup::ToReload("edge".into()));
        assert_eq!(setup("", Some(&confirmed(""))), Setup::ToReload("edge".into()));
        let unknown = Confirmed {
            browser: "netscape".into(),
            build: "a".into(),
        };
        assert_eq!(setup("a", Some(&unknown)), Setup::ToLoad);
    }
}
