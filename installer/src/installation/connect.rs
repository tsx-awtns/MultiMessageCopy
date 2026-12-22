// Nexus Realm
// File: installation/connect.rs
// Purpose: Lets a Discord client or Vesktop and Equibop load a build, and closes or restarts clients only when allowed.

use super::run::{args, node, run_to_end};
use crate::configuration::{backup_root, read_json, write_json_atomic};
use crate::definitions;
use crate::detection::clients::{Client, loader_target, loads_source};
use crate::detection::sources::SourceFolder;
use crate::engine::{Failure, Options, exit};
use crate::logging::{Progress, compact_stamp};
use crate::platform::processes;
use std::ffi::OsString;
use std::path::Path;

pub fn phoenix_state(base: &Path) -> String {
    let mut lines = Vec::new();
    let Ok(entries) = std::fs::read_dir(base) else { return String::new() };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with("phoenix-") && entry.path().is_dir() {
            collect(&entry.path(), &mut lines);
        }
    }
    lines.sort();
    lines.join("\n")
}

fn collect(folder: &Path, lines: &mut Vec<String>) {
    let Ok(entries) = std::fs::read_dir(folder) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect(&path, lines);
        } else if let Ok(meta) = entry.metadata() {
            let modified = meta
                .modified()
                .ok()
                .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
                .map_or(0, |time| time.as_nanos());
            lines.push(format!("{}|{}|{modified}", path.display(), meta.len()));
        }
    }
}

pub fn is_running(client: &Client) -> bool {
    client
        .process_folder()
        .is_some_and(|folder| !processes::in_folder(&client.process_name(), &folder).is_empty())
}

pub fn stop(client: &Client) -> bool {
    client.process_folder().is_none_or(|folder| processes::stop_all(&client.process_name(), &folder))
}

pub fn start(client: &Client) -> bool {
    if client.app.is_some() {
        return client.program.as_ref().is_some_and(|program| std::process::Command::new(program).spawn().is_ok());
    }
    let launcher = client.base.join(client.process_name());
    let updater = client.base.join("Update.exe");
    if launcher.is_file() {
        std::process::Command::new(launcher).spawn().is_ok()
    } else if updater.is_file() {
        std::process::Command::new(updater).arg("--processStart").arg(client.process_name()).spawn().is_ok()
    } else {
        false
    }
}

fn make_room(client: &Client, options: &Options, progress: &Progress) -> Result<bool, Failure> {
    if !is_running(client) {
        return Ok(true);
    }
    if !options.close_clients {
        progress.warn(format!("{} is running. Allow closing it, or close it yourself and install again.", client.name));
        return Ok(false);
    }
    progress.info(format!("Closing {}", client.name));
    if !stop(client) {
        progress.warn(format!("{} is still running, so it was not changed.", client.name));
        return Ok(false);
    }
    Ok(true)
}

pub fn refuse_other_mod(client: &Client, source: &SourceFolder, options: &Options) -> Result<(), Failure> {
    match client.keeps_other_mod(&source.mod_id) {
        Some(other) if !options.replace_mod => Err(Failure::refused(format!(
            "{} uses {other}. It is only replaced by {} if you choose that in Setup or add --replace-mod. Nothing was changed.",
            client.name, source.label
        ))),
        _ => Ok(()),
    }
}

pub fn connect_desktop(client: &Client, source: &SourceFolder, options: &Options, progress: &Progress) -> Result<bool, Failure> {
    if loads_source(client, &source.mod_id, &source.root) {
        progress.ok(format!("{} already loads this {} folder. No injection needed.", client.name, source.label));
        return Ok(true);
    }
    if !client.is_classic {
        return Err(Failure::refused(format!(
            "{} runs as Discord Phoenix or has no classic version. It is not supported and stays untouched.",
            client.name
        )));
    }
    refuse_other_mod(client, source, options)?;
    if !make_room(client, options, progress)? {
        return Ok(false);
    }
    let before = phoenix_state(&client.base);
    let mut arguments: Vec<OsString> = args(&["scripts/runInstaller.mjs", "--", "--install", "--location"]);
    arguments.push(client.base.clone().into_os_string());
    let code = run_to_end(&source.root, &node()?, &arguments, progress)?;
    if before != phoenix_state(&client.base) {
        return Err(Failure::new(
            exit::FAILED,
            format!("The {} installer changed files of Discord Phoenix. Reinstall Discord to repair it.", source.label),
        ));
    }
    let loads = client.resources.as_deref().and_then(loader_target);
    let connected = loads.as_deref().is_some_and(|path| crate::platform::is_inside(path, &source.dist()));
    if code != 0 || !connected {
        progress.warn(format!(
            "The injection did not work. {} loads: {}",
            client.name,
            loads.map_or("nothing".into(), |path| path.display().to_string())
        ));
        return Ok(false);
    }
    progress.ok(format!("{} now loads {}.", client.name, source.label));
    Ok(true)
}

