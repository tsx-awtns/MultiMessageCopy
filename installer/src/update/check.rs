// Nexus Realm
// File: update/check.rs
// Purpose: Compares MultiMessageCopy, Vencord, Equicord, the build tools, Vesktop and Equibop with their newest official versions. It changes nothing.

use super::client_mod::{assert_git, assert_no_own_commits, built_commit, head, read, short, version_text};
use super::local_changes::{changed_files, shown};
use super::release::{Release, ReleaseSource};
use super::{Comparison, compare};
use crate::definitions;
use crate::detection::clients::Client;
use crate::detection::sources::SourceFolder;
use crate::detection::tools::{Need, Tool, major};
use crate::detection::{Detection, Installation, build_files};
use crate::engine::Failure;
use serde::Serialize;
use std::collections::BTreeMap;
use std::path::PathBuf;

const GIT_FOR_WINDOWS: &str = "git-for-windows/git";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Plugin,
    Mod,
    Tool,
    App,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum State {
    Available,
    Newest,
    Manual,
    Blocked,
    Unknown,
}

#[derive(Debug, Clone, Serialize)]
pub struct Item {
    pub key: String,
    pub kind: Kind,
    pub label: String,
    pub installed: Option<String>,
    pub available: Option<String>,
    pub state: State,
    pub reason: Option<String>,
    pub page: Option<String>,
    pub folders: Vec<PathBuf>,
    pub installations: Vec<String>,
    pub used: bool,
}

type Known = BTreeMap<String, Result<String, String>>;

pub fn plugin_key(id: &str) -> String {
    format!("plugin:{id}")
}

pub fn mod_key(root: &std::path::Path) -> String {
    format!("mod:{}", root.display())
}

pub fn tool_key(id: &str) -> String {
    format!("tool:{id}")
}

pub fn app_key(client: &str) -> String {
    format!("app:{client}")
}

struct Tracked {
    remote: String,
    branch: String,
    address: String,
}

fn tidy(address: &str) -> String {
    let address = match address.split_once('@') {
        Some(("git", host_and_path)) => format!("https://{}", host_and_path.replacen(':', "/", 1)),
        _ => address.to_string(),
    };
    address.trim_end_matches('/').trim_end_matches(".git").to_ascii_lowercase()
}

fn tracked(source: &SourceFolder) -> Result<Tracked, Failure> {
    assert_git(source)?;
    let branch = read(&source.root, &["symbolic-ref", "--short", "HEAD"])?;
    let remote = read(&source.root, &["config", &format!("branch.{branch}.remote")])?;
    let merged = read(&source.root, &["config", &format!("branch.{branch}.merge")])?;
    let address = read(&source.root, &["config", &format!("remote.{remote}.url")])?;
    let official = definitions::get().find_mod(&source.mod_id).is_some_and(|item| tidy(&item.repo) == tidy(&address));
    if !official {
        return Err(Failure::refused(format!("{} follows another repository, so it is not compared.", source.root.display())));
    }
    Ok(Tracked {
        remote,
        branch: merged,
        address: tidy(&address),
    })
}

fn newest_commit(source: &SourceFolder, tracked: &Tracked) -> Result<String, String> {
    let limits = ["-c", "http.lowSpeedLimit=1", "-c", "http.lowSpeedTime=20", "-c", "credential.interactive=false"];
    let mut arguments = limits.to_vec();
    arguments.extend(["ls-remote", &tracked.remote, &tracked.branch]);
    let text = read(&source.root, &arguments).map_err(|_| format!("{} could not be reached.", source.label))?;
    let commit = text.split_whitespace().next().unwrap_or("");
    if commit.len() < 40 || !commit.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(format!("{} could not be reached.", source.label));
    }
    Ok(commit.to_string())
}

fn commit_key(tracked: &Tracked) -> String {
    format!("{} {}", tracked.address, tracked.branch)
}

fn node_key(node: &Tool) -> String {
    format!("node {}", major(&node.version))
}

type Lookup<'a> = Box<dyn FnOnce() -> Result<String, String> + Send + 'a>;

