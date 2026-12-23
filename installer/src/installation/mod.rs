// Nexus Realm
// File: installation/mod.rs
// Purpose: Installs a verified release into one source folder, builds it, connects the chosen client and rolls back on failure.

pub mod connect;
pub mod files;
pub mod lock;
pub mod restore;
pub mod run;

use crate::configuration::{SavedInstall, installation_id, load_settings, save_install};
use crate::definitions;
use crate::detection::clients::Client;
use crate::detection::sources::{SourceFolder, read_source};
use crate::detection::tools::Need;
use crate::detection::{self, Detection};
use crate::engine::{Failure, NewTarget, Options, Outcome, exit};
use crate::environment::{self, Created};
use crate::logging::Progress;
use crate::update::client_mod;
use crate::update::release::{Release, fetch_verified};
use crate::verification::{assert_build, extract_zip, release_folder};
use restore::SavedFolder;
use run::{Runner, args, pnpm_runner, run_tool};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

static NEW_SOURCES: Mutex<Vec<(String, PathBuf)>> = Mutex::new(Vec::new());

pub struct TempFolder(pub PathBuf);

impl TempFolder {
    pub fn new() -> Result<Self, Failure> {
        Ok(Self(crate::platform::temp_folder("mmc-work-")?))
    }
}

impl Drop for TempFolder {
    fn drop(&mut self) {
        crate::platform::remove_folder(&self.0);
    }
}

pub fn build(source: &SourceFolder, runner: &Runner, target: &str, app: Option<&str>, version: Option<&str>, progress: &Progress) -> Result<(), Failure> {
    let since = SystemTime::now() - Duration::from_secs(2);
    progress.info(format!("Installing the dependencies of {}", source.label));
    let mut install: Vec<OsString> = runner.prefix.clone();
    install.extend(args(&["install", "--frozen-lockfile"]));
    let code = run_tool(&source.root, &runner.program, &install, progress)?;
    if code != 0 {
        return Err(Failure::new(exit::BUILD, format!("Installing the dependencies failed (exit {code}).")));
    }
    progress.info(format!("Building {}", source.label));
    let mut command: Vec<OsString> = runner.prefix.clone();
    command.push(OsString::from(if target == "web" { "buildWeb" } else { "build" }));
    let code = run_tool(&source.root, &runner.program, &command, progress)?;
    if code != 0 {
        return Err(Failure::new(exit::BUILD, format!("The build failed (exit {code}).")));
    }
    let checked = match version {
        Some(version) => assert_build(source, target, app, since, Some(version)),
        None => assert_build(source, target, app, since, None).and_then(|()| crate::verification::assert_build_without_plugin(source, target, app)),
    };
    checked.map_err(|message| Failure::new(exit::BUILD, message))?;
    progress.ok("Build verified.");
    Ok(())
}

pub fn download_release(release: &Release, temp: &Path, progress: &Progress) -> Result<crate::package::Package, Failure> {
    progress.info(format!("Downloading {}", release.zip_url));
    let bytes = fetch_verified(&release.zip_url, &release.zip_sha256, 64 * 1024 * 1024).map_err(|message| Failure::new(exit::DOWNLOAD, message))?;
    progress.ok("Checksum verified.");
    let folder = temp.join("release");
    extract_zip(&bytes, &folder).map_err(|message| Failure::new(exit::DOWNLOAD, format!("{message} Nothing was changed.")))?;
    let files = release_folder(&folder, &release.version).map_err(|message| Failure::new(exit::DOWNLOAD, format!("{message} Nothing was changed.")))?;
    progress.ok(format!(
        "Release {} is complete: {} plugin files, nothing else.",
        release.version,
        files.manifest.files.len()
    ));
    Ok(files)
}

pub fn clients_for<'a>(detection: &'a Detection, source: &SourceFolder, target: &str, app: Option<&str>, chosen: Option<&str>) -> Vec<&'a Client> {
    let fitting: Vec<&Client> = detection
        .clients
        .iter()
        .filter(|client| match target {
            "app" => client.app.as_deref() == app,
            "desktop" => client.app.is_none() && client.is_classic,
            _ => false,
        })
        .collect();
    if let Some(key) = chosen {
        return fitting.into_iter().filter(|client| client.key == key).collect();
    }
    let loading: Vec<&Client> = fitting
        .iter()
        .copied()
        .filter(|client| crate::detection::clients::loads_source(client, &source.mod_id, &source.root))
        .collect();
    if loading.is_empty() && fitting.len() == 1 && fitting[0].loads.is_none() {
        fitting
    } else {
        loading
    }
}

