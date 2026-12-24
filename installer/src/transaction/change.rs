// Nexus Realm
// File: transaction/change.rs
// Purpose: Carries out one change of a source folder: saves everything first, changes, builds, checks, and only then calls it done. Otherwise everything goes back.

use super::{FolderRecord, Plan, State, Transaction, point};
use crate::configuration::{SavedInstall, backup_root, remove_install, save_install, saved_installs};
use crate::detection::sources::SourceFolder;
use crate::engine::{Failure, Options, exit};
use crate::environment::{Created, require_space};
use crate::installation::restore::{Content, Written, save_folder, to_records};
use crate::installation::run::{Runner, args, run_tool};
use crate::installation::stage::{Stage, assert_active};
use crate::installation::{TempFolder, files};
use crate::logging::Progress;
use crate::package::Package;
use crate::recovery;
use crate::update::client_mod::{self, Step};
use std::ffi::OsString;
use std::path::{Path, PathBuf};

const RESERVE: u64 = 64 * 1024 * 1024;
const WORK_SPACE: u64 = 256 * 1024 * 1024;

pub enum PluginChange<'a> {
    Keep,
    Replace(&'a Package),
    Remove,
}

pub struct Change<'a> {
    pub operation: &'a str,
    pub id: &'a str,
    pub source: &'a SourceFolder,
    pub target: &'a str,
    pub app: Option<&'a str>,
    pub plugin: PluginChange<'a>,
    pub step: Option<&'a Step>,
    pub version: Option<&'a str>,
}

pub struct Finished {
    pub source: SourceFolder,
    pub backup: Option<PathBuf>,
}

pub struct Undone {
    pub failure: Failure,
    pub complete: bool,
}

impl Undone {
    fn unchanged(failure: Failure) -> Self {
        Self { failure, complete: true }
    }

    pub fn explain(self, text: impl FnOnce(&Failure) -> Failure) -> Failure {
        if self.complete { text(&self.failure) } else { self.failure }
    }
}

fn saved_entries(id: &str) -> Vec<SavedInstall> {
    saved_installs().into_iter().filter(|install| install.id == id).collect()
}

fn save_part(transaction: &mut Transaction, folder: &Path, name: Option<String>, pick: fn(&mut super::Record) -> &mut Option<FolderRecord>) -> Result<(), Failure> {
    transaction.update(|record| {
        *pick(record) = Some(FolderRecord {
            existed: name.is_some(),
            backup: name.clone(),
            ..Default::default()
        })
    })?;
    let Some(name) = name else { return Ok(()) };
    let content = save_folder(folder, &backup_root().join(name))?;
    transaction.update(|record| {
        if let Some(part) = pick(record) {
            part.files = content.records();
        }
    })
}

fn prepare(change: &Change, transaction: &mut Transaction, progress: &Progress) -> Result<(), Failure> {
    let source = change.source;
    let size = Content::read(&source.plugin)?.bytes() + Content::read(&source.dist())?.bytes();
    require_space(&backup_root(), size + RESERVE)?;
    require_space(&source.root, size + RESERVE)?;
    require_space(&std::env::temp_dir(), size + WORK_SPACE)?;
    transaction.update(|record| {
        record.version_before = source.plugin_version.clone();
        record.version_after = change.version.map(String::from);
        record.packages.existed = source.root.join("node_modules").exists();
        record.packages.state = recovery::packages_state(&source.root);
        record.installs = Some(saved_entries(change.id));
    })?;
    if !matches!(change.plugin, PluginChange::Keep) {
        let name = source.plugin.exists().then(|| files::backup_name(change.id));
        save_part(transaction, &source.plugin, name, |record| &mut record.plugin)?;
        point("backup");
    }
    let name = source.dist().is_dir().then(|| files::build_backup_name(&source.root));
    save_part(transaction, &source.dist(), name, |record| &mut record.build)?;
    if let Some(step) = change.step {
        let mut plan = step.record();
        plan.backup = step.local().map(|_| crate::update::local_changes::LocalChanges::new_name(source));
        transaction.update(|record| record.source = Some(plan.clone()))?;
        if let (Some(local), Some(name)) = (step.local(), &plan.backup) {
            local.save(source, &backup_root().join(name), progress)?;
        }
    }
    if progress.cancelled() {
        return Err(Failure::new(exit::CANCELLED, "Stopped by you. Nothing was changed."));
    }
    transaction.enter(State::Prepared, "prepared")
}

