// Nexus Realm
// File: recovery/mod.rs
// Purpose: Finds changes that were interrupted, says what happened, and puts a folder back into its earlier state. Can be repeated as often as needed.

use crate::configuration::{backup_root, installation_id, remove_install, save_install};
use crate::detection::sources::{SourceFolder, read_source};
use crate::detection::tools::Need;
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::lock::{FolderLock, is_busy};
use crate::installation::restore::{DAMAGED, Restored, SavedFolder};
use crate::installation::run::{Runner, args, pnpm_runner, run_to_end};
use crate::installation::{TempFolder, files};
use crate::logging::Progress;
use crate::platform::{is_link, remove_folder};
use crate::transaction::journal::Damage;
use crate::transaction::{self, FolderRecord, Found, Record, State, Transaction, all, open_for};
use crate::update::local_changes::LocalChanges;
use crate::update::{client_mod, going_back};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const HELPERS: [&str; 6] = ["node.exe", "git.exe", "cmd.exe", "pnpm.exe", "npm.exe", "esbuild.exe"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum Kind {
    Interrupted,
    Incomplete,
    Unstarted,
    Damaged,
    Newer,
    Older,
}

#[derive(Debug, Clone, Serialize)]
pub struct Case {
    pub id: String,
    pub kind: Kind,
    pub root: Option<PathBuf>,
    pub operation: String,
    pub step: String,
    pub started: String,
    pub program: String,
    pub version_before: Option<String>,
    pub version_after: Option<String>,
    pub problems: Vec<String>,
    pub restorable: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Choice {
    Restore,
    Keep,
}

fn assert_backups(record: &Record) -> Result<(), String> {
    let unusable = |error: String| format!("The backup cannot be used: {error}.");
    for part in [&record.plugin, &record.build].into_iter().flatten() {
        SavedFolder::of_record(part, SystemTime::now(), PathBuf::new()).map_err(|error| unusable(error.to_string()))?;
    }
    if let Some(name) = record.source.as_ref().and_then(|step| step.backup.as_ref())
        && !backup_root().join(name).join("index").is_file()
    {
        return Err(unusable(DAMAGED.into()));
    }
    Ok(())
}

fn case_of(found: &Found, roots: &[PathBuf]) -> Case {
    let id = found.folder.file_name().map(|name| name.to_string_lossy().to_string()).unwrap_or_default();
    match &found.content {
        Ok(record) => {
            let backups = if record.state == State::Preparing { Ok(()) } else { assert_backups(record) };
            Case {
                id,
                kind: match record.state {
                    State::Preparing => Kind::Unstarted,
                    State::RecoveryRequired => Kind::Incomplete,
                    _ => Kind::Interrupted,
                },
                root: Some(PathBuf::from(&record.root)),
                operation: record.operation.clone(),
                step: record.step.clone(),
                started: record.started.clone(),
                program: record.program.clone(),
                version_before: record.version_before.clone(),
                version_after: record.version_after.clone(),
                restorable: backups.is_ok(),
                problems: record.problems.iter().cloned().chain(backups.err()).collect(),
            }
        }
        Err(damage) => Case {
            id,
            kind: if *damage == Damage::Newer { Kind::Newer } else { Kind::Damaged },
            root: roots.iter().find(|root| crate::installation::lock::folder_keys(root).contains(&found.key)).cloned(),
            operation: String::new(),
            step: String::new(),
            started: String::new(),
            program: String::new(),
            version_before: None,
            version_after: None,
            problems: match damage {
                Damage::Unsafe(what) => vec![what.clone()],
                _ => Vec::new(),
            },
            restorable: false,
        },
    }
}

pub fn cases(roots: &[PathBuf]) -> Vec<Case> {
    let mut found: Vec<Case> = all().iter().filter(|found| found.is_open()).map(|found| case_of(found, roots)).collect();
    for root in roots {
        let notes = LocalChanges::backups_of(root).into_iter().filter(|folder| going_back::is_unfinished(folder));
        found.extend(notes.map(|folder| Case {
            id: folder.file_name().map(|name| name.to_string_lossy().to_string()).unwrap_or_default(),
            kind: Kind::Older,
            root: Some(root.clone()),
            operation: "update-mod".into(),
            step: "rollback".into(),
            started: String::new(),
            program: String::new(),
            version_before: None,
            version_after: None,
            problems: Vec::new(),
            restorable: true,
        }));
    }
    found.retain(|case| case.root.as_deref().is_none_or(|root| !is_busy(root)));
    found
}

pub fn blocks(root: &Path) -> bool {
    !open_for(root).is_empty() || LocalChanges::backups_of(root).iter().any(|folder| going_back::is_unfinished(folder))
}

pub fn guard(root: &Path) -> Result<(), Failure> {
    if blocks(root) {
        return Err(Failure::new(
            exit::RECOVERY,
            format!(
                "An earlier change of this folder was interrupted: {}. Open MultiMessageCopy Setup and choose Recovery first. Nothing was changed.",
                root.display()
            ),
        ));
    }
    Ok(())
}

pub fn discard_unstarted() {
    for found in all() {
        if let Ok(record) = found.content
            && record.state == State::Preparing
            && record.process != std::process::id()
            && let Ok(_lock) = FolderLock::take(Path::new(&record.root))
        {
            let _ = discard(&mut Transaction::of(found.folder, record));
        }
    }
}

fn own_backups(record: &Record) -> Vec<PathBuf> {
    record
        .backups()
        .into_iter()
        .map(|name| backup_root().join(name))
        .filter(|path| path.is_dir() && !is_link(path))
        .collect()
}

fn remove_partial(record: &Record) -> bool {
    let root = Path::new(&record.root);
    record
        .partial
        .as_ref()
        .and_then(|name| Some(root.parent()?.join(name)))
        .filter(|path| path.exists() && !is_link(path))
        .is_none_or(|path| remove_folder(&path))
}

pub fn discard(transaction: &mut Transaction) -> Result<(), Failure> {
    if transaction.record.state != State::Preparing {
        return Err(Failure::refused("This change has already begun."));
    }
    let mut found = Restored::default();
    for folder in own_backups(&transaction.record) {
        if !remove_folder(&folder) {
            found.fail(folder.display().to_string(), "it is in use");
        }
    }
    if !remove_partial(&transaction.record) {
        found.fail(transaction.record.partial.clone().unwrap_or_default(), "it is in use");
    }
    found = found.join(tools_back(&transaction.record));
    if found.is_complete() { transaction.close(&found) } else { Err(found.failure()) }
}

pub fn tidy(record: &Record) {
    if let Some(name) = record.build.as_ref().and_then(|part| part.backup.as_ref()) {
        remove_folder(&backup_root().join(name));
    }
}

fn tools_back(record: &Record) -> Restored {
    let mut found = Restored::default();
    let root = crate::detection::tools::managed_folder();
    for tool in &record.tools {
        let [target, working, aside] = [&tool.target, &tool.working, &tool.aside].map(|name| root.join(name));
        if working.exists() && !remove_folder(&working) {
            found.fail(tool.working.clone(), "it is in use");
        }
        if aside.is_dir() {
            let done = if target.exists() {
                remove_folder(&aside)
            } else {
                std::fs::rename(&aside, &target).is_ok()
            };
            if !done {
                found.fail(tool.aside.clone(), "it is in use");
            }
        }
    }
    found
}

pub fn end_tools(transaction: &mut Transaction) -> Result<Restored, Failure> {
    if transaction.record.state != State::Preparing {
        transaction.enter(State::RollingBack, "rollback")?;
    }
    let mut back = tools_back(&transaction.record);
    if !remove_partial(&transaction.record) {
        back.fail(transaction.record.partial.clone().unwrap_or_default(), "it is in use");
    }
    if transaction.record.state == State::RollingBack || back.is_complete() {
        transaction.close(&back)?;
    }
    Ok(back)
}

fn folder_back(part: Option<&FolderRecord>, target: &Path, label: &str, planned: PathBuf, since: SystemTime) -> Option<Restored> {
    let part = part?;
    Some(match SavedFolder::of_record(part, since, planned) {
        Ok(saved) => saved.put_back(target, label),
        Err(error) => {
            let mut found = Restored::default();
            found.fail(label, error);
            found
        }
    })
}

pub fn packages_state(root: &Path) -> String {
    let folder = root.join("node_modules");
    let names = |folder: &Path| -> Vec<String> {
        let entries = std::fs::read_dir(folder).into_iter().flatten().flatten();
        entries.map(|entry| entry.file_name().to_string_lossy().to_string()).collect()
    };
    let mut lines = names(&folder);
    for scope in lines.clone().iter().filter(|name| name.starts_with('@') || *name == ".pnpm") {
        lines.extend(names(&folder.join(scope)).into_iter().map(|name| format!("{scope}/{name}")));
    }
    lines.sort();
    for name in [".modules.yaml", ".pnpm/lock.yaml"] {
        lines.push(crate::verification::sha256_file(&folder.join(name)).unwrap_or_default());
    }
    crate::verification::sha256_bytes(lines.join("\n").as_bytes())
}

type GetRunner<'a> = &'a mut dyn FnMut() -> Result<Runner, Failure>;

fn packages_back(record: &Record, source: &SourceFolder, runner: GetRunner, progress: &Progress) -> Restored {
    let mut found = Restored::default();
    let folder = source.root.join("node_modules");
    if !record.packages.touched {
        return found;
    }
    if !record.packages.existed {
        if folder.exists() && !is_link(&folder) && !remove_folder(&folder) {
            found.fail("node_modules", "it is in use");
        }
        return found;
    }
    let moved = record.source.as_ref().is_some_and(|step| client_mod::packages_differ(source, &step.before, &step.after));
    if !moved && (record.packages.complete || packages_state(&source.root) == record.packages.state) {
        return found;
    }
    progress.info(format!("Putting the packages of {} back", source.label));
    let result = runner().and_then(|runner| {
        let mut arguments = runner.prefix.clone();
        arguments.extend(args(&["install", "--frozen-lockfile", "--prefer-offline"]));
        run_to_end(&source.root, &runner.program, &arguments, progress)
    });
    match result {
        Ok(0) => progress.info("The packages were installed again from the lockfile. They work the same, but are not a byte for byte copy."),
        Ok(code) => found.fail("node_modules", format!("pnpm install failed (exit {code})")),
        Err(failure) => found.fail("node_modules", failure.message),
    }
    found
}

fn entries_back(record: &Record) -> Restored {
    let mut found = Restored::default();
    let Some(installs) = &record.installs else { return found };
    let id = installation_id(&record.target, record.app.as_deref().unwrap_or(""), Path::new(&record.root));
    let now: Vec<_> = crate::configuration::saved_installs().into_iter().filter(|install| install.id == id).collect();
    if now == *installs {
        return found;
    }
    let result = match installs.first() {
        Some(install) => save_install(install),
        None => remove_install(&id),
    };
    if let Err(error) = result {
        found.fail("mmc-config.json", error);
    }
    found
}

pub fn put_back(transaction: &mut Transaction, source: &SourceFolder, runner: GetRunner, later: bool, progress: &Progress) -> Restored {
    let failed = |failure: Failure| {
        let mut found = Restored::default();
        found.fail("transactions", failure.message);
        found
    };
    if let Err(failure) = transaction.enter(State::RollingBack, "rollback") {
        return failed(failure);
    }
    let (since, planned_plugin, planned_build) = (transaction.record.since(), transaction.planned("plugin"), transaction.planned("build"));
    let mut found = Restored::default();
    if let Some(step) = &transaction.record.source {
        found = found.join(going_back::return_to(source, step, since, later, progress));
    }
    transaction::point("rollback-source");
    if found.is_complete() {
        found = found.join(packages_back(&transaction.record, source, runner, progress));
    } else if transaction.record.packages.touched {
        found.fail("node_modules", "it needs the earlier version first");
    }
    if let Some(plugin) = folder_back(transaction.record.plugin.as_ref(), &source.plugin, &files::plugin_label(source), planned_plugin, since) {
        if plugin.is_complete() {
            progress.ok(if transaction.record.plugin.as_ref().is_some_and(|part| part.existed) {
                "Rollback: your previous plugin version is back."
            } else {
                "Rollback: the new plugin files were removed."
            });
        }
        found = found.join(plugin);
    }
    transaction::point("rollback-plugin");
    if let Some(build) = folder_back(transaction.record.build.as_ref(), &source.dist(), "dist", planned_build, since) {
        if build.is_complete() && transaction.record.build.as_ref().is_some_and(|part| part.existed) {
            progress.ok(format!("Rollback: your previous {} build is back.", source.label));
        }
        found = found.join(build);
    }
    transaction::point("rollback-build");
    found = found.join(entries_back(&transaction.record));
    if !found.is_complete() {
        for backup in own_backups(&transaction.record) {
            progress.info(format!("Backup: {}", backup.display()));
        }
    }
    if let Err(failure) = transaction.close(&found) {
        found = found.join(failed(failure));
    }
    if found.is_complete() {
        tidy(&transaction.record);
        transaction.forget_planned();
    }
    found
}

fn still_working(record: &Record) -> Option<String> {
    let list = crate::platform::processes::list();
    let mut family = vec![record.process];
    let since = record.since();
    loop {
        let more: Vec<u32> = list
            .iter()
            .filter(|process| family.contains(&process.parent) && !family.contains(&process.id))
            .filter(|process| process.started.is_some_and(|started| started >= since))
            .map(|process| process.id)
            .collect();
        if more.is_empty() {
            break;
        }
        family.extend(more);
    }
    list.iter()
        .find(|process| process.id != record.process && family.contains(&process.id) && HELPERS.iter().any(|name| process.name.eq_ignore_ascii_case(name)))
        .map(|process| process.name.clone())
}

fn wait_for_helpers(record: &Record) -> Result<(), Failure> {
    for _ in 0..20 {
        if still_working(record).is_none() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(500));
    }
    Err(Failure::refused(format!(
        "A program of the interrupted change is still working: {}. Wait until it is done and try again. Nothing was changed.",
        still_working(record).unwrap_or_default()
    )))
}

fn done(root: &Path, found: &Restored) -> Outcome {
    let mut outcome = Outcome::success(format!("Everything is as it was before in {}.", root.display()));
    if !found.foreign.is_empty() {
        outcome.notes.push(format!(
            "These files are not from this run, so they were left alone: {}",
            crate::update::local_changes::shown(&found.foreign)
        ));
    }
    outcome
}

fn keep(found: Found, progress: &Progress) -> Result<Outcome, Failure> {
    match found.content {
        Ok(record) => {
            let backups: Vec<String> = own_backups(&record).iter().map(|path| path.display().to_string()).collect();
            Transaction::of(found.folder, record).enter(State::Failed, "kept")?;
            for backup in &backups {
                progress.info(format!("Backup: {backup}"));
            }
            let mut outcome = Outcome::success("The files stay as they are now. The backups were kept. Use Repair if something does not work.");
            outcome.notes = backups;
            Ok(outcome)
        }
        Err(_) => {
            let name = found.folder.file_name().map(|name| name.to_string_lossy().to_string()).unwrap_or_default();
            std::fs::rename(&found.folder, found.folder.with_file_name(format!("closed-{name}")))?;
            Ok(Outcome::success(
                "The files stay as they are now. The backups were kept. Use Repair if something does not work.",
            ))
        }
    }
}

fn restore(found: Found, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let record = match found.content {
        Ok(record) => record,
        Err(Damage::Newer) => {
            return Err(Failure::new(
                exit::RECOVERY,
                "This change was made by a newer version. Use the newest MultiMessageCopy Setup to undo it. Nothing was changed.",
            ));
        }
        Err(_) => {
            return Err(Failure::new(
                exit::RECOVERY,
                "The recovery information is damaged, so nothing can be restored safely. The backups were kept. Nothing was changed.",
            ));
        }
    };
    wait_for_helpers(&record)?;
    let root = PathBuf::from(&record.root);
    let mut transaction = Transaction::of(found.folder, record);
    if transaction.record.state == State::Preparing {
        discard(&mut transaction)?;
        return Ok(done(&root, &Restored::default()));
    }
    if matches!(transaction.record.operation.as_str(), "tools" | "clone") {
        let tools = transaction.record.operation == "tools";
        let back = end_tools(&mut transaction)?;
        if !back.is_complete() {
            return Err(back.failure());
        }
        return Ok(if tools {
            Outcome::success("The interrupted change of the private build tools was cleaned up. Complete tools stay.")
        } else {
            done(&root, &back)
        });
    }
    let source = read_source(&root).filter(|source| source.mod_id == transaction.record.mod_id).ok_or_else(|| {
        Failure::new(
            exit::RECOVERY,
            format!("The folder is not there or is not the same any more: {}. Nothing was changed.", root.display()),
        )
    })?;
    if transaction.record.plugin.is_some() {
        files::assert_plugin_folder(&source)?;
    }
    assert_backups(&transaction.record).map_err(|error| Failure::new(exit::RECOVERY, format!("{error} Nothing was changed.")))?;
    let mut kept = None;
    let mut runner = || {
        let current = read_source(&root).unwrap_or_else(|| source.clone());
        let (tools, created) = crate::environment::prepare(&Need::of(&current), options, progress)?;
        created.keep();
        let temp = TempFolder::new()?;
        let runner = pnpm_runner(&current, &tools, &temp.0, progress);
        kept = Some(temp);
        runner
    };
    let back = put_back(&mut transaction, &source, &mut runner, true, progress);
    back.report(progress);
    if back.is_complete() { Ok(done(&root, &back)) } else { Err(back.failure()) }
}

fn older(root: &Path, choice: Choice, progress: &Progress) -> Result<Outcome, Failure> {
    if choice == Choice::Keep {
        going_back::close_notes(root)?;
        return Ok(Outcome::success(
            "The files stay as they are now. The backups were kept. Use Repair if something does not work.",
        ));
    }
    let source = read_source(root).ok_or_else(|| {
        Failure::new(
            exit::RECOVERY,
            format!("The folder is not there or is not the same any more: {}. Nothing was changed.", root.display()),
        )
    })?;
    going_back::finish_earlier(&source, progress)?;
    Ok(done(root, &Restored::default()))
}

pub fn recover(id: &str, roots: &[PathBuf], choice: Choice, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let case = cases(roots)
        .into_iter()
        .find(|case| case.id == id)
        .ok_or_else(|| Failure::new(exit::NOT_FOUND, "There is no interrupted change with this ID."))?;
    progress.step("Checking the interrupted change", 5.0);
    let _lock = case.root.as_deref().map(FolderLock::take).transpose()?;
    if case.kind == Kind::Older {
        return older(case.root.as_deref().unwrap_or(Path::new("")), choice, progress);
    }
    let found = all()
        .into_iter()
        .find(|found| found.is_open() && found.folder.file_name().is_some_and(|name| name.to_string_lossy() == id))
        .ok_or_else(|| Failure::new(exit::NOT_FOUND, "There is no interrupted change with this ID."))?;
    let outcome = if choice == Choice::Keep {
        keep(found, progress)
    } else {
        progress.step("Restoring the earlier state", 30.0);
        restore(found, options, progress)
    }?;
    progress.step("Done", 100.0);
    Ok(outcome)
}