#[allow(clippy::too_many_arguments)]
pub fn install_release(
    detection: &Detection,
    source: &SourceFolder,
    target: &str,
    app: Option<&str>,
    release: &Release,
    chosen_client: Option<&str>,
    options: &Options,
    progress: &Progress,
) -> Result<Outcome, Failure> {
    let id = installation_id(target, app.unwrap_or(""), &source.root);
    if let Some(key) = chosen_client {
        let client = detection
            .client(key)
            .ok_or_else(|| Failure::new(exit::NOT_FOUND, format!("There is no client '{key}'. Run --detect to list them.")))?;
        if target == "desktop" && (client.app.is_some() || !client.is_classic) {
            return Err(Failure::refused(format!(
                "{} runs as Discord Phoenix or is not a Discord desktop client. It is not supported and stays untouched. Nothing was changed.",
                client.name
            )));
        }
        if target == "app" && client.app.as_deref() != app {
            return Err(Failure::refused(format!("{} is not the chosen app. Nothing was changed.", client.name)));
        }
        if target == "desktop" {
            connect::refuse_other_mod(client, source, options)?;
        }
    }
    files::assert_plugin_folder(source)?;
    let (tools, mut created) = environment::prepare_for(source, options, progress)?;
    let temp = TempFolder::new()?;
    progress.step("Checking requirements", 5.0);
    let runner = pnpm_runner(source, &tools, &temp.0, progress)?;
    progress.step(format!("Downloading version {}", release.version), 15.0);
    let release_files = download_release(release, &temp.0, progress)?;
    let step = if options.update_mod { client_mod::look(source, progress)? } else { None };
    if progress.cancelled() {
        return Err(Failure::new(exit::CANCELLED, "Stopped by you. Nothing was changed."));
    }
    progress.step("Backing up the plugin and the build", 25.0);
    let backup = files::backup_plugin(source, &id)?;
    if let Some(backup) = &backup {
        progress.ok(format!("Backup: {}", backup.display()));
    }
    let saved_build = SavedFolder::save(&source.dist(), &temp.0.join("dist"))?;
    let had_packages = source.root.join("node_modules").exists();
    let attempt = client_mod::advance(step.as_ref(), source, &runner, options, &temp.0, &mut created, progress).and_then(|(updated, runner)| {
        progress.step("Replacing the plugin files", 35.0);
        files::replace_plugin(&updated, backup.as_deref(), &release_files)?;
        progress.ok("Plugin files replaced.");
        progress.step(format!("Building {}", source.label), 45.0);
        build(&updated, &runner, target, app, Some(&release.version), progress)?;
        Ok(updated)
    });
    let put_back = || {
        let mod_back = client_mod::undo(step.as_ref(), source, &runner, had_packages, progress);
        let restored = mod_back.join(files::restore(source, backup.as_deref(), release_files.written(), &saved_build, progress));
        restored.report(progress);
        restored
    };
    let updated = match attempt {
        Ok(updated) => updated,
        Err(failure) => {
            progress.error(format!("Not finished: {}", failure.message));
            let restored = put_back();
            return Err(if restored.is_complete() {
                Failure::new(
                    if failure.code == exit::CANCELLED {
                        exit::CANCELLED
                    } else {
                        failure.code.max(exit::BUILD)
                    },
                    format!("{} Nothing was installed. Everything is as it was before.", failure.message),
                )
            } else {
                restored.failure()
            });
        }
    };
    let unexpected = crate::package::verify_installed(&source.plugin);
    if !unexpected.is_empty() {
        progress.error(format!("The installed plugin folder is not right: {}", unexpected.join(" ")));
        let restored = put_back();
        return Err(if restored.is_complete() {
            Failure::new(exit::FAILED, "The installed files did not match the package. Everything is as it was before.")
        } else {
            restored.failure()
        });
    }
    files::write_installed_version(source, &release.version)?;
    created.keep();
    let previous = source.plugin_version.clone();
    save_install(&SavedInstall {
        id: id.clone(),
        target: target.into(),
        app: app.map(String::from),
        mod_id: source.mod_id.clone(),
        root: source.root.to_string_lossy().to_string(),
        version: release.version.clone(),
    })?;
    files::prune_backups(&id, load_settings().keep_backups);
    progress.step(format!("Connecting {}", definitions::get().target_label(target)), 90.0);
    let mut notes = Vec::new();
    notes.extend(step.as_ref().map(|step| step.describe(source, &updated)));
    notes.extend(step.as_ref().and_then(|step| step.finish(source)));
    let clients = clients_for(detection, source, target, app, chosen_client);
    match target {
        "web" => connect::browser_steps(source, progress),
        _ if clients.is_empty() => notes.push(if target == "app" {
            "No matching app was found, so nothing was connected.".to_string()
        } else {
            "No classic Discord was found, so nothing was connected.".to_string()
        }),
        _ => {
            for client in &clients {
                let connected = if client.app.is_some() {
                    connect::connect_app(client, source, options, progress)?
                } else {
                    connect::connect_desktop(client, source, options, progress)?
                };
                if !connected {
                    notes.push(format!("{} was not connected.", client.name));
                }
            }
            connect::restart(&clients, options, progress);
        }
    }
    install_self(progress);
    progress.step("Done", 100.0);
    Ok(Outcome {
        ok: true,
        code: exit::OK,
        message: format!(
            "{} {} is installed for {}.",
            definitions::get().plugin.name,
            release.version,
            detection::label_for(target, app, &source.label, &clients.iter().map(|client| client.name.clone()).collect::<Vec<_>>())
        ),
        installation_id: Some(id),
        version: Some(release.version.clone()),
        previous_version: previous,
        backup,
        notes,
    })
}