fn install_packages(source: &SourceFolder, runner: &Runner, progress: &Progress) -> Result<(), Failure> {
    progress.info(format!("Installing the dependencies of {}", source.label));
    let mut install: Vec<OsString> = runner.prefix.clone();
    install.extend(args(&["install", "--frozen-lockfile"]));
    match run_tool(&source.root, &runner.program, &install, progress)? {
        0 => Ok(()),
        code => Err(Failure::new(exit::BUILD, format!("Installing the dependencies failed (exit {code})."))),
    }
}

fn change_plugin(change: &Change, transaction: &mut Transaction, updated: &SourceFolder, progress: &Progress) -> Result<(), Failure> {
    let backup = transaction
        .record
        .plugin
        .as_ref()
        .and_then(|part| part.backup.as_ref())
        .map(|name| backup_root().join(name));
    let mut enter = |written: &Written| {
        transaction.announce(|record| {
            if let Some(part) = &mut record.plugin {
                part.written = to_records(written);
            }
        })?;
        transaction.enter(State::Applying, "plugin")
    };
    match change.plugin {
        PluginChange::Keep => Ok(()),
        PluginChange::Remove => {
            progress.step("Removing the plugin", 35.0);
            enter(&Written::new())?;
            files::remove_plugin(updated, backup.as_deref())?;
            point("plugin-removed");
            progress.ok("The plugin folder was removed.");
            Ok(())
        }
        PluginChange::Replace(package) => {
            progress.step("Replacing the plugin files", 35.0);
            let note = ("installed-version.json".to_string(), files::installed_version_text(change.version.unwrap_or_default()));
            let mut written = package.written();
            written.insert(PathBuf::from(&note.0), crate::verification::sha256_bytes(note.1.as_bytes()));
            enter(&written)?;
            files::remove_plugin(updated, backup.as_deref())?;
            point("plugin-removed");
            crate::package::install(package, &updated.plugin, &[note])?;
            progress.ok("Plugin files replaced.");
            Ok(())
        }
    }
}

fn verify(change: &Change, transaction: &Transaction, updated: &SourceFolder, stage: &Stage) -> Result<(), Failure> {
    let failed = |message: String| Err(Failure::new(exit::FAILED, message));
    match change.plugin {
        PluginChange::Replace(_) => {
            let problems = crate::package::verify_installed(&updated.plugin);
            if !problems.is_empty() || crate::detection::sources::plugin_version(&updated.plugin).as_deref() != change.version {
                return failed(format!("The installed files did not match the package. {}", problems.join(" ")).trim().to_string());
            }
        }
        PluginChange::Remove if updated.plugin.exists() => return failed("The plugin folder is still there.".into()),
        _ => {}
    }
    assert_active(&updated.dist(), &stage.written)?;
    if let Some(source) = &transaction.record.source
        && client_mod::head(updated)? != source.after
    {
        return failed(format!("{} is not on the expected commit.", updated.label));
    }
    if updated.is_git
        && let Some(file) = crate::detection::renderer_file(updated, change.target, change.app)
        && let Some(built) = client_mod::commit_of_build(&file)
        && !client_mod::head(updated)?.starts_with(&built)
    {
        return failed(format!("The build does not belong to the expected commit of {}.", updated.label));
    }
    Ok(())
}

