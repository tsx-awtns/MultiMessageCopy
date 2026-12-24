// Nexus Realm
// File: environment/mod.rs
// Purpose: The dependency and environment manager: what a build needs, private copies of missing tools, new source folders and their cleanup.

use crate::definitions::{self, ManagedTool};
use crate::detection::sources::SourceFolder;
use crate::detection::tools::{self, Need, Tools, managed_folder, managed_programs};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::TempFolder;
use crate::installation::lock::FolderLock;
use crate::logging::Progress;
use crate::platform::free_space;
use crate::transaction::{Plan, State, ToolRecord, Transaction, point};
use crate::update::release::{ReleaseSource, fetch_file};
use crate::update::{Comparison, compare};
use crate::verification::{Limits, extract_archive};
use std::path::{Path, PathBuf};

const TOOL_LIMITS: Limits = Limits {
    bytes: 512 * 1024 * 1024,
    entries: 20_000,
};
const TOOL_SPACE: u64 = 500 * 1024 * 1024;
const SOURCE_SPACE: u64 = 1536 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Reason {
    Missing,
    TooOld,
    Damaged,
}

#[derive(Debug, Clone)]
pub struct Lack {
    pub tool: &'static ManagedTool,
    pub reason: Reason,
}

impl Lack {
    pub fn describe(&self) -> &'static str {
        match self.reason {
            Reason::Missing => "missing",
            Reason::TooOld => "too old",
            Reason::Damaged => "not working",
        }
    }

    pub fn megabytes(&self) -> u64 {
        self.tool.bytes.div_ceil(1024 * 1024)
    }
}

pub fn lacking(found: &Tools, need: &Need) -> Vec<Lack> {
    let mut list = Vec::new();
    let known = definitions::get();
    if !need.accepts_node(found) {
        let reason = match &found.node {
            Some(node) if tools::major(&node.version) < need.node => Reason::TooOld,
            None if !found.damaged.iter().any(|name| name == "node") => Reason::Missing,
            _ => Reason::Damaged,
        };
        list.push(Lack {
            tool: known.find_tool("node"),
            reason,
        });
    }
    if found.git.is_none() {
        let damaged = found.damaged.iter().any(|name| name == "git");
        list.push(Lack {
            tool: known.find_tool("git"),
            reason: if damaged { Reason::Damaged } else { Reason::Missing },
        });
    }
    list
}

fn outdated(found: &Tools, wanted: &[String]) -> Vec<(&'static ManagedTool, PathBuf)> {
    let known = definitions::get();
    [("node", &found.node), ("git", &found.git)]
        .into_iter()
        .filter(|(id, _)| wanted.iter().any(|item| item == id))
        .filter_map(|(id, tool)| {
            let (tool, pinned) = (tool.as_ref()?, known.find_tool(id));
            let older = tool.managed && matches!(compare(Some(&tool.version), &pinned.version), Comparison::Newer);
            older.then(|| (pinned, managed_folder().join(format!("{id}-{}", tool.version))))
        })
        .collect()
}

#[derive(Default)]
pub struct Created {
    folders: Vec<PathBuf>,
    replaced: Vec<PathBuf>,
}

impl Created {
    pub fn add(&mut self, folder: PathBuf) {
        self.folders.push(folder);
    }

    pub fn merge(&mut self, mut other: Self) {
        self.folders.append(&mut other.folders);
        self.replaced.append(&mut other.replaced);
    }

    pub fn release(&mut self, used: impl Fn(&Path) -> bool) -> Vec<PathBuf> {
        let (kept, free) = self.folders.drain(..).partition(|folder| used(folder));
        self.folders = free;
        kept
    }

    pub fn contains(&self, folder: &Path) -> bool {
        self.folders.iter().any(|item| crate::platform::same_path(item, folder))
    }

    pub fn is_empty(&self) -> bool {
        self.folders.is_empty()
    }

    pub fn keep(mut self) {
        self.folders.clear();
        for folder in self.replaced.drain(..) {
            crate::platform::remove_folder(&folder);
        }
    }

    pub fn undo(&mut self) -> Vec<PathBuf> {
        self.folders.drain(..).rev().filter(|folder| !crate::platform::remove_folder(folder)).collect()
    }
}

impl Drop for Created {
    fn drop(&mut self) {
        self.undo();
    }
}

pub fn require_space(folder: &Path, bytes: u64) -> Result<(), Failure> {
    match free_space(folder) {
        Some(free) if free < bytes => Err(Failure::refused(format!(
            "There is not enough free space for {}. {} MB are needed, {} MB are free. Nothing was changed.",
            folder.display(),
            bytes / 1024 / 1024,
            free / 1024 / 1024
        ))),
        _ => Ok(()),
    }
}