pub fn clone_source(mod_id: &str, parent: &Path, name: &str, created: &mut Created, progress: &Progress) -> Result<SourceFolder, Failure> {
    let definition = definitions::get()
        .find_mod(mod_id)
        .ok_or_else(|| Failure::new(exit::USAGE, format!("Unknown client mod '{mod_id}'.")))?;
    let folder = parent.join(name);
    if folder.exists() {
        return Err(Failure::refused(format!("This folder already exists: {} Nothing was changed.", folder.display())));
    }
    std::fs::create_dir_all(parent)?;
    environment::require_source_space(parent)?;
    created.add(folder.clone());
    let mut arguments = args(&["clone", "--quiet", &definition.repo]);
    arguments.push(OsString::from(name));
    let code = run_tool(parent, &run::git()?, &arguments, progress)?;
    if code != 0 {
        return Err(Failure::new(exit::DOWNLOAD, format!("Downloading {} failed.", definition.label)));
    }
    read_source(&folder)
        .filter(|source| source.problem.is_none())
        .ok_or_else(|| Failure::new(exit::FAILED, format!("The downloaded {} cannot be used.", definition.label)))
}

pub fn install_new(request: &NewTarget, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    if !definitions::get().targets.iter().any(|target| target.id == request.target) {
        return Err(Failure::new(
            exit::USAGE,
            format!("Unknown installation target '{}'. Use desktop, web or app.", request.target),
        ));
    }
    let mod_id = match (&request.target[..], request.app.as_deref()) {
        ("app", Some(app)) => definitions::get()
            .find_app(app)
            .map(|item| item.mod_id.clone())
            .ok_or_else(|| Failure::new(exit::USAGE, format!("Unknown app '{app}'. Use vesktop or equibop.")))?,
        ("app", None) => return Err(Failure::new(exit::USAGE, "The target app needs --app vesktop or --app equibop.")),
        _ => request.mod_id.clone(),
    };
    if definitions::get().find_mod(&mod_id).is_none() {
        return Err(Failure::new(exit::USAGE, format!("Unknown client mod '{mod_id}'. Use vencord or equicord.")));
    }
    progress.step("Reading the newest release", 2.0);
    let release = options.release.latest().map_err(|message| Failure::new(exit::DOWNLOAD, message))?;
    let mut created = Created::default();
    let result = install_into(request, &mod_id, &release, options, &mut created, progress);
    match result {
        Ok(outcome) => {
            created.keep();
            Ok(outcome)
        }
        Err(mut failure) => {
            if !created.is_empty() {
                let left = undo_setup(&mut created, progress);
                if left.is_empty() {
                    failure.message = format!("{} Everything Setup had added was removed again.", failure.message);
                } else {
                    let names: Vec<String> = left.iter().map(|folder| folder.display().to_string()).collect();
                    failure.message = format!("{} This folder was added by Setup and is still there: {}", failure.message, names.join(", "));
                }
            }
            Err(failure)
        }
    }
}

fn undo_setup(created: &mut Created, progress: &Progress) -> Vec<PathBuf> {
    let clients = detection::detect(&[]).clients;
    let used = created.release(|folder| {
        let has_files = |name: &str| files::count_files(&folder.join(name)) > 0;
        has_files("dist")
            || has_files(&definitions::get().plugin.subpath)
            || clients
                .iter()
                .any(|client| client.loads.as_deref().is_some_and(|loads| crate::platform::is_inside(loads, folder)))
    });
    if used.is_empty() {
        progress.info("Removing what Setup had added");
    }
    for install in crate::configuration::saved_installs() {
        if created.contains(Path::new(&install.root)) {
            let _ = crate::configuration::remove_install(&install.id);
        }
    }
    let mut left = created.undo();
    left.extend(used);
    left
}