fn look_up(lookups: Vec<(String, Lookup)>) -> Known {
    let mut open: Vec<(String, Lookup)> = Vec::new();
    for (key, lookup) in lookups {
        if !open.iter().any(|(other, _)| *other == key) {
            open.push((key, lookup));
        }
    }
    std::thread::scope(|scope| {
        let running: Vec<_> = open.into_iter().map(|(key, lookup)| (key, scope.spawn(lookup))).collect();
        running
            .into_iter()
            .map(|(key, thread)| (key, thread.join().unwrap_or_else(|_| Err("The check stopped.".into()))))
            .collect()
    })
}

fn plugin_item(installation: &Installation, latest: &Result<Release, String>) -> Item {
    let installed = installation.source.plugin_version.clone();
    let (state, available, reason) = match latest {
        Err(error) => (State::Unknown, None, Some(error.clone())),
        Ok(release) => {
            let state = match compare(installed.as_deref(), &release.version) {
                Comparison::Newer | Comparison::Unknown => State::Available,
                Comparison::Same | Comparison::Older => State::Newest,
            };
            (state, Some(release.version.clone()), None)
        }
    };
    Item {
        key: plugin_key(&installation.id),
        kind: Kind::Plugin,
        label: installation.label.clone(),
        installed,
        available,
        state,
        reason,
        page: None,
        folders: vec![installation.source.root.clone()],
        installations: vec![installation.id.clone()],
        used: installation.is_used(),
    }
}

fn contains(source: &SourceFolder, commit: &str) -> bool {
    read(&source.root, &["merge-base", "--is-ancestor", commit, "HEAD"]).is_ok()
}

fn old_build(installations: &[&Installation], now: &str) -> Option<String> {
    installations.iter().filter_map(|item| built_commit(item)).find(|built| !now.starts_with(built.as_str()))
}

fn loads_old_build(client: &Client, installation: &Installation) -> bool {
    let changed = build_files(&installation.source, &installation.target, installation.app.as_deref())
        .first()
        .and_then(|file| file.metadata().ok()?.modified().ok());
    client.started.zip(changed).is_some_and(|(started, changed)| started < changed)
}

fn waiting_for_restart(detection: &Detection, installations: &[&Installation]) -> Option<String> {
    let names: Vec<&str> = installations
        .iter()
        .flat_map(|item| item.clients.iter().filter_map(|key| detection.client(key)).filter(|client| loads_old_build(client, item)))
        .map(|client| client.name.as_str())
        .collect();
    (!names.is_empty()).then(|| format!("{} may still be running with an older build. Restart it to be sure.", names.join(", ")))
}

fn kept_text(files: &[String]) -> Option<String> {
    (!files.is_empty()).then(|| {
        format!(
            "Files you changed: {}. They are kept. If they do not fit the new version, nothing is changed.",
            shown(files)
        )
    })
}

fn mod_item(detection: &Detection, source: &SourceFolder, tracked: &Result<Tracked, Failure>, known: &Known) -> Item {
    let plain = |failure: &Failure| failure.message.trim_end_matches(" Nothing was changed.").to_string();
    let now = source.is_git.then(|| head(source).ok()).flatten();
    let installations: Vec<&Installation> = detection
        .installations
        .iter()
        .filter(|item| item.source.has_plugin && item.source.root == source.root)
        .collect();
    let mut installed = now.as_ref().map_or_else(|| source.mod_version.clone(), |commit| version_text(source, commit));
    let (state, available, reason) = match tracked {
        Err(failure) => (State::Blocked, None, Some(plain(failure))),
        Ok(tracked) => match known.get(&commit_key(tracked)) {
            Some(Ok(commit)) if now.as_ref() == Some(commit) || contains(source, commit) => {
                let now = now.as_ref().unwrap_or(commit);
                match old_build(&installations, now) {
                    Some(built) => {
                        installed = short(&built).to_string();
                        let reason = format!(
                            "The source code is at {}, but the build is still from {installed}. The update only builds it again.",
                            short(now)
                        );
                        (State::Available, Some(now), Some(reason))
                    }
                    None => (State::Newest, Some(commit), waiting_for_restart(detection, &installations)),
                }
            }
            Some(Ok(commit)) => match assert_no_own_commits(source).and_then(|()| changed_files(source)) {
                Ok(files) => (State::Available, Some(commit), kept_text(&files)),
                Err(failure) => (State::Blocked, Some(commit), Some(plain(&failure))),
            },
            Some(Err(error)) => (State::Unknown, None, Some(error.clone())),
            None => (State::Unknown, None, None),
        },
    };
    Item {
        key: mod_key(&source.root),
        kind: Kind::Mod,
        label: source.label.clone(),
        installed: Some(installed),
        available: available.map(|commit| short(commit).to_string()),
        state,
        reason,
        page: None,
        folders: vec![source.root.clone()],
        installations: installations.iter().map(|item| item.id.clone()).collect(),
        used: detection.uses(&source.root),
    }
}