pub fn require_source_space(parent: &Path) -> Result<(), Failure> {
    require_space(parent, SOURCE_SPACE)
}

fn tool_record(tool: &ManagedTool, id: &str) -> ToolRecord {
    let own = id.rsplit('-').next().unwrap_or(id);
    ToolRecord {
        target: format!("{}-{}", tool.id, tool.version),
        working: format!("new-{}-{own}", tool.id),
        aside: format!("old-{}-{own}", tool.id),
    }
}

fn add_tool(tool: &ManagedTool, release: &ReleaseSource, temp: &Path, progress: &Progress, transaction: &mut Transaction, created: &mut Created) -> Result<(), Failure> {
    let url = release.tool_url(tool);
    let label = format!("{} {}", tool.label, tool.version);
    progress.step(format!("Downloading {label}"), 1.0);
    progress.info(format!("Downloading {url}"));
    let archive = temp.join(format!("{}.zip", tool.id));
    let shown = std::cell::Cell::new(0u32);
    fetch_file(&url, &tool.sha256, tool.bytes, &archive, progress, |part| {
        let percent = (part * 100.0) as u32;
        if percent >= shown.get() + 5 {
            shown.set(percent);
            progress.step(format!("Downloading {label}, {percent} percent"), 1.0 + part * 8.0);
        }
    })?;
    progress.ok(format!("The checksum of {label} is right."));
    progress.step(format!("Unpacking {label}"), 9.0);
    let root = managed_folder();
    std::fs::create_dir_all(&root)?;
    let mut partial = Created::default();
    let names = tool_record(tool, &transaction.record.id);
    let working = root.join(&names.working);
    partial.add(working.clone());
    let unpacked = std::fs::File::open(&archive)
        .map_err(|error| error.to_string())
        .and_then(|file| extract_archive(std::io::BufReader::new(file), &working, TOOL_LIMITS, || progress.cancelled()));
    if progress.cancelled() {
        return Err(Failure::new(exit::CANCELLED, "Stopped by you."));
    }
    unpacked.map_err(|message| Failure::new(exit::DOWNLOAD, format!("{label} could not be unpacked: {message}")))?;
    let (target, aside) = (root.join(&names.target), root.join(&names.aside));
    if transaction.record.state == State::Preparing {
        transaction.enter(State::Prepared, "prepared")?;
    }
    transaction.enter(State::Applying, "tool")?;
    if target.exists() {
        std::fs::rename(&target, &aside)?;
    }
    if let Err(error) = std::fs::rename(working.join(&tool.root), &target) {
        if aside.exists() {
            std::fs::rename(&aside, &target)?;
        }
        return Err(error.into());
    }
    point("tool-moved");
    if aside.exists() {
        crate::platform::remove_folder(&aside);
    }
    created.add(target);
    progress.ok(format!("{label} is ready as a private copy. Windows was not changed."));
    Ok(())
}

pub fn prepare(need: &Need, options: &Options, progress: &Progress) -> Result<(Tools, Created), Failure> {
    let mut created = Created::default();
    let found = tools::detect_for(need);
    let list = lacking(&found, need);
    let updates = outdated(&found, &options.update_tools);
    if list.is_empty() && updates.is_empty() {
        return Ok((found, created));
    }
    let names: Vec<String> = list.iter().map(|lack| format!("{} is {}", lack.tool.label, lack.describe())).collect();
    if !options.setup_tools && !list.is_empty() {
        return Err(Failure::refused(format!(
            "{}. Open MultiMessageCopy Setup and choose Repair, or add --setup-tools, to get private copies for the build. Nothing was changed.",
            names.join(", ")
        )));
    }
    let wanted: Vec<&'static ManagedTool> = list.iter().map(|lack| lack.tool).chain(updates.iter().map(|(tool, _)| *tool)).collect();
    let labels: Vec<&str> = wanted.iter().map(|tool| tool.label.as_str()).collect();
    progress.info(format!("Setup gets private copies that only it uses: {}", labels.join(", ")));
    require_space(&managed_folder(), TOOL_SPACE)?;
    let _lock = FolderLock::take(&managed_folder())?;
    crate::recovery::guard(&managed_folder())?;
    let temp = TempFolder::new()?;
    let mut transaction = Transaction::begin(&Plan {
        operation: "tools",
        root: &managed_folder(),
        mod_id: "",
        target: "",
        app: None,
    })?;
    let names: Vec<ToolRecord> = wanted.iter().map(|tool| tool_record(tool, &transaction.record.id)).collect();
    transaction.update(|record| record.tools = names)?;
    for tool in wanted {
        if let Err(failure) = add_tool(tool, &options.release, &temp.0, progress, &mut transaction, &mut created) {
            drop(created);
            crate::recovery::end_tools(&mut transaction)?;
            return Err(failure);
        }
    }
    transaction.enter(State::Verifying, "verify")?;
    let ready = tools::detect_for(need);
    let still = lacking(&ready, need);
    if let Some(lack) = still.first() {
        drop(created);
        crate::recovery::end_tools(&mut transaction)?;
        return Err(Failure::refused(format!(
            "{} {} does not work here or is not new enough for this source folder. Look for a newer MultiMessageCopy Setup. Nothing was changed.",
            lack.tool.label, lack.tool.version
        )));
    }
    transaction.enter(State::Committed, "committed")?;
    created.replaced.extend(updates.into_iter().map(|(_, folder)| folder).filter(|folder| folder.is_dir()));
    Ok((ready, created))
}

