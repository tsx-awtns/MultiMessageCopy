// Nexus Realm
// File: rollback/mod.rs
// Purpose: Puts the newest backup of one installation back, rebuilds it and undoes that again if the build fails.

use crate::detection::sources::plugin_version;
use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::{TempFolder, files, run};
use crate::logging::Progress;
use crate::transaction::change::{Change, PluginChange, carry_out};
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
    let (tools, mut created) = crate::environment::prepare_for(source, options, progress)?;
    let temp = TempFolder::new()?;
    progress.step("Checking requirements", 5.0);
    let runner = run::pnpm_runner(source, &tools, &temp.0, progress)?;
    progress.step(format!("Going back to version {version}"), 20.0);
    let package = crate::package::Package {
        manifest: crate::package::manifest_of(&backup, &version).map_err(|message| Failure::new(exit::FAILED, message))?,
        folder: backup.clone(),
    };
    let change = Change {
        operation: "rollback",
        id: &installation.id,
        source,
        target: &installation.target,
        app: installation.app.as_deref(),
        plugin: PluginChange::Replace(&package),
        step: None,
        version: Some(&version),
    };
    let safety = carry_out(&change, &runner, options, &temp, &mut created, progress)
        .map_err(|undone| undone.explain(|failure| Failure::new(exit::BUILD, format!("{} The version you had stays installed.", failure.message))))?
        .backup;
    created.keep();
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
