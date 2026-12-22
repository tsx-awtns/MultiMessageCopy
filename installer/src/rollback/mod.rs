// Nexus Realm
// File: rollback/mod.rs
// Purpose: Puts the newest backup of one installation back, rebuilds it and undoes that again if the build fails.

use crate::configuration::{SavedInstall, save_install};
use crate::detection::sources::plugin_version;
use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::{TempFolder, build, files, run};
use crate::logging::Progress;
use std::path::PathBuf;

pub fn available(installation: &Installation) -> Vec<(PathBuf, Option<String>)> {
    files::backups_for(&installation.id)
        .into_iter()
        .map(|path| {
            let version = plugin_version(&path);
            (path, version)
        })
        .collect()
}

pub fn rollback(detection: &Detection, installation: &Installation, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let source = &installation.source;
    files::assert_plugin_folder(source)?;
    let Some((backup, version)) = available(installation)
        .into_iter()
        .find(|(_, version)| version.is_some() && version.as_deref() != source.plugin_version.as_deref())
    else {
        return Err(Failure::new(
            exit::NOT_FOUND,
            format!("There is no backup with another version for {}.", installation.label),
        ));
    };
    let version = version.unwrap_or_default();
    let (tools, created) = crate::environment::prepare_for(source, options, progress)?;
    let temp = TempFolder::new()?;
    progress.step("Checking requirements", 5.0);
    let runner = run::pnpm_runner(source, &tools, &temp.0, progress)?;
    progress.step(format!("Going back to version {version}"), 20.0);
    let safety = files::backup_plugin(source, &installation.id)?;
    let dist_backup = temp.0.join("dist");
    if source.dist().exists() {
        files::copy_folder(&source.dist(), &dist_backup)?;
    }
    let package = crate::package::Package {
        manifest: crate::package::manifest_of(&backup, &version).map_err(|message| Failure::new(exit::FAILED, message))?,
        folder: backup.clone(),
    };
    let attempt = files::replace_plugin(source, &package).map_err(Failure::from).and_then(|()| {
        progress.step(format!("Building {}", source.label), 45.0);
        build(source, &runner, &installation.target, installation.app.as_deref(), Some(&version), progress)
    });
    if let Err(failure) = attempt {
        let restored = files::restore(source, safety.as_deref(), &dist_backup, progress);
        return Err(if restored {
            Failure::new(exit::BUILD, format!("{} The version you had stays installed.", failure.message))
        } else {
            Failure::new(exit::ROLLBACK, "The rollback failed and needs your help. Read the messages above.")
        });
    }
    created.keep();
    files::write_installed_version(source, &version)?;
    save_install(&SavedInstall {
        id: installation.id.clone(),
        target: installation.target.clone(),
        app: installation.app.clone(),
        mod_id: source.mod_id.clone(),
        root: source.root.to_string_lossy().to_string(),
        version: version.clone(),
    })?;
    let clients: Vec<_> = installation.clients.iter().filter_map(|key| detection.client(key)).collect();
    crate::installation::connect::restart(&clients, options, progress);
    progress.step("Done", 100.0);
    Ok(Outcome {
        ok: true,
        code: exit::OK,
        message: format!("{} is back on version {version}.", installation.label),
        installation_id: Some(installation.id.clone()),
        version: Some(version),
        previous_version: source.plugin_version.clone(),
        backup: safety,
        notes: Vec::new(),
    })
}