pub fn update_tools(options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let (_, created) = prepare(&Need::general(), options, progress)?;
    let mut outcome = Outcome::success("The private build tools are up to date.");
    if created.is_empty() {
        outcome.code = exit::UP_TO_DATE;
    }
    created.keep();
    Ok(outcome)
}

pub fn prepare_for(source: &SourceFolder, options: &Options, progress: &Progress) -> Result<(Tools, Created), Failure> {
    prepare(&Need::of(source), options, progress)
}

pub fn has_private_tools() -> bool {
    definitions::get().tools.items.iter().any(|tool| managed_programs(tool).is_some())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::detection::tools::Tool;

    fn tool(version: &str) -> Option<Tool> {
        Some(Tool {
            path: PathBuf::new(),
            version: version.into(),
            managed: false,
        })
    }

    #[test]
    fn missing_space_stops_before_any_change() {
        let folder = std::env::temp_dir();
        assert!(require_space(&folder, 1).is_ok());
        let failure = require_space(&folder, u64::MAX).unwrap_err();
        assert_eq!(failure.code, crate::engine::exit::REFUSED);
        assert!(failure.message.contains("Nothing was changed."));
    }

    #[test]
    fn only_unfit_tools_are_replaced() {
        let need = Need::general();
        let complete = Tools {
            node: tool("24.1.0"),
            npm: tool("11.0.0"),
            git: tool("2.40.0"),
            ..Default::default()
        };
        assert!(lacking(&complete, &need).is_empty());
        let old = Tools {
            node: tool("18.0.0"),
            damaged: vec!["git".into()],
            git: None,
            ..complete
        };
        let reasons: Vec<Reason> = lacking(&old, &need).into_iter().map(|lack| lack.reason).collect();
        assert_eq!(reasons, [Reason::TooOld, Reason::Damaged]);
        let none = lacking(&Tools::default(), &need);
        assert!(none.len() == 2 && none.iter().all(|lack| lack.reason == Reason::Missing));
    }

    #[test]
    fn downloads_are_pinned() {
        for tool in &definitions::get().tools.items {
            assert!(tool.url.starts_with("https://") && tool.url.contains(&tool.site));
            assert!(tool.sha256.len() == 64 && tool.sha256.chars().all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase()));
            assert!(tool.url.contains(&tool.version) && tool.bytes > 0);
        }
    }

    #[test]
    fn a_folder_that_is_still_in_use_is_removed_a_moment_later() {
        let base = std::env::temp_dir().join(format!("mmc-busy-{}", std::process::id()));
        std::fs::create_dir_all(&base).unwrap();
        let program = base.join("busy.exe");
        std::fs::copy(std::env::current_exe().unwrap(), &program).unwrap();
        let keeper = std::thread::spawn({
            use std::os::windows::fs::OpenOptionsExt;
            let file = std::fs::OpenOptions::new().read(true).share_mode(1).open(&program).unwrap();
            move || {
                std::thread::sleep(std::time::Duration::from_millis(700));
                drop(file);
            }
        });
        let mut created = Created::default();
        created.add(base.clone());
        assert!(created.undo().is_empty() && !base.exists());
        keeper.join().unwrap();
    }

    #[test]
    fn unfinished_folders_are_removed() {
        let base = std::env::temp_dir().join(format!("mmc-created-{}", std::process::id()));
        for name in ["kept", "removed"] {
            std::fs::create_dir_all(base.join(name).join("inner")).unwrap();
        }
        let mut kept = Created::default();
        kept.add(base.join("kept"));
        kept.keep();
        let mut removed = Created::default();
        removed.add(base.join("removed"));
        drop(removed);
        assert!(base.join("kept").exists() && !base.join("removed").exists());
        let _ = std::fs::remove_dir_all(base);
    }
}
