// Nexus Realm
// File: update/client_mod.rs
// Purpose: Moves a Vencord or Equicord source folder to its newest commit without touching own changes, rebuilds it and goes back if that fails.

use crate::detection::sources::read_source;
use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::environment::prepare_for;
use crate::installation::{TempFolder, build, connect, files, run};
use crate::logging::Progress;
use crate::platform::run_capture;
use std::path::Path;

fn read(root: &Path, arguments: &[&str]) -> Result<String, Failure> {
    let output = run_capture(&run::git()?, arguments, Some(root))?;
    if !output.status.success() {
        return Err(Failure::refused(format!(
            "Git cannot read this folder: {} Nothing was changed.",
            String::from_utf8_lossy(&output.stderr).trim()
        )));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

pub fn update(detection: &Detection, installation: &Installation, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let source = &installation.source;
    if !source.is_git {
        return Err(Failure::refused(format!(
            "{} was not downloaded with Git, so it cannot be updated here. Nothing was changed.",
            source.root.display()
        )));
    }
    if let Some(problem) = &source.problem {
        return Err(Failure::refused(format!("{problem} Nothing was changed.")));
    }
    let (_, created) = prepare_for(source, options, progress)?;
    if !read(&source.root, &["status", "--porcelain", "--untracked-files=no"])?.is_empty() {
        return Err(Failure::refused(format!(
            "You changed files of {} in {}. They are left alone. Nothing was changed.",
            source.label,
            source.root.display()
        )));
    }
    let before = read(&source.root, &["rev-parse", "HEAD"])?;
    let upstream = read(&source.root, &["rev-parse", "--abbrev-ref", "@{upstream}"])?;
    progress.step(format!("Looking for a newer {}", source.label), 5.0);
    let code = run::run_tool(&source.root, &run::git()?, &run::args(&["fetch", "--quiet"]), progress)?;
    if code != 0 {
        return Err(Failure::new(exit::DOWNLOAD, format!("{} could not be downloaded. Nothing was changed.", source.label)));
    }
    if read(&source.root, &["rev-list", "--count", &format!("HEAD..{upstream}")])? == "0" {
        created.keep();
        let mut outcome = Outcome::success(format!("{} {} is the newest version.", source.label, source.mod_version));
        outcome.code = exit::UP_TO_DATE;
        return Ok(outcome);
    }
    if read(&source.root, &["rev-list", "--count", &format!("{upstream}..HEAD")])? != "0" {
        return Err(Failure::refused(format!(
            "There are commits of your own in {}. They are left alone. Nothing was changed.",
            source.root.display()
        )));
    }
    let temp = TempFolder::new()?;
    let dist_backup = temp.0.join("dist");
    if source.dist().exists() {
        files::copy_folder(&source.dist(), &dist_backup)?;
    }
    progress.step(format!("Updating {}", source.label), 20.0);
    let attempt = advance(installation, &upstream, options, &temp, progress);
    let updated = match attempt {
        Ok(version) => version,
        Err(failure) => {
            progress.error(format!("Not finished: {}", failure.message));
            let back = read(&source.root, &["reset", "--quiet", "--keep", &before]);
            let restored = !dist_backup.exists() || files::copy_folder(&dist_backup, &source.dist()).is_ok();
            return Err(if back.is_ok() && restored {
                Failure::new(failure.code, format!("{} Your {} is as it was before.", failure.message, source.label))
            } else {
                Failure::new(exit::ROLLBACK, format!("{} could not be put back completely. Read the messages above.", source.label))
            });
        }
    };
    created.keep();
    let clients: Vec<_> = installation.clients.iter().filter_map(|key| detection.client(key)).collect();
    connect::restart(&clients, options, progress);
    progress.step("Done", 100.0);
    let mut outcome = Outcome::success(format!("{} was updated to {updated}.", source.label));
    outcome.version = source.plugin_version.clone();
    Ok(outcome)
}

fn advance(installation: &Installation, upstream: &str, options: &Options, temp: &TempFolder, progress: &Progress) -> Result<String, Failure> {
    let root = &installation.source.root;
    let code = run::run_to_end(root, &run::git()?, &run::args(&["merge", "--quiet", "--ff-only", upstream]), progress)?;
    if code != 0 {
        return Err(Failure::new(exit::FAILED, "Git could not apply the new version."));
    }
    let source = read_source(root)
        .filter(|source| source.problem.is_none())
        .ok_or_else(|| Failure::new(exit::FAILED, "The new version cannot be used."))?;
    let (tools, created) = prepare_for(&source, options, progress)?;
    let runner = run::pnpm_runner(&source, &tools, &temp.0, progress)?;
    progress.step(format!("Building {}", source.label), 45.0);
    build(
        &source,
        &runner,
        &installation.target,
        installation.app.as_deref(),
        source.plugin_version.as_deref(),
        progress,
    )?;
    created.keep();
    Ok(source.mod_version)
}