pub fn connect_app(client: &Client, source: &SourceFolder, options: &Options, progress: &Progress) -> Result<bool, Failure> {
    let Some(app) = client.app.as_deref().and_then(|id| definitions::get().find_app(id)) else {
        return Ok(false);
    };
    if app.mod_id != source.mod_id {
        progress.info(format!(
            "{} only works with {}, so it is left alone.",
            client.name,
            definitions::get().find_mod(&app.mod_id).map_or("", |item| item.label.as_str())
        ));
        return Ok(false);
    }
    if loads_source(client, &source.mod_id, &source.root) {
        progress.ok(format!("{} already loads this {} folder.", client.name, source.label));
        return Ok(true);
    }
    if !make_room(client, options, progress)? {
        return Ok(false);
    }
    let file = client.base.join("state.json");
    let mut state = if file.exists() {
        let value = read_json(&file).ok_or_else(|| Failure::new(exit::FAILED, format!("The settings file of {} cannot be read: {}", client.name, file.display())))?;
        std::fs::create_dir_all(backup_root())?;
        let backup = backup_root().join(format!("{}-state-{}.json", app.id, compact_stamp()));
        std::fs::copy(&file, &backup)?;
        progress.ok(format!("Backup: {}", backup.display()));
        value
    } else {
        serde_json::json!({})
    };
    let Some(map) = state.as_object_mut() else {
        return Err(Failure::new(exit::FAILED, format!("The settings file of {} has an unexpected form.", client.name)));
    };
    map.insert(app.setting.clone(), serde_json::Value::String(source.dist().to_string_lossy().to_string()));
    write_json_atomic(&file, &state)?;
    let check = read_json(&file).and_then(|value| value.get(&app.setting).and_then(|item| item.as_str()).map(String::from));
    if check.as_deref() != Some(source.dist().to_string_lossy().as_ref()) {
        return Err(Failure::new(exit::FAILED, format!("{} does not load this folder.", client.name)));
    }
    progress.ok(format!("{} now loads this {} folder. Discord was not changed.", client.name, source.label));
    Ok(true)
}

pub fn restart(clients: &[&Client], options: &Options, progress: &Progress) {
    for client in clients {
        if !is_running(client) {
            continue;
        }
        if !options.restart {
            progress.info(format!("Restart {} yourself so the change takes effect.", client.name));
            continue;
        }
        if !stop(client) {
            progress.warn(format!("{} is still running. Please restart it yourself.", client.name));
            continue;
        }
        if start(client) {
            progress.ok(format!("{} is restarting.", client.name))
        } else {
            progress.warn(format!("Please start {} yourself.", client.name))
        }
    }
}

pub fn browser_steps(source: &SourceFolder, progress: &Progress) {
    let web = source.web_dist();
    progress.info("Browsers cannot be changed by the installer. Load the build yourself, once:".to_string());
    progress.info(format!(
        "Chrome, Edge, Brave, Opera, Vivaldi: open the extensions page, turn on developer mode, choose 'Load unpacked' and pick {}",
        web.join("chromium-unpacked").display()
    ));
    progress.info(format!(
        "Firefox Developer Edition or Nightly: about:debugging, 'Load Temporary Add-on', manifest.json in {}",
        web.join("firefox-unpacked").display()
    ));
    progress.info(format!(
        "Userscript: install {}",
        source.root.join("dist").join(format!("{}.user.js", source.script_name())).display()
    ));
    progress.info("After an update, press 'Reload' on the extension or reinstall the userscript, then reload Discord.".to_string());
}