fn tool_item(id: &str, tool: &Tool, newest: Option<&Result<String, String>>) -> Item {
    let pinned = definitions::get().find_tool(id);
    let newer = |available: &str| matches!(compare(Some(&tool.version), available), Comparison::Newer);
    let (state, available, reason) = match newest {
        _ if tool.managed => {
            let state = if newer(&pinned.version) { State::Available } else { State::Newest };
            (state, Some(pinned.version.clone()), None)
        }
        Some(Ok(version)) if newer(version) => (State::Manual, Some(version.clone()), Some("This is your own copy. Setup does not change it.".to_string())),
        Some(Ok(version)) => (State::Newest, Some(version.clone()), None),
        Some(Err(error)) => (State::Unknown, None, Some(error.clone())),
        None => (State::Unknown, None, None),
    };
    Item {
        key: tool_key(id),
        kind: Kind::Tool,
        label: pinned.label.clone(),
        installed: Some(tool.version.clone()),
        available,
        state,
        reason,
        page: None,
        folders: Vec::new(),
        installations: Vec::new(),
        used: true,
    }
}

fn pnpm_items(detection: &Detection) -> Vec<Item> {
    let mut items: Vec<Item> = Vec::new();
    for source in detection.sources.iter().filter(|source| source.problem.is_none()) {
        let Some(wanted) = &source.pnpm_version else { continue };
        let key = tool_key(&format!("pnpm-{wanted}"));
        if let Some(item) = items.iter_mut().find(|item| item.key == key) {
            item.folders.push(source.root.clone());
            item.used |= detection.uses(&source.root);
            continue;
        }
        let own = detection.tools.pnpm.as_ref();
        let fits = own.is_some_and(|pnpm| Need::of(source).accepts_pnpm(pnpm));
        items.push(Item {
            key,
            kind: Kind::Tool,
            label: "pnpm".into(),
            installed: own.map(|pnpm| pnpm.version.clone()),
            available: Some(wanted.clone()),
            state: State::Newest,
            reason: (!fits).then(|| format!("Setup loads pnpm {wanted} for the build only. Your own pnpm stays as it is.")),
            page: None,
            folders: vec![source.root.clone()],
            installations: Vec::new(),
            used: detection.uses(&source.root),
        });
    }
    items
}

fn app_item(client: &Client, app: &definitions::App, known: &Known) -> Item {
    let page = Some(format!("https://github.com/{}/releases/latest", app.repo));
    let (state, available, reason) = match (&client.version, known.get(&app.repo)) {
        (Some(installed), Some(Ok(version))) if matches!(compare(Some(installed), version), Comparison::Newer) => (
            State::Manual,
            Some(version.clone()),
            Some(format!("Setup does not update {}. Use the update in the app or its download page.", app.label)),
        ),
        (Some(_), Some(Ok(version))) => (State::Newest, Some(version.clone()), None),
        (_, Some(Err(error))) => (State::Unknown, None, Some(error.clone())),
        (_, found) => (State::Unknown, found.and_then(|version| version.clone().ok()), None),
    };
    Item {
        key: app_key(&client.key),
        kind: Kind::App,
        label: client.name.clone(),
        installed: client.version.clone(),
        available,
        state,
        reason,
        page,
        folders: Vec::new(),
        installations: Vec::new(),
        used: true,
    }
}

