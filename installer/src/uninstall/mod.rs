// Nexus Realm
// File: uninstall/mod.rs
// Purpose: The uninstall helper: removes only the MultiMessageCopy folder of one installation, rebuilds, and restores everything if that fails.

use crate::configuration::remove_install;
use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::{TempFolder, build, files, run};
use crate::logging::Progress;

pub fn uninstall(detection: &Detection, installation: &Installation, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let source = &installation.source;
    files::assert_plugin_folder(source)?;
    if !source.plugin.exists() {
        return Err(Failure::new(
            exit::NOT_FOUND,
            format!("MultiMessageCopy is not installed in {}. Nothing was changed.", source.root.display()),
        ));
    }
    let mut notes = Vec::new();
    if !installation.shared_with.is_empty() {
        let text = format!("{} use the same folder. The plugin is removed for them too.", installation.shared_with.join(", "));
        progress.warn(text.clone());
        notes.push(text);
    }
    let (tools, created) = crate::environment::prepare_for(source, options, progress)?;
    let temp = TempFolder::new()?;
    progress.step("Checking requirements", 5.0);
    let runner = run::pnpm_runner(source, &tools, &temp.0, progress)?;
    progress.step("Backing up the plugin and the build", 20.0);
    let backup = files::backup_plugin(source, &installation.id)?;
    if let Some(backup) = &backup {
        progress.ok(format!("Backup: {}", backup.display()));
    }
    let dist_backup = temp.0.join("dist");
    if source.dist().exists() {
        files::copy_folder(&source.dist(), &dist_backup)?;
    }
    progress.step("Removing the plugin", 35.0);
    let attempt = std::fs::remove_dir_all(&source.plugin).map_err(Failure::from).and_then(|()| {
        progress.ok("The plugin folder was removed.");
        progress.step(format!("Building {}", source.label), 45.0);
        build(source, &runner, &installation.target, installation.app.as_deref(), None, progress)
    });
    if let Err(failure) = attempt {
        let restored = files::restore(source, backup.as_deref(), &dist_backup, progress);
        return Err(if restored {
            Failure::new(exit::BUILD, format!("{} MultiMessageCopy stays installed, nothing was removed.", failure.message))
        } else {
            Failure::new(exit::ROLLBACK, "The uninstall failed and the rollback needs your help. Read the messages above.")
        });
    }
    created.keep();
    remove_install(&installation.id)?;
    let clients: Vec<_> = installation.clients.iter().filter_map(|key| detection.client(key)).collect();
    crate::installation::connect::restart(&clients, options, progress);
    notes.push("Your plugin settings stay in the client mod's settings and come back if you install MultiMessageCopy again.".into());
    progress.step("Done", 100.0);
    Ok(Outcome {
        ok: true,
        code: exit::OK,
        message: format!("MultiMessageCopy was removed from {}.", installation.label),
        installation_id: Some(installation.id.clone()),
        version: None,
        previous_version: source.plugin_version.clone(),
        backup,
        notes,
    })
}
