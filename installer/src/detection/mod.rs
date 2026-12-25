// Nexus Realm
// File: detection/mod.rs
// Purpose: Smart detection: clients, source folders, tools, browsers and the MultiMessageCopy installations built from them.

pub mod clients;
pub mod sources;
pub mod tools;

use crate::browser::{Browser, Web};
use crate::configuration::{installation_id, saved_installs};
use crate::definitions;
use crate::platform::{processes, same_path};
use clients::{Client, loads_source};
use serde::Serialize;
use sources::SourceFolder;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
pub struct Installation {
    pub id: String,
    pub target: String,
    pub app: Option<String>,
    pub label: String,
    pub source: SourceFolder,
    pub clients: Vec<String>,
    pub client_names: Vec<String>,
    pub running: bool,
    pub saved: bool,
    pub built_version: Option<String>,
    pub shared_with: Vec<String>,
    pub issues: Vec<String>,
    pub web: Option<Web>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Detection {
    pub tools: tools::Tools,
    pub clients: Vec<Client>,
    pub sources: Vec<SourceFolder>,
    pub installations: Vec<Installation>,
    pub browsers: Vec<Browser>,
}

impl Installation {
    pub fn is_used(&self) -> bool {
        self.target == "web" || !self.clients.is_empty()
    }
}

impl Detection {
    pub fn uses(&self, root: &Path) -> bool {
        self.clients
            .iter()
            .filter_map(|client| client.loads.as_deref())
            .any(|loads| crate::platform::is_inside(loads, &root.join("dist")))
            || self.installations.iter().any(|item| item.is_used() && same_path(&item.source.root, root))
    }

    pub fn find(&self, id: &str) -> Option<&Installation> {
        self.installations.iter().find(|item| item.id == id)
    }

    pub fn client(&self, key: &str) -> Option<&Client> {
        self.clients.iter().find(|item| item.key == key)
    }

