// Nexus Realm
// File: repair/mod.rs
// Purpose: Installs the same version again, rebuilds it and reconnects the client, for a damaged or unloaded installation.

use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::install_release;
use crate::logging::Progress;

pub fn repair(detection: &Detection, installation: &Installation, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    if !installation.source.has_plugin {
        return Err(Failure::new(
            exit::NOT_FOUND,
            format!("MultiMessageCopy is not installed in {}. Use Install instead.", installation.source.root.display()),
        ));
    }
    progress.step("Finding the release to repair with", 2.0);
    let release = match installation.source.plugin_version.as_deref() {
        Some(version) => options.release.tagged(version).or_else(|_| options.release.latest()),
        None => options.release.latest(),
    }
    .map_err(|message| Failure::new(exit::DOWNLOAD, message))?;
    progress.info(format!("Repairing with version {}", release.version));
    let mut outcome = install_release(
        "repair",
        detection,
        &installation.source,
        &installation.target,
        installation.app.as_deref(),
        &release,
        None,
        options,
        progress,
    )?;
    outcome.message = format!("{} was repaired with version {}.", installation.label, release.version);
    Ok(outcome)
}