fn save_entry(change: &Change, updated: &SourceFolder) -> Result<(), Failure> {
    match change.plugin {
        PluginChange::Keep => return Ok(()),
        PluginChange::Remove => remove_install(change.id)?,
        PluginChange::Replace(_) => save_install(&SavedInstall {
            id: change.id.into(),
            target: change.target.into(),
            app: change.app.map(String::from),
            mod_id: updated.mod_id.clone(),
            root: updated.root.to_string_lossy().to_string(),
            version: change.version.unwrap_or_default().into(),
        })?,
    }
    let wanted = matches!(change.plugin, PluginChange::Replace(_)).then(|| change.version.unwrap_or_default().to_string());
    if saved_entries(change.id).pop().map(|install| install.version) == wanted {
        Ok(())
    } else {
        Err(Failure::new(exit::FAILED, "The settings of the installation could not be saved."))
    }
}

fn apply(
    change: &Change,
    transaction: &mut Transaction,
    runner: &Runner,
    options: &Options,
    temp: &TempFolder,
    created: &mut Created,
    progress: &Progress,
) -> Result<SourceFolder, Failure> {
    let (updated, runner) = match change.step {
        Some(step) => {
            transaction.enter(State::Applying, "source")?;
            client_mod::advance(step, change.source, runner, options, &temp.0, transaction, created, progress)?
        }
        None => (change.source.clone(), runner.clone()),
    };
    change_plugin(change, transaction, &updated, progress)?;
    if transaction.record.state != State::Applying {
        transaction.enter(State::Applying, "changed")?;
    }
    progress.step(format!("Building {}", updated.label), 45.0);
    transaction.announce(|record| {
        record.packages.touched = true;
        record.packages.complete = false;
    })?;
    transaction.enter(State::Building, "dependencies")?;
    install_packages(&updated, &runner, progress)?;
    transaction.record.packages.complete = true;
    transaction.enter(State::Building, "build")?;
    let stage = Stage::build(&updated, temp.0.join("stage"), &runner, change.target, change.app, change.version, progress)?;
    if progress.cancelled() {
        return Err(Failure::new(exit::CANCELLED, "Stopped by you."));
    }
    let original = transaction.record.build.as_ref().map(|part| part.files.clone()).unwrap_or_default();
    transaction.announce(|record| {
        if let Some(part) = &mut record.build {
            part.written = to_records(&stage.written);
        }
    })?;
    transaction.enter(State::Applying, "activate")?;
    stage.activate(&updated.dist(), &original, &transaction.planned("build"))?;
    transaction.enter(State::Verifying, "verify")?;
    save_entry(change, &updated)?;
    verify(change, transaction, &updated, &stage)?;
    progress.ok("Build verified.");
    transaction.enter(State::Committed, "committed")?;
    Ok(updated)
}

pub fn carry_out(change: &Change, runner: &Runner, options: &Options, temp: &TempFolder, created: &mut Created, progress: &Progress) -> Result<Finished, Undone> {
    let source = change.source;
    progress.step("Backing up the plugin and the build", 25.0);
    let mut transaction = Transaction::begin(&Plan {
        operation: change.operation,
        root: &source.root,
        mod_id: &source.mod_id,
        target: change.target,
        app: change.app,
    })
    .map_err(Undone::unchanged)?;
    if let Err(failure) = prepare(change, &mut transaction, progress) {
        let _ = recovery::discard(&mut transaction);
        return Err(Undone::unchanged(failure));
    }
    let backup = transaction
        .record
        .plugin
        .as_ref()
        .and_then(|part| part.backup.as_ref())
        .map(|name| backup_root().join(name));
    if let Some(backup) = &backup {
        progress.ok(format!("Backup: {}", backup.display()));
    }
    match apply(change, &mut transaction, runner, options, temp, created, progress) {
        Ok(updated) => {
            recovery::tidy(&transaction.record);
            transaction.forget_planned();
            files::prune_backups(change.id, &source.root);
            super::prune_records();
            Ok(Finished { source: updated, backup })
        }
        Err(failure) => {
            progress.error(format!("Not finished: {}", failure.message));
            let mut runner = || Ok(runner.clone());
            let restored = recovery::put_back(&mut transaction, source, &mut runner, false, progress);
            restored.report(progress);
            Err(if restored.is_complete() {
                Undone { failure, complete: true }
            } else {
                Undone {
                    failure: restored.failure(),
                    complete: false,
                }
            })
        }
    }
}
