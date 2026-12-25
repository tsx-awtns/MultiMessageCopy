// Nexus Realm
// File: uninstall/mod.rs
// Purpose: The uninstall helper: removes only the MultiMessageCopy folder of one installation, rebuilds, and restores everything if that fails.

use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::{TempFolder, files, run};
use crate::logging::Progress;
use crate::transaction::change::{Change, PluginChange, carry_out};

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
    let (tools, mut created) = crate::environment::prepare_for(source, options, progress)?;
    let temp = TempFolder::new()?;
    progress.step("Checking requirements", 5.0);
    let runner = run::pnpm_runner(source, &tools, &temp.0, progress)?;
    let change = Change {
        operation: "uninstall",
        id: &installation.id,
        source,
        target: &installation.target,
        app: installation.app.as_deref(),
        plugin: PluginChange::Remove,
        step: None,
        version: None,
    };
    let backup = carry_out(&change, &runner, options, &temp, &mut created, progress)
        .map_err(|undone| undone.explain(|failure| Failure::new(exit::BUILD, format!("{} MultiMessageCopy stays installed, nothing was removed.", failure.message))))?
        .backup;
    created.keep();
    let clients: Vec<_> = installation.clients.iter().filter_map(|key| detection.client(key)).collect();
    crate::installation::connect::restart(&clients, options, progress);
    if installation.target == "web" {
        notes.push("The extension stays in your browser. Reload it there to use it without MultiMessageCopy, or remove it there.".into());
    }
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