pub fn check(detection: &Detection, latest: &Result<Release, String>, release: &ReleaseSource) -> Vec<Item> {
    let sources: Vec<(&SourceFolder, Result<Tracked, Failure>)> = detection
        .sources
        .iter()
        .filter(|source| source.problem.is_none())
        .map(|source| (source, tracked(source)))
        .collect();
    let apps: Vec<(&Client, &definitions::App)> = detection
        .clients
        .iter()
        .filter(|client| client.program.is_some())
        .filter_map(|client| Some((client, definitions::get().find_app(client.app.as_deref()?)?)))
        .collect();
    let tools = &detection.tools;
    let mut lookups: Vec<(String, Lookup)> = Vec::new();
    for (source, tracked) in &sources {
        if let Ok(tracked) = tracked {
            lookups.push((commit_key(tracked), Box::new(move || newest_commit(source, tracked))));
        }
    }
    for (_, app) in &apps {
        lookups.push((app.repo.clone(), Box::new(|| release.newest_version(&app.repo))));
    }
    if let Some(node) = tools.node.as_ref().filter(|node| !node.managed) {
        lookups.push((node_key(node), Box::new(|| release.newest_node(major(&node.version)))));
    }
    if tools.git.as_ref().is_some_and(|git| !git.managed) {
        lookups.push((GIT_FOR_WINDOWS.into(), Box::new(|| release.newest_version(GIT_FOR_WINDOWS))));
    }
    let known = &look_up(lookups);
    let mut items: Vec<Item> = detection
        .installations
        .iter()
        .filter(|item| item.source.has_plugin)
        .map(|item| plugin_item(item, latest))
        .collect();
    items.extend(sources.iter().map(|(source, tracked)| mod_item(detection, source, tracked, known)));
    items.extend(tools.node.as_ref().map(|node| tool_item("node", node, known.get(&node_key(node)))));
    items.extend(tools.git.as_ref().map(|git| tool_item("git", git, known.get(GIT_FOR_WINDOWS))));
    items.extend(pnpm_items(detection));
    items.extend(apps.iter().map(|(client, app)| app_item(client, app, known)));
    items
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tool(version: &str, managed: bool) -> Tool {
        Tool {
            path: PathBuf::new(),
            version: version.into(),
            managed,
        }
    }

    #[test]
    fn only_private_tools_can_be_updated() {
        let newest = Ok("99.0.0".to_string());
        assert_eq!(tool_item("node", &tool("22.1.0", true), Some(&newest)).state, State::Available);
        let pinned = &definitions::get().find_tool("node").version;
        assert_eq!(tool_item("node", &tool(pinned, true), Some(&newest)).state, State::Newest);
        assert_eq!(tool_item("node", &tool("22.1.0", false), Some(&newest)).state, State::Manual);
        assert_eq!(tool_item("node", &tool("99.0.0", false), Some(&newest)).state, State::Newest);
        assert_eq!(tool_item("node", &tool("22.1.0", false), Some(&Err("offline".into()))).state, State::Unknown);
    }

    #[test]
    fn addresses_of_the_same_repository_are_equal() {
        let official = tidy(&definitions::get().find_mod("vencord").unwrap().repo);
        for address in [
            "https://github.com/Vendicated/Vencord",
            concat!("git", "@github.com:vendicated/vencord.git"),
            "https://github.com/Vendicated/Vencord/",
        ] {
            assert_eq!(tidy(address), official);
        }
        assert_ne!(tidy("https://github.com/someone/Vencord"), official);
    }

    #[test]
    fn every_check_asks_each_server_once() {
        let ask = |answer: &'static str| -> Vec<(String, Lookup)> {
            vec![
                ("a".into(), Box::new(move || Ok(answer.into()))),
                ("a".into(), Box::new(|| Err("asked twice".into()))),
                ("b".into(), Box::new(|| Err("offline".into()))),
            ]
        };
        assert_eq!(look_up(ask("1"))["a"], Ok("1".into()));
        let known = look_up(ask("2"));
        assert_eq!((&known["a"], &known["b"]), (&Ok("2".into()), &Err("offline".into())));
    }
}
