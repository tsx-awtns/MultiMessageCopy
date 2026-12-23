// Nexus Realm
// File: update/client_mod.rs
// Purpose: Compares a Vencord or Equicord source folder with its newest commit, moves it there, keeps the files the user changed, and goes back if a build fails.

use super::going_back::{added, go_back};
use super::local_changes::{LocalChanges, conflict};
use crate::detection::sources::{SourceFolder, read_source};
use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::environment::{Created, prepare_for};
use crate::installation::restore::{Restored, SavedFolder};
use crate::installation::run::{self, Runner};
use crate::installation::{TempFolder, build, connect, files};
use crate::logging::Progress;
use crate::platform::run_capture;
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::sync::OnceLock;

const PACKAGE_FILES: [&str; 5] = ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml", "patches", "packages"];

pub fn read(root: &Path, arguments: &[&str]) -> Result<String, Failure> {
    let output = run_capture(&run::git()?, arguments, Some(root))?;
    if !output.status.success() {
        return Err(Failure::refused(format!(
            "Git cannot read this folder: {} Nothing was changed.",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

pub fn assert_git(source: &SourceFolder) -> Result<(), Failure> {
    if !source.is_git {
        return Err(Failure::refused(format!(
            "{} was not downloaded with Git, so it cannot be updated here. Nothing was changed.",
            source.root.display()
        )));
    }
    match &source.problem {
        Some(problem) => Err(Failure::refused(format!("{problem} Nothing was changed."))),
        None => Ok(()),
    }
}

pub fn assert_no_own_commits(source: &SourceFolder) -> Result<(), Failure> {
    if read(&source.root, &["rev-list", "--count", "@{upstream}..HEAD"])? != "0" {
        return Err(Failure::refused(format!(
            "There are commits of your own in {}. They are left alone. Nothing was changed.",
            source.root.display()
        )));
    }
    Ok(())
}

pub fn head(source: &SourceFolder) -> Result<String, Failure> {
    read(&source.root, &["rev-parse", "HEAD"])
}

pub fn short(commit: &str) -> &str {
    commit.get(..7).unwrap_or(commit)
}

pub fn version_text(source: &SourceFolder, commit: &str) -> String {
    format!("{} ({})", source.mod_version, short(commit))
}

pub struct Step {
    before: String,
    after: String,
    local: Option<LocalChanges>,
    merged: OnceLock<()>,
}

impl Step {
    pub fn describe(&self, old: &SourceFolder, updated: &SourceFolder) -> String {
        format!(
            "{} was updated from {} to {}.",
            updated.label,
            version_text(old, &self.before),
            version_text(updated, &self.after)
        )
    }

    pub fn finish(&self, source: &SourceFolder) -> Option<String> {
        let local = self.local.as_ref()?;
        local.prune(source);
        Some(local.note())
    }
}

pub fn look(source: &SourceFolder, progress: &Progress) -> Result<Option<Step>, Failure> {
    assert_git(source)?;
    let before = head(source)?;
    read(&source.root, &["rev-parse", "--abbrev-ref", "@{upstream}"])?;
    progress.step(format!("Looking for a newer {}", source.label), 5.0);
    let code = run::run_tool(&source.root, &run::git()?, &run::args(&["fetch", "--quiet"]), progress)?;
    if code != 0 {
        return Err(Failure::new(exit::DOWNLOAD, format!("{} could not be downloaded. Nothing was changed.", source.label)));
    }
    if read(&source.root, &["rev-list", "--count", "HEAD..@{upstream}"])? == "0" {
        return Ok(None);
    }
    assert_no_own_commits(source)?;
    let after = read(&source.root, &["rev-parse", "@{upstream}"])?;
    let local = LocalChanges::plan(source, &after, progress)?;
    refuse_existing(source, &before, &after, local.as_ref())?;
    Ok(Some(Step {
        before,
        after,
        local,
        merged: OnceLock::new(),
    }))
}

fn refuse_existing(source: &SourceFolder, before: &str, after: &str, local: Option<&LocalChanges>) -> Result<(), Failure> {
    let mut existing = added(source, before, after)?;
    existing.retain(|name| source.root.join(name).exists() && !local.is_some_and(|local| local.files().contains(name)));
    if existing.is_empty() { Ok(()) } else { Err(conflict(&existing)) }
}

pub fn advance(
    step: Option<&Step>,
    source: &SourceFolder,
    runner: &Runner,
    options: &Options,
    temp: &Path,
    created: &mut Created,
    progress: &Progress,
) -> Result<(SourceFolder, Runner), Failure> {
    let Some(step) = step else { return Ok((source.clone(), runner.clone())) };
    progress.step(format!("Updating {}", source.label), 30.0);
    if let Some(local) = &step.local {
        local.set_aside(source, progress)?;
    }
    refuse_existing(source, &step.before, &step.after, step.local.as_ref())?;
    let _ = step.merged.set(());
    let code = run::run_to_end(&source.root, &run::git()?, &run::args(&["merge", "--quiet", "--ff-only", &step.after]), progress)?;
    if code != 0 {
        return Err(Failure::new(exit::FAILED, "Git could not apply the new version."));
    }
    if let Some(local) = &step.local {
        local.bring_back(source)?;
    }
    let updated = read_source(&source.root)
        .filter(|source| source.problem.is_none())
        .ok_or_else(|| Failure::new(exit::FAILED, "The new version cannot be used."))?;
    let runner = if updated.pnpm_version == source.pnpm_version && updated.node_major == source.node_major {
        runner.clone()
    } else {
        let (tools, added) = prepare_for(&updated, options, progress)?;
        created.merge(added);
        run::pnpm_runner(&updated, &tools, &temp.join("next"), progress)?
    };
    if let Some(local) = &step.local {
        local.settle_packages(&updated, &runner, progress)?;
    }
    Ok((updated, runner))
}

pub fn undo(step: Option<&Step>, source: &SourceFolder, runner: &Runner, had_packages: bool, progress: &Progress) -> Restored {
    let packages = source.root.join("node_modules");
    let mut found = Restored::default();
    if !had_packages && packages.exists() && !crate::platform::remove_folder(&packages) {
        found.fail("node_modules", "it is not as before");
    }
    let Some(step) = step else { return found };
    let local = step.local.as_ref().filter(|local| local.is_saved());
    let merged = step.merged.get().is_some();
    if !merged && local.is_none() {
        return found;
    }
    found = found.join(go_back(source, &step.before, merged.then_some(step.after.as_str()), local, progress));
    let mut compared = vec!["diff", "--name-only", &step.before, &step.after, "--"];
    compared.extend(PACKAGE_FILES);
    if !merged || !had_packages || read(&source.root, &compared).is_ok_and(|names| names.is_empty()) {
        return found;
    }
    progress.info(format!("Putting the packages of {} back", source.label));
    let mut arguments = runner.prefix.clone();
    arguments.extend(run::args(&["install", "--frozen-lockfile", "--prefer-offline"]));
    if !run::run_to_end(&source.root, &runner.program, &arguments, progress).is_ok_and(|code| code == 0) {
        progress.error(format!(
            "The packages of {} could not be put back. Run 'pnpm install' in {}",
            source.label,
            source.root.display()
        ));
        found.fail("node_modules", "it is not as before");
    }
    found
}

pub fn built_commit(installation: &Installation) -> Option<String> {
    let file = crate::detection::renderer_file(&installation.source, &installation.target, installation.app.as_deref())?;
    let mut line = String::new();
    BufReader::new(std::fs::File::open(file).ok()?).read_line(&mut line).ok()?;
    let commit = line.strip_prefix("// ")?.split_whitespace().nth(1)?;
    (commit.len() >= 7 && commit.chars().all(|c| c.is_ascii_hexdigit())).then(|| commit.to_string())
}

fn is_built(installation: &Installation, commit: &str) -> bool {
    installation.built_version == installation.source.plugin_version && built_commit(installation).is_some_and(|built| commit.starts_with(&built))
}

pub fn update(detection: &Detection, installation: &Installation, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let source = &installation.source;
    assert_git(source)?;
    let (tools, mut created) = prepare_for(source, options, progress)?;
    let step = look(source, progress)?;
    let now = head(source)?;
    if step.is_none() && is_built(installation, &now) {
        created.keep();
        let mut outcome = Outcome::success(format!("{} {} is the newest version.", source.label, version_text(source, &now)));
        outcome.code = exit::UP_TO_DATE;
        return Ok(outcome);
    }
    let temp = TempFolder::new()?;
    let runner = run::pnpm_runner(source, &tools, &temp.0, progress)?;
    let saved_build = SavedFolder::save(&source.dist(), &temp.0.join("dist"))?;
    let had_packages = source.root.join("node_modules").exists();
    let attempt = advance(step.as_ref(), source, &runner, options, &temp.0, &mut created, progress).and_then(|(updated, runner)| {
        progress.step(format!("Building {}", source.label), 45.0);
        let version = updated.plugin_version.as_deref();
        build(&updated, &runner, &installation.target, installation.app.as_deref(), version, progress)?;
        Ok(updated)
    });
    let updated = match attempt {
        Ok(updated) => updated,
        Err(failure) => {
            progress.error(format!("Not finished: {}", failure.message));
            let back = undo(step.as_ref(), source, &runner, had_packages, progress);
            let restored = back.join(files::restore_build(source, &saved_build, progress));
            restored.report(progress);
            return Err(if restored.is_complete() {
                Failure::new(failure.code, format!("{} Your {} is as it was before.", failure.message, source.label))
            } else {
                restored.failure()
            });
        }
    };
    created.keep();
    let clients: Vec<_> = installation.clients.iter().filter_map(|key| detection.client(key)).collect();
    connect::restart(&clients, options, progress);
    progress.step("Done", 100.0);
    let mut outcome = Outcome::success(match &step {
        Some(step) => step.describe(source, &updated),
        None => format!("{} {} was built again.", source.label, version_text(source, &now)),
    });
    outcome.notes.push(source.root.display().to_string());
    outcome.notes.extend(step.as_ref().and_then(|step| step.finish(source)));
    outcome.version = source.plugin_version.clone();
    Ok(outcome)
}