    pub fn find_by_source(&self, root: &Path, target: &str, app: Option<&str>) -> Option<&Installation> {
        self.installations
            .iter()
            .find(|item| same_path(&item.source.root, root) && item.target == target && (target != "app" || item.app.as_deref() == app))
    }
}

pub fn build_files(source: &SourceFolder, target: &str, app: Option<&str>) -> Vec<PathBuf> {
    match target {
        "web" => {
            let web = source.web_dist();
            let script = source.script_name();
            vec![
                web.join("chromium-unpacked").join("dist").join(format!("{script}.js")),
                web.join("firefox-unpacked").join("dist").join(format!("{script}.js")),
                source.root.join("dist").join(format!("{script}.user.js")),
            ]
        }
        "app" => app
            .and_then(|id| definitions::get().find_app(id))
            .map(|definition| definition.files.iter().map(|file| source.root.join(file)).collect())
            .unwrap_or_default(),
        _ => definitions::get().build_files.iter().map(|file| source.desktop_dist().join(file)).collect(),
    }
}

pub fn renderer_file(source: &SourceFolder, target: &str, app: Option<&str>) -> Option<PathBuf> {
    let files = build_files(source, target, app);
    if target == "web" { files.into_iter().next() } else { files.into_iter().nth(2) }
}

pub fn build_has_version(file: &Path, version: &str) -> bool {
    std::fs::read_to_string(file).is_ok_and(|text| text.contains(&definitions::get().plugin.name) && text.contains(&format!("\"{version}\"")))
}

pub fn label_for(target: &str, app: Option<&str>, mod_label: &str, clients: &[String]) -> String {
    match target {
        "app" => format!(
            "{} with {mod_label}",
            app.and_then(|id| definitions::get().find_app(id)).map_or("App", |item| item.label.as_str())
        ),
        "web" => format!("Browser with {mod_label}"),
        _ if clients.is_empty() => format!("Discord with {mod_label}"),
        _ => format!("{} with {mod_label}", clients.join(", ")),
    }
}

fn describe(source: &SourceFolder, target: &str, app: Option<String>, clients: &[Client], saved: bool) -> Installation {
    let users: Vec<&Client> = clients
        .iter()
        .filter(|client| loads_source(client, &source.mod_id, &source.root))
        .filter(|client| match target {
            "app" => client.app == app,
            "desktop" => client.app.is_none(),
            _ => false,
        })
        .collect();
    let names: Vec<String> = users.iter().map(|client| client.name.clone()).collect();
    let mut issues = Vec::new();
    if let Some(problem) = &source.problem {
        issues.push(problem.clone());
    }
    if source.plugin_is_git {
        issues.push("The plugin folder is a Git repository. It is left alone so no work is lost.".into());
    }
    if source.plugin_is_link {
        issues.push("The plugin folder is a link to another folder.".into());
    }
    if !source.has_plugin {
        issues.push("MultiMessageCopy is not installed here.".into());
    } else if source.plugin.join(&definitions::get().package.manifest_file).is_file() {
        issues.extend(crate::package::verify_installed(&source.plugin));
    }
    let built_version = source
        .plugin_version
        .as_ref()
        .filter(|version| renderer_file(source, target, app.as_deref()).is_some_and(|file| build_has_version(&file, version)))
        .cloned();
    if source.has_plugin && built_version.is_none() {
        issues.push("The build does not contain the installed plugin version. A repair builds it again.".into());
    }
    if target != "web" && users.is_empty() {
        issues.push("No client loads this build yet.".into());
    }
    let app_id = app.clone().unwrap_or_default();
    let id = installation_id(target, &app_id, &source.root);
    let web = (target == "web" && source.has_plugin).then(|| crate::browser::look(source, &id));
    if let Some(Web { chromium: Err(problem), .. }) = &web
        && !issues.contains(problem)
    {
        issues.push(problem.clone());
    }
    Installation {
        id,
        target: target.to_string(),
        label: label_for(target, app.as_deref(), &source.label, &names),
        app,
        clients: users.iter().map(|client| client.key.clone()).collect(),
        running: users.iter().any(|client| client.running),
        client_names: names,
        source: source.clone(),
        saved,
        built_version,
        shared_with: Vec::new(),
        issues,
        web,
    }
}

pub fn detect(extra_folders: &[PathBuf]) -> Detection {
    let running = processes::list();
    let mut clients = clients::discord_clients(&running);
    clients.extend(clients::app_clients(&running, extra_folders));
    let loaded: Vec<PathBuf> = clients.iter().filter_map(|client| client.loads.clone()).collect();
    let sources = sources::find_sources(extra_folders, &loaded);
    let mut installations: Vec<Installation> = Vec::new();
    let push = |installation: Installation, list: &mut Vec<Installation>| {
        if !list.iter().any(|item| item.id == installation.id) {
            list.push(installation);
        }
    };
    for saved in saved_installs() {
        if let Some(source) = sources.iter().find(|item| same_path(&item.root, Path::new(&saved.root))) {
            push(
                describe(source, &saved.target, saved.app.clone().filter(|_| saved.target == "app"), &clients, true),
                &mut installations,
            );
        }
    }
    for source in &sources {
        for client in &clients {
            if !loads_source(client, &source.mod_id, &source.root) {
                continue;
            }
            let (target, app) = if client.app.is_some() { ("app", client.app.clone()) } else { ("desktop", None) };
            push(describe(source, target, app, &clients, false), &mut installations);
        }
        let web = build_files(source, "web", None);
        if source.has_plugin
            && web
                .first()
                .is_some_and(|file| std::fs::read_to_string(file).is_ok_and(|text| text.contains(&definitions::get().plugin.name)))
        {
            push(describe(source, "web", None, &clients, false), &mut installations);
        }
    }
    let snapshot = installations.clone();
    for installation in &mut installations {
        installation.shared_with = snapshot
            .iter()
            .filter(|other| other.id != installation.id && same_path(&other.source.root, &installation.source.root))
            .map(|other| other.label.clone())
            .collect();
    }
    installations.sort_by_key(|item| !item.is_used());
    let mut detection = Detection {
        tools: tools::detect(),
        clients,
        sources,
        installations,
        browsers: crate::browser::detect(),
    };
    let used: Vec<PathBuf> = detection.sources.iter().map(|source| source.root.clone()).filter(|root| detection.uses(root)).collect();
    detection.sources.sort_by_key(|source| !used.contains(&source.root));
    detection
}