fn source_key(request: &NewTarget, mod_id: &str, parent: &Path) -> String {
    format!("{}|{}|{mod_id}|{}", request.target, request.app.as_deref().unwrap_or(""), parent.display())
}

fn new_source(request: &NewTarget, mod_id: &str, parent: &Path) -> Option<PathBuf> {
    let key = source_key(request, mod_id, parent);
    NEW_SOURCES.lock().ok()?.iter().rev().find(|(known, _)| *known == key).map(|(_, root)| root.clone())
}

fn install_into(request: &NewTarget, mod_id: &str, release: &Release, options: &Options, created: &mut Created, progress: &Progress) -> Result<Outcome, Failure> {
    let shared = request
        .new_source_parent
        .as_deref()
        .and_then(|parent| new_source(request, mod_id, parent))
        .filter(|root| root.is_dir());
    let source = match (request.source.as_ref().or(shared.as_ref()), &request.new_source_parent) {
        (Some(path), _) => {
            let source = read_source(path).ok_or_else(|| Failure::new(exit::USAGE, format!("This is not a Vencord or Equicord source folder: {}", path.display())))?;
            if source.mod_id != mod_id {
                return Err(Failure::refused(format!(
                    "This folder is {}, but {} is needed.",
                    source.label,
                    definitions::get().find_mod(mod_id).map_or("", |item| item.label.as_str())
                )));
            }
            source
        }
        (None, Some(parent)) => {
            let label = &definitions::get().find_mod(mod_id).expect("known mod").label;
            let suffix = match (&request.target[..], request.app.as_deref()) {
                ("app", Some(app)) => definitions::get().find_app(app).map_or(String::new(), |item| format!("-{}", item.label)),
                ("web", _) => "-Web".into(),
                _ => String::new(),
            };
            let name = if parent.join(label).exists() { format!("{label}{suffix}") } else { label.clone() };
            let folder = parent.join(&name);
            if folder.exists() {
                return Err(Failure::refused(format!("This folder already exists: {} Nothing was changed.", folder.display())));
            }
            if let Some(client) = request.client.as_deref().filter(|_| request.target == "desktop") {
                let detection = detection::detect(&[]);
                if let Some(other) = detection.client(client).and_then(|client| client.keeps_other_mod(mod_id)).filter(|_| !options.replace_mod) {
                    return Err(Failure::refused(format!(
                        "This Discord uses {other}. It is only replaced by {label} if you choose that in Setup or add --replace-mod. Nothing was changed."
                    )));
                }
            }
            let (_, tools) = environment::prepare(&Need::general(), options, progress)?;
            created.merge(tools);
            progress.step(format!("Downloading {label}"), 10.0);
            let source = clone_source(mod_id, parent, &name, created, progress)?;
            if let Ok(mut known) = NEW_SOURCES.lock() {
                known.push((source_key(request, mod_id, parent), source.root.clone()));
            }
            source
        }
        (None, None) => return Err(Failure::new(exit::USAGE, "Choose a source folder or a folder to download one into.")),
    };
    let _lock = lock::FolderLock::take(&source.root)?;
    crate::update::going_back::finish_earlier(&source, progress)?;
    let source = read_source(&source.root).unwrap_or(source);
    let detection = detection::detect(std::slice::from_ref(&source.root));
    install_release(
        &detection,
        &source,
        &request.target,
        request.app.as_deref(),
        release,
        request.client.as_deref(),
        options,
        progress,
    )
}

pub fn install_self(progress: &Progress) {
    let target = crate::configuration::installed_setup();
    let Ok(current) = std::env::current_exe() else { return };
    if crate::platform::same_path(&current, &target) {
        return;
    }
    let same = crate::verification::sha256_file(&current)
        .ok()
        .is_some_and(|hash| crate::verification::sha256_file(&target).ok().as_deref() == Some(hash.as_str()));
    if same {
        return;
    }
    if let Some(parent) = target.parent()
        && std::fs::create_dir_all(parent).is_ok()
    {
        let temporary = target.with_extension("exe.new");
        if std::fs::copy(&current, &temporary).is_ok() {
            let old = target.with_extension("exe.old");
            let _ = std::fs::remove_file(&old);
            if target.exists() {
                let _ = std::fs::rename(&target, &old);
            }
            if std::fs::rename(&temporary, &target).is_ok() {
                progress.ok(format!("The installation manager is kept at {} so the plugin can use it.", target.display()));
            }
        }
    }
}
