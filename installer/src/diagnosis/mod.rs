// Nexus Realm
// File: diagnosis/mod.rs
// Purpose: Looks at everything an installation needs and says what is wrong and what helps. It changes nothing.

pub mod report;

use crate::browser::{self, Engine, Setup};
use crate::configuration::{backup_root, config_file, data_folder, read_json};
use crate::detection::sources::SourceFolder;
use crate::detection::tools::{Need, Tool};
use crate::detection::{Detection, Installation, build_files, renderer_file};
use crate::environment::{Lack, Reason, lacking};
use crate::platform::free_space;
use crate::recovery::{self, Case, Kind};
use crate::update::client_mod::{assert_git, assert_no_own_commits, commit_of_build, head, read, short};
use crate::update::local_changes::{changed_files, shown};
use crate::update::release::Release;
use serde::Serialize;
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

const NEEDED_SPACE: u64 = 500 * 1024 * 1024;
const MISSING_SHOWN: usize = 6;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Area {
    Tools,
    Apps,
    Folder,
    Installation,
    Recovery,
    Network,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Level {
    Good,
    Info,
    Warning,
    Problem,
}

#[derive(Debug, Clone, Serialize)]
pub struct Finding {
    pub area: Area,
    pub level: Level,
    pub title: String,
    pub text: String,
    pub solution: Option<&'static str>,
}

const SOLVE_REPAIR: &str = "Choose Repair to install the packages again and build.";
const SOLVE_RIGHTS: &str = "Check who may change this folder in its Windows properties.";
const SOLVE_IN_USE: &str = "Close the programs that use this file, or restart Windows, and try again.";
const SOLVE_RECOVERY: &str = "Open Recovery on the first page and decide what should happen.";
const SOLVE_SPACE: &str = "Free some space on this drive.";
const SOLVE_NETWORK: &str = "Check your internet connection, firewall or proxy and try again later.";
const SOLVE_RESTART: &str = "Restart the app.";
const SOLVE_BROWSER: &str = "Open Browser setup in Setup and follow the steps.";
const SOLVE_TOOLS: &str = "Setup can add what it needs, after you agree.";

struct Findings(Vec<Finding>);

impl Findings {
    fn add(&mut self, area: Area, level: Level, title: impl Into<String>, text: impl Into<String>, solution: Option<&'static str>) {
        self.0.push(Finding {
            area,
            level,
            title: title.into(),
            text: text.into(),
            solution,
        });
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Access {
    Free,
    Denied,
    InUse,
    Unknown,
}

fn access(file: &Path) -> Access {
    match std::fs::OpenOptions::new().write(true).open(file) {
        Ok(_) => Access::Free,
        Err(error) if matches!(error.raw_os_error(), Some(32 | 33)) => Access::InUse,
        Err(error) if error.kind() == std::io::ErrorKind::PermissionDenied => Access::Denied,
        Err(_) => Access::Unknown,
    }
}

fn check_tools(detection: &Detection, found: &mut Findings) {
    let tools = &detection.tools;
    let lacks = lacking(tools, &Need::general());
    for (name, tool) in [("Node.js", &tools.node), ("npm", &tools.npm), ("pnpm", &tools.pnpm), ("Git", &tools.git)] {
        if let Some(Tool { version, managed, .. }) = tool {
            let version = if *managed { format!("{version} (private)") } else { version.clone() };
            found.add(Area::Tools, Level::Good, name, version, None);
        }
    }
    for Lack { tool, reason } in lacks {
        let text = match reason {
            Reason::Missing => format!("{} is missing", tool.label),
            Reason::TooOld => format!("{} is too old", tool.label),
            Reason::Damaged => format!("{} is not working", tool.label),
        };
        found.add(Area::Tools, Level::Warning, tool.label.clone(), text, Some(SOLVE_TOOLS));
    }
}

fn check_apps(detection: &Detection, found: &mut Findings) {
    for client in &detection.clients {
        let title = format!("{} {}", client.name, client.version.as_deref().unwrap_or("")).trim().to_string();
        let supported = client.app.is_some() || client.is_classic;
        let text = match &client.loads {
            _ if !supported => "Runs as Discord Phoenix, which is not supported".to_string(),
            Some(loads) => loads.display().to_string(),
            None => "Not installed".to_string(),
        };
        found.add(Area::Apps, if supported && client.loads.is_some() { Level::Good } else { Level::Info }, title, text, None);
    }
    for browser in &detection.browsers {
        found.add(
            Area::Apps,
            Level::Info,
            browser.name.clone(),
            format!("Version {}", browser.version.as_deref().unwrap_or("-")),
            None,
        );
    }
}

pub fn missing_packages(root: &Path) -> Vec<String> {
    let Some(package) = read_json(&root.join("package.json")) else { return Vec::new() };
    let names: BTreeSet<String> = ["dependencies", "devDependencies"]
        .iter()
        .filter_map(|kind| package.get(kind)?.as_object())
        .flat_map(|list| list.keys().cloned())
        .collect();
    names
        .into_iter()
        .filter(|name| read_json(&root.join("node_modules").join(name).join("package.json")).is_none())
        .collect()
}

fn check_git(source: &SourceFolder, found: &mut Findings) {
    let title = &source.label;
    if let Err(failure) = assert_git(source) {
        found.add(Area::Folder, Level::Info, title, failure.message, None);
        return;
    }
    match head(source) {
        Ok(commit) => {
            let branch = read(&source.root, &["symbolic-ref", "--quiet", "--short", "HEAD"]).unwrap_or_else(|_| "HEAD".into());
            found.add(Area::Folder, Level::Good, title, format!("Git: {branch}, {}", short(&commit)), None);
        }
        Err(failure) => {
            found.add(Area::Folder, Level::Problem, title, failure.message, None);
            return;
        }
    }
    if let Ok(files) = changed_files(source)
        && !files.is_empty()
    {
        found.add(Area::Folder, Level::Info, title, format!("Files you changed: {}. They are kept.", shown(&files)), None);
    }
    if read(&source.root, &["rev-parse", "--verify", "--quiet", "@{upstream}"]).is_ok()
        && let Err(failure) = assert_no_own_commits(source)
    {
        found.add(Area::Folder, Level::Info, title, failure.message, None);
    }
}

fn check_access(source: &SourceFolder, installations: &[&Installation], found: &mut Findings) {
    let mut files = vec![source.root.join("package.json")];
    files.extend(
        crate::package::all_files(&source.plugin)
            .unwrap_or_default()
            .into_iter()
            .map(|name| source.plugin.join(name)),
    );
    for item in installations {
        files.extend(build_files(source, &item.target, item.app.as_deref()));
    }
    files.sort();
    files.dedup();
    let running = installations.iter().any(|item| item.running);
    for file in files.into_iter().filter(|file| file.is_file()) {
        let name = file.strip_prefix(&source.root).unwrap_or(&file).display().to_string();
        match access(&file) {
            Access::Denied => found.add(
                Area::Folder,
                Level::Problem,
                &source.label,
                format!("There is no permission to change {name}."),
                Some(SOLVE_RIGHTS),
            ),
            Access::InUse => found.add(
                Area::Folder,
                if running { Level::Info } else { Level::Warning },
                &source.label,
                format!("{name} is used by another program."),
                (!running).then_some(SOLVE_IN_USE),
            ),
            Access::Free | Access::Unknown => {}
        }
    }
}

fn check_space(title: &str, folder: &Path, found: &mut Findings) {
    let Some(free) = free_space(folder) else { return };
    let megabytes = free / 1024 / 1024;
    if free < NEEDED_SPACE {
        let text = format!(
            "There is not enough free space for {}. {} MB are needed, {megabytes} MB are free.",
            folder.display(),
            NEEDED_SPACE / 1024 / 1024
        );
        found.add(Area::Folder, Level::Problem, title, text, Some(SOLVE_SPACE));
    } else {
        found.add(Area::Folder, Level::Good, title, format!("{megabytes} MB are free on this drive."), None);
    }
}

fn check_folder(source: &SourceFolder, detection: &Detection, found: &mut Findings) {
    let installations: Vec<&Installation> = detection
        .installations
        .iter()
        .filter(|item| crate::platform::same_path(&item.source.root, &source.root))
        .collect();
    found.add(
        Area::Folder,
        Level::Good,
        format!("{} {}", source.label, source.mod_version),
        source.root.display().to_string(),
        None,
    );
    if let Some(problem) = &source.problem {
        found.add(Area::Folder, Level::Problem, &source.label, problem, None);
        return;
    }
    check_git(source, found);
    let missing = missing_packages(&source.root);
    if !missing.is_empty() {
        let mut names = missing[..missing.len().min(MISSING_SHOWN)].join(", ");
        if missing.len() > MISSING_SHOWN {
            names.push_str(&format!(", +{}", missing.len() - MISSING_SHOWN));
        }
        let text = format!("Packages of {} are missing or damaged: {names}", source.label);
        found.add(Area::Folder, Level::Problem, &source.label, text, Some(SOLVE_REPAIR));
    }
    check_access(source, &installations, found);
    check_space(&source.label, &source.root, found);
}

fn check_installation(item: &Installation, detection: &Detection, found: &mut Findings) {
    let source = &item.source;
    let mut add = |level: Level, text: String, solution: Option<&'static str>| found.add(Area::Installation, level, &item.label, text, solution);
    let version = source.plugin_version.as_deref().unwrap_or("-");
    let build = renderer_file(source, &item.target, item.app.as_deref());
    add(Level::Good, format!("Version {version}"), None);
    if let Some(built) = build.as_deref().and_then(commit_of_build)
        && let Ok(commit) = head(source)
    {
        if commit.starts_with(&built) {
            add(Level::Good, format!("Build: {}, {}", item.built_version.as_deref().unwrap_or("-"), short(&built)), None);
        } else {
            let text = format!(
                "The source code is at {}, but the build is still from {}. The update only builds it again.",
                short(&commit),
                short(&built)
            );
            add(Level::Warning, text, None);
        }
    }
    let harmless = |issue: &str| issue.starts_with("No client loads");
    for issue in &item.issues {
        add(
            if harmless(issue) { Level::Info } else { Level::Problem },
            issue.clone(),
            (!harmless(issue)).then_some(SOLVE_REPAIR),
        );
    }
    if !item.shared_with.is_empty() {
        add(Level::Info, format!("{} use the same folder.", item.shared_with.join(", ")), None);
    }
    let built_at = build.and_then(|file| std::fs::metadata(file).ok()?.modified().ok());
    for client in item.clients.iter().filter_map(|key| detection.client(key)).filter(|client| client.running) {
        if let (Some(started), Some(built_at)) = (client.started, built_at)
            && started < built_at
        {
            let text = format!("{} may still be running with an older build. Restart it to be sure.", client.name);
            add(Level::Warning, text, Some(SOLVE_RESTART));
        }
    }
    if let Some(web) = &item.web {
        for engine in [Engine::Chromium, Engine::Firefox] {
            let folder = browser::folder(source, engine);
            match web.extension(engine) {
                Ok(extension) => add(
                    Level::Good,
                    format!("The extension {} {} is ready in {}", extension.name, extension.version, folder.display()),
                    None,
                ),
                Err(problem) if !item.issues.contains(problem) => add(Level::Warning, problem.clone(), Some(SOLVE_REPAIR)),
                Err(_) => {}
            }
        }
        match &web.setup {
            Setup::Confirmed(id) => {
                let name = browser::definition(id).map_or(id.as_str(), |item| item.name);
                add(Level::Info, format!("In the browser: confirmed by you for {name}"), None);
            }
            _ => add(Level::Info, web.next_step().unwrap_or_default().into(), Some(SOLVE_BROWSER)),
        }
        add(
            Level::Info,
            "Whether the browser has loaded the extension is unknown. Setup does not read browser data.".into(),
            None,
        );
    }
    add(Level::Info, format!("Backups: {}", crate::rollback::available(item).len()), None);
}

pub fn describe(case: &Case) -> String {
    let folder = case.root.as_ref().map(|root| root.display().to_string()).unwrap_or_else(|| case.id.clone());
    match case.kind {
        Kind::Newer => "This change was made by a newer version. Use the newest MultiMessageCopy Setup to undo it.".into(),
        Kind::Damaged => "The recovery information is damaged, so nothing can be restored safely. The backups were kept.".into(),
        Kind::Unstarted => "The change stopped before anything was changed.".into(),
        Kind::Incomplete | Kind::Older => format!("A rollback is not complete: {folder}"),
        Kind::Interrupted => format!("A change was interrupted: {folder}"),
    }
}

fn check_recovery(cases: &[Case], found: &mut Findings) {
    for case in cases {
        let (level, solution) = if case.kind == Kind::Unstarted {
            (Level::Info, None)
        } else {
            (Level::Problem, Some(SOLVE_RECOVERY))
        };
        found.add(Area::Recovery, level, case.id.clone(), describe(case), solution);
        for problem in &case.problems {
            found.add(Area::Recovery, level, case.id.clone(), problem.clone(), None);
        }
    }
}

fn check_data(found: &mut Findings) {
    let config = config_file();
    if config.is_file() && read_json(&config).is_none() {
        found.add(
            Area::Installation,
            Level::Problem,
            "mmc-config.json",
            "The list of installations cannot be read.",
            Some("Install the plugin again for your apps. Setup then writes a new list."),
        );
    }
    let folder = [backup_root(), data_folder(), crate::platform::roaming()].into_iter().find(|folder| folder.is_dir());
    if let Some(folder) = folder {
        check_space("MultiMessageCopy", &folder, found);
    }
}

pub fn look(detection: &Detection, latest: &Result<Release, String>) -> Vec<Finding> {
    let mut found = Findings(Vec::new());
    let roots: Vec<PathBuf> = detection.sources.iter().map(|source| source.root.clone()).collect();
    check_recovery(&recovery::cases(&roots), &mut found);
    for item in detection.installations.iter().filter(|item| item.source.has_plugin) {
        check_installation(item, detection, &mut found);
    }
    for source in &detection.sources {
        check_folder(source, detection, &mut found);
    }
    check_data(&mut found);
    check_apps(detection, &mut found);
    check_tools(detection, &mut found);
    match latest {
        Ok(release) => found.add(Area::Network, Level::Good, "GitHub", format!("The newest release is {}.", release.version), None),
        Err(error) => found.add(Area::Network, Level::Warning, "GitHub", error, Some(SOLVE_NETWORK)),
    }
    found.0
}

pub fn problems(findings: &[Finding]) -> usize {
    findings.iter().filter(|finding| matches!(finding.level, Level::Problem | Level::Warning)).count()
}

pub fn exit_code(findings: &[Finding]) -> i32 {
    use crate::engine::exit;
    if findings.iter().any(|finding| finding.area == Area::Recovery && finding.level == Level::Problem) {
        exit::RECOVERY
    } else if findings.iter().any(|finding| finding.level == Level::Problem) {
        exit::FAILED
    } else {
        exit::OK
    }
}

pub fn reports_folder() -> PathBuf {
    data_folder().join("reports")
}

pub fn reports() -> Vec<PathBuf> {
    std::fs::read_dir(reports_folder())
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.starts_with(report::PREFIX) && name.ends_with(".txt"))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_packages_are_named() {
        let root = std::env::temp_dir().join(format!("mmc-packages-{}", std::process::id()));
        std::fs::create_dir_all(root.join("node_modules").join("@scope").join("good")).unwrap();
        std::fs::create_dir_all(root.join("node_modules").join("broken")).unwrap();
        std::fs::write(
            root.join("package.json"),
            r#"{"dependencies":{"@scope/good":"1","broken":"1"},"devDependencies":{"gone":"1"}}"#,
        )
        .unwrap();
        std::fs::write(root.join("node_modules/@scope/good/package.json"), "{}").unwrap();
        std::fs::write(root.join("node_modules/broken/package.json"), "{").unwrap();
        assert_eq!(missing_packages(&root), ["broken", "gone"]);
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn locked_and_protected_files_are_told_apart() {
        let file = std::env::temp_dir().join(format!("mmc-access-{}", std::process::id()));
        std::fs::write(&file, "x").unwrap();
        assert_eq!(access(&file), Access::Free);
        #[cfg(windows)]
        {
            let mut options = std::fs::OpenOptions::new();
            options.read(true);
            std::os::windows::fs::OpenOptionsExt::share_mode(&mut options, 1);
            let held = options.open(&file).unwrap();
            assert_eq!(access(&file), Access::InUse);
            drop(held);
        }
        assert_eq!(std::fs::read(&file).unwrap(), b"x");
        let _ = std::fs::remove_file(file);
    }
}
