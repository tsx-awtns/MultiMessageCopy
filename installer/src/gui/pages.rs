// Nexus Realm
// File: gui/pages.rs
// Purpose: The steps of the setup window: start, targets, folders, updates, repair, uninstall, summary, progress, settings and about.

use super::theme::{self, Icon, Mark, Palette, Row, button, caption, command, list_box, list_frame, list_group, list_row, message, option, status_row, strong};
use super::{Action, App, Candidate, Click, Confirm, Footer, Page, SourceChoice, Texts};
use crate::definitions;
use crate::detection::clients::Client;
use crate::detection::tools::Need;
use crate::detection::{Detection, Installation};
use crate::engine::{NewTarget, Operation, exit};
use crate::environment::{Lack, lacking};
use crate::logging::Level;
use crate::update::{Comparison, compare};
use eframe::egui::{self, ScrollArea, Ui, ViewportCommand};
use std::path::{Path, PathBuf};

const PHOENIX: &str = "Runs as Discord Phoenix, which is not supported";

fn texts(operation: Operation) -> Texts {
    match operation {
        Operation::Install => Texts {
            ready: "Ready to install",
            running: "Installing MultiMessageCopy",
            done: "MultiMessageCopy is installed",
            failed: "MultiMessageCopy was not installed",
            button: "Install",
        },
        Operation::Update => Texts {
            ready: "Ready to update",
            running: "Updating MultiMessageCopy",
            done: "MultiMessageCopy is up to date",
            failed: "The update did not finish",
            button: "Update",
        },
        Operation::Repair => Texts {
            ready: "Ready to repair",
            running: "Repairing MultiMessageCopy",
            done: "MultiMessageCopy was repaired",
            failed: "The repair did not finish",
            button: "Repair",
        },
        Operation::Rollback => Texts {
            ready: "Ready to go back",
            running: "Going back to the earlier version",
            done: "The earlier version is back",
            failed: "The version was not changed",
            button: "Go back",
        },
        Operation::Uninstall => Texts {
            ready: "Ready to uninstall",
            running: "Removing MultiMessageCopy",
            done: "MultiMessageCopy was removed",
            failed: "MultiMessageCopy was not removed",
            button: "Uninstall",
        },
        Operation::Verify => Texts {
            ready: "Ready to check",
            running: "Checking MultiMessageCopy",
            done: "The check is complete",
            failed: "The check found a problem",
            button: "Check",
        },
        Operation::UpdateMod => Texts {
            ready: "Ready to update the client mod",
            running: "Updating the client mod",
            done: "The client mod is up to date",
            failed: "The client mod was not updated",
            button: "Update",
        },
    }
}

const SELF_UPDATE: Texts = Texts {
    ready: "Ready to update Setup",
    running: "Updating Setup",
    done: "Setup is up to date",
    failed: "Setup was not updated",
    button: "Update",
};

fn mod_label(id: &str) -> &'static str {
    definitions::get().find_mod(id).map_or("", |item| item.label.as_str())
}

pub fn heading(ui: &mut Ui, palette: &Palette, title: &str, text: &str) {
    ui.label(strong(title, 20.0));
    if !text.is_empty() {
        ui.add(egui::Label::new(egui::RichText::new(text).color(palette.secondary)).wrap());
    }
    ui.add_space(10.0);
}

fn installed(detection: &Detection) -> Vec<Installation> {
    detection.installations.iter().filter(|item| item.source.has_plugin).cloned().collect()
}

fn version(item: &Installation) -> &str {
    item.source.plugin_version.as_deref().unwrap_or("unknown")
}

fn cancel() -> Option<(String, bool)> {
    Some(("Cancel".into(), true))
}

fn notice(app: &App, ui: &mut Ui) {
    if let Some((text, good)) = &app.notice {
        ui.add_space(6.0);
        message(ui, &app.palette, if *good { Icon::Done } else { Icon::Warning }, text);
    }
}

fn source_for_client(detection: &Detection, loads: Option<&Path>) -> Option<PathBuf> {
    let loads = loads?;
    detection
        .sources
        .iter()
        .find(|source| crate::platform::is_inside(loads, &source.dist()))
        .map(|source| source.root.clone())
}

fn default_source(detection: &Detection, mod_id: &str) -> SourceChoice {
    detection
        .sources
        .iter()
        .find(|source| source.mod_id == mod_id && source.problem.is_none() && !source.plugin_is_git)
        .map_or_else(|| SourceChoice::Download(crate::platform::home()), |source| SourceChoice::Existing(source.root.clone()))
}

fn first_setup(detection: &Detection, mods: &[String]) -> bool {
    !detection.sources.iter().any(|source| mods.contains(&source.mod_id) && source.problem.is_none())
}

fn missing_tools(detection: &Detection, needs: impl Iterator<Item = Need>) -> Vec<Lack> {
    let mut list: Vec<Lack> = Vec::new();
    for lack in needs.flat_map(|need| lacking(&detection.tools, &need)) {
        if !list.iter().any(|known| known.tool.id == lack.tool.id) {
            list.push(lack);
        }
    }
    list
}

fn chosen_needs<'a>(app: &'a App, detection: &'a Detection) -> impl Iterator<Item = Need> + 'a {
    app.candidates.iter().filter(|item| item.selected).map(|item| match &item.source {
        SourceChoice::Existing(root) => detection.sources.iter().find(|source| &source.root == root).map_or_else(Need::general, Need::of),
        SourceChoice::Download(_) => Need::general(),
    })
}

fn tool_step(missing: &[Lack]) -> Option<String> {
    let names: Vec<String> = missing
        .iter()
        .map(|lack| format!("{} {} from {} ({} MB)", lack.tool.label, lack.tool.version, lack.tool.site, lack.megabytes()))
        .collect();
    (!names.is_empty()).then(|| format!("Download {} as private copies for the build. Windows is not changed", names.join(" and ")))
}

fn replaced_mod(item: &Candidate) -> Option<String> {
    let loaded = item.loaded_mod.as_deref().filter(|loaded| *loaded != item.mod_id)?;
    Some(definitions::get().find_mod(loaded).map_or("another client mod".into(), |found| found.label.clone()))
}

fn client_candidate(detection: &Detection, client: &Client) -> Option<Candidate> {
    let loaded = source_for_client(detection, client.loads.as_deref());
    let source = loaded.as_ref().and_then(|root| detection.sources.iter().find(|item| &item.root == root));
    let mods: Vec<String> = match (&client.app, source) {
        (Some(app), _) => vec![definitions::get().find_app(app)?.mod_id.clone()],
        (None, Some(source)) => vec![source.mod_id.clone()],
        (None, None) if client.loaded_mod.as_deref() == Some("equicord") => vec!["equicord".into(), "vencord".into()],
        (None, None) => vec!["vencord".into(), "equicord".into()],
    };
    let mod_id = mods.first()?.clone();
    let usable = client.app.is_some() || client.is_classic;
    let detail = match source {
        _ if !usable => PHOENIX.to_string(),
        Some(source) => format!("{}, {}", source.label, source.root.display()),
        None if client.app.is_none() && client.loads.is_some() => format!(
            "Uses {}, installed without a source folder",
            client
                .loaded_mod
                .as_deref()
                .map(mod_label)
                .filter(|label| !label.is_empty())
                .unwrap_or("another client mod")
        ),
        None if client.portable => format!("Portable, {}", client.program.as_deref().and_then(Path::parent).unwrap_or(&client.base).display()),
        None => client
            .version
            .as_ref()
            .map_or_else(|| client.base.display().to_string(), |version| format!("Version {version}")),
    };
    Some(Candidate {
        key: client.key.clone(),
        group: if client.app.is_some() { "Vesktop and Equibop" } else { "Discord" },
        target: if client.app.is_some() { "app" } else { "desktop" }.into(),
        app: client.app.clone(),
        loaded_mod: client.loaded_mod.clone().filter(|_| client.app.is_none() && source.is_none()),
        first_setup: first_setup(detection, &mods),
        mods,
        client: Some(client.key.clone()),
        title: client.name.clone(),
        detail,
        usable,
        selected: false,
        installed: source.filter(|item| item.has_plugin).and_then(|item| item.plugin_version.clone()),
        source: loaded.map_or_else(|| default_source(detection, &mod_id), SourceChoice::Existing),
        mod_id,
    })
}

pub fn candidates(detection: &Detection, previous: &[Candidate]) -> Vec<Candidate> {
    let mut list: Vec<Candidate> = detection.clients.iter().filter_map(|client| client_candidate(detection, client)).collect();
    let browsers = detection.browsers.iter().map(|item| item.name.as_str()).collect::<Vec<_>>().join(", ");
    for definition in &definitions::get().mods {
        let existing = detection
            .installations
            .iter()
            .find(|item| item.target == "web" && item.source.mod_id == definition.id && item.source.has_plugin);
        list.push(Candidate {
            key: format!("web-{}", definition.id),
            group: "Browser",
            target: "web".into(),
            app: None,
            mod_id: definition.id.clone(),
            mods: vec![definition.id.clone()],
            loaded_mod: None,
            first_setup: first_setup(detection, std::slice::from_ref(&definition.id)),
            client: None,
            title: format!("Browser with {}", definition.label),
            detail: if browsers.is_empty() {
                "Loaded by hand as an extension".into()
            } else {
                format!("Loaded by hand as an extension: {browsers}")
            },
            usable: true,
            selected: false,
            source: existing.map_or_else(|| default_source(detection, &definition.id), |item| SourceChoice::Existing(item.source.root.clone())),
            installed: existing.and_then(|item| item.source.plugin_version.clone()),
        });
    }
    for candidate in &mut list {
        if let Some(old) = previous.iter().find(|item| item.key == candidate.key) {
            candidate.selected = old.selected && candidate.usable;
            if candidate.mods.contains(&old.mod_id) {
                candidate.mod_id = old.mod_id.clone();
                candidate.source = old.source.clone();
            }
        }
    }
    list
}

pub fn ask(app: &mut App, detection: &Detection, operation: Operation, installations: &[Installation], back: Page) {
    let latest = app.latest_version();
    let missing = missing_tools(detection, installations.iter().map(|item| Need::of(&item.source)));
    let mut steps: Vec<String> = tool_step(&missing).into_iter().collect();
    match operation {
        Operation::Uninstall => {
            steps.push("Back up the plugin and remove only its own folder".into());
            steps.push("Build the client mod again without it".into());
            for item in installations.iter().filter(|item| !item.shared_with.is_empty()) {
                steps.push(format!("Also remove it for {}, which uses the same folder", item.shared_with.join(", ")));
            }
        }
        Operation::Rollback => {
            steps.push("Back up the version you have now".into());
            steps.push("Put the newest backup with another version back and build it".into());
        }
        Operation::UpdateMod => {
            steps.push("Get the newest version from GitHub, unless you changed files there yourself".into());
            steps.push("Build it with MultiMessageCopy. If that fails, everything is put back".into());
        }
        Operation::Repair => {
            steps.push("Download the installed version again and check it".into());
            steps.push("Back up the plugin, replace its files and build".into());
        }
        _ => {
            steps.push(format!("Download version {} from GitHub and check it", latest.as_deref().unwrap_or("")));
            steps.push("Back up the plugin, replace its files and build".into());
        }
    }
    let names: Vec<String> = installations.iter().filter(|item| item.running).flat_map(|item| item.client_names.clone()).collect();
    if app.restart && !names.is_empty() {
        steps.push(format!("Restart {}", names.join(", ")));
    }
    app.confirm = Some(Confirm {
        texts: texts(operation),
        items: installations.iter().map(|item| (item.label.clone(), item.source.root.display().to_string())).collect(),
        steps,
        back,
        action: Action::Run(operation, installations.iter().map(|item| (item.id.clone(), item.label.clone())).collect()),
    });
    app.go(Page::Ready);
}

pub fn ask_self_update(app: &mut App, back: Page) {
    app.confirm = Some(Confirm {
        texts: SELF_UPDATE,
        items: vec![("MultiMessageCopy Setup".into(), crate::configuration::installed_setup().display().to_string())],
        steps: vec!["Download the newest Setup from GitHub, check it and replace this copy".into()],
        back,
        action: Action::SelfUpdate,
    });
    app.go(Page::Ready);
}

fn ask_install(app: &mut App, detection: &Detection) {
    let chosen: Vec<Candidate> = app.candidates.iter().filter(|item| item.selected).cloned().collect();
    let mut steps: Vec<String> = tool_step(&missing_tools(detection, chosen_needs(app, detection))).into_iter().collect();
    for item in &chosen {
        if let SourceChoice::Download(parent) = &item.source {
            let step = format!("Download the source code of {} from GitHub into {}", mod_label(&item.mod_id), parent.display());
            let shared = chosen.iter().take_while(|other| other.key != item.key).any(|other| {
                other.target == item.target && other.app == item.app && other.mod_id == item.mod_id && matches!(&other.source, SourceChoice::Download(path) if path == parent)
            });
            if !shared {
                steps.push(step);
            }
        }
    }
    steps.push(format!("Download MultiMessageCopy {} from GitHub and check it", app.latest_version().unwrap_or_default()));
    steps.push("Load the packages the build needs from npmjs.org, copy the plugin and build. If that fails, everything is put back".into());
    for item in &chosen {
        if let Some(other) = replaced_mod(item) {
            steps.push(format!("Replace {other} with {} in {}. Its settings stay", mod_label(&item.mod_id), item.title));
        }
    }
    if chosen.iter().any(|item| item.target != "web") {
        steps.push(if app.close_clients {
            "Close the app if needed and connect it".into()
        } else {
            "Connect the app if it is not running".into()
        });
    }
    if chosen.iter().any(|item| item.target == "web") {
        steps.push("Show how to load the extension in your browser".into());
    }
    if app.restart {
        steps.push("Restart the app".into());
    }
    app.confirm = Some(Confirm {
        texts: texts(Operation::Install),
        items: chosen.iter().map(|item| (item.title.clone(), source_label(&item.source, &item.mod_id))).collect(),
        steps,
        back: app.page,
        action: Action::Install(
            chosen
                .iter()
                .map(|item| {
                    let (source, new_source_parent) = match &item.source {
                        SourceChoice::Existing(path) => (Some(path.clone()), None),
                        SourceChoice::Download(path) => (None, Some(path.clone())),
                    };
                    NewTarget {
                        target: item.target.clone(),
                        app: item.app.clone(),
                        mod_id: item.mod_id.clone(),
                        source,
                        new_source_parent,
                        client: item.client.clone(),
                    }
                })
                .collect(),
        ),
    });
    app.go(Page::Ready);
}

pub fn loading(app: &App, ui: &mut Ui) -> Footer {
    start_header(app, ui);
    ui.add_space(12.0);
    ui.label("Looking for Discord, Vesktop, Equibop and your folders...");
    ui.add_space(4.0);
    theme::progress_bar(ui, &app.palette, None);
    Footer {
        cancel: Some(("Close".into(), true)),
        ..Default::default()
    }
}

fn start_header(app: &App, ui: &mut Ui) {
    ui.horizontal(|ui| {
        ui.add(egui::Image::new((app.logo.id(), egui::vec2(40.0, 40.0))));
        ui.add_space(4.0);
        ui.vertical(|ui| {
            ui.spacing_mut().item_spacing.y = 0.0;
            ui.label(strong("MultiMessageCopy Setup", 20.0));
            ui.label(caption(&app.palette, format!("Version {}", crate::VERSION)));
        });
    });
    ui.add_space(10.0);
}

pub fn show(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    match app.page {
        Page::Home => home(app, ui, detection),
        Page::Targets => targets(app, ui),
        Page::Folders => folders(app, ui, detection),
        Page::Setup => first_steps(app, ui, detection),
        Page::Updates => updates(app, ui, detection),
        Page::Maintain => maintain(app, ui, detection),
        Page::Uninstall => uninstall(app, ui, detection),
        Page::Ready => ready(app, ui),
        Page::Settings => settings(app, ui, detection),
        Page::About => about(app, ui),
        Page::Privacy => super::privacy::page(app, ui),
    }
}

fn count_labels(items: &[Installation]) -> String {
    let mut labels: Vec<(String, usize)> = Vec::new();
    for item in items {
        match labels.iter_mut().find(|(label, _)| *label == item.label) {
            Some((_, count)) => *count += 1,
            None => labels.push((item.label.clone(), 1)),
        }
    }
    labels
        .into_iter()
        .map(|(label, count)| if count > 1 { format!("{label} ({count} folders)") } else { label })
        .collect::<Vec<_>>()
        .join(", ")
}

fn home(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    start_header(app, ui);
    let present = installed(detection);
    let updates = app.update_count(Some(detection));
    let latest = app.shared.lock().ok().and_then(|state| state.latest.clone());
    let newest = app.latest_version();
    if present.is_empty() {
        ui.add(egui::Label::new("Setup adds MultiMessageCopy to Discord, Vesktop, Equibop or your browser.").wrap());
    } else {
        ui.add(egui::Label::new(format!("Installed for {}.", count_labels(&present))).wrap());
    }
    if let Some(Err(error)) = &latest {
        message(ui, &palette, Icon::Warning, &format!("GitHub could not be reached, so nothing can be downloaded. {error}"));
    }
    let missing = missing_tools(detection, std::iter::once(Need::general()));
    if !missing.is_empty() {
        let names: Vec<String> = missing.iter().map(|lack| format!("{} is {}", lack.tool.label, lack.describe())).collect();
        message(ui, &palette, Icon::Info, &format!("{}. Setup can add what it needs, after you agree.", names.join(", ")));
    }
    notice(app, ui);
    ui.add_space(8.0);
    ui.spacing_mut().item_spacing.y = 2.0;
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        let has = !present.is_empty();
        let (title, detail) = if has {
            ("Install for another app", "Add the plugin to one more app or browser")
        } else {
            ("Install", "Choose where you want to use the plugin")
        };
        if command(ui, &palette, Icon::Install, title, detail, true).clicked() {
            app.go(Page::Targets);
        }
        let detail = match (&newest, updates) {
            _ if !has => "Nothing is installed yet".to_string(),
            (None, _) => "Looking for the newest version".into(),
            (Some(version), 0) => format!("You have the newest version, {version}"),
            (Some(version), _) => format!("Version {version} is available"),
        };
        if command(ui, &palette, Icon::Update, "Update", &detail, updates > 0).clicked() {
            app.selected_updates = outdated(app, detection).into_iter().map(|item| item.id).collect();
            app.go(Page::Updates);
        }
        if command(
            ui,
            &palette,
            Icon::Repair,
            "Repair or go back",
            "Check the files, install them again or return to an earlier version",
            has,
        )
        .clicked()
        {
            app.go(Page::Maintain);
        }
        if command(ui, &palette, Icon::Uninstall, "Uninstall", "Remove the plugin. Your settings stay", has).clicked() {
            app.selected_uninstall.clear();
            app.go(Page::Uninstall);
        }
    });
    Footer {
        cancel: Some(("Close".into(), true)),
        ..Default::default()
    }
}

fn targets(app: &mut App, ui: &mut Ui) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        "Where do you want to use it?",
        "You can choose more than one. Each is updated and removed on its own.",
    );
    let none = !app.candidates.iter().any(|item| item.target != "web");
    if none {
        message(
            ui,
            &palette,
            Icon::Info,
            "No Discord app was found. Install Discord, Vesktop or Equibop first, or use the plugin in your browser.",
        );
        if ui.link("Look again").clicked() {
            app.refresh(&ui.ctx().clone());
        }
    }
    let height = (ui.available_height() - if app.notice.is_some() { 72.0 } else { 42.0 }).max(120.0);
    list_box(ui, &palette, height, |ui| {
        let mut group = "";
        for candidate in &mut app.candidates {
            if candidate.group != group {
                group = candidate.group;
                list_group(ui, &palette, group);
            }
            let state = candidate.installed.as_ref().map_or("Not installed".to_string(), |version| format!("{version} installed"));
            let row = Row {
                mark: Mark::Check(candidate.selected),
                enabled: candidate.usable,
                title: &candidate.title,
                detail: &candidate.detail,
                right: if candidate.usable { &state } else { "" },
            };
            if list_row(ui, &palette, &row) {
                candidate.selected = !candidate.selected;
            }
        }
    });
    ui.add_space(4.0);
    if ui.link("Vesktop or Equibop is not in the list").clicked()
        && let Some(folder) = rfd::FileDialog::new().set_title("Choose the folder with Vesktop.exe or Equibop.exe").pick_folder()
    {
        if definitions::get().apps.iter().any(|item| folder.join(format!("{}.exe", item.label)).is_file()) {
            app.notice = None;
            app.extra_folders.push(folder);
            app.refresh(&ui.ctx().clone());
        } else {
            app.notice = Some(("There is no Vesktop.exe or Equibop.exe in this folder.".into(), false));
        }
    }
    notice(app, ui);
    Footer {
        back: true,
        primary: Some(("Next".into(), app.candidates.iter().any(|item| item.selected))),
        cancel: cancel(),
    }
}

fn source_label(choice: &SourceChoice, mod_id: &str) -> String {
    match choice {
        SourceChoice::Existing(path) => path.display().to_string(),
        SourceChoice::Download(parent) => format!("New {} folder in {}", mod_label(mod_id), parent.display()),
    }
}

fn folder_problem(detection: &Detection, choice: &SourceChoice) -> Option<&'static str> {
    let SourceChoice::Existing(root) = choice else { return None };
    let source = detection.sources.iter().find(|item| &item.root == root)?;
    if source.plugin_is_git {
        Some("The plugin in this folder is a Git repository. Setup leaves it alone, so choose another folder.")
    } else if source.plugin_is_link {
        Some("The plugin in this folder is a link. Setup leaves it alone, so choose another folder.")
    } else if source.problem.is_some() {
        Some("Setup cannot use this folder. Choose another one.")
    } else {
        None
    }
}

fn folders(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        "Which folder should be used?",
        "The plugin is built into a Vencord or Equicord source folder. Setup can download one for you.",
    );
    let mut blocked = false;
    ScrollArea::vertical().auto_shrink([false, false]).max_height(ui.available_height() - 76.0).show(ui, |ui| {
        blocked = folder_choices(app, ui, detection);
    });
    app_options(app, ui);
    Footer {
        back: true,
        primary: Some(("Next".into(), !blocked && app.latest_version().is_some())),
        cancel: cancel(),
    }
}

fn first_steps(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    let first = skips_folders(app);
    heading(
        ui,
        &palette,
        "Set up what is missing",
        "MultiMessageCopy is built into Vencord or Equicord. Setup adds what is needed, only for itself.",
    );
    let missing = missing_tools(detection, chosen_needs(app, detection));
    let mut blocked = false;
    ScrollArea::vertical().auto_shrink([false, false]).max_height(ui.available_height() - 76.0).show(ui, |ui| {
        if first {
            blocked = folder_choices(app, ui, detection);
        }
        list_frame(ui, &palette, |ui| {
            for tool in &definitions::get().tools.items {
                let found = if tool.id == "git" { &detection.tools.git } else { &detection.tools.node };
                match missing.iter().find(|lack| lack.tool.id == tool.id) {
                    Some(lack) => status_row(
                        ui,
                        &palette,
                        Icon::Install,
                        &tool.label,
                        &format!("It is {}. Setup downloads a private copy of {} from {}", lack.describe(), tool.version, tool.site),
                        &format!("{} MB", lack.megabytes()),
                    ),
                    None => status_row(
                        ui,
                        &palette,
                        Icon::Done,
                        &tool.label,
                        &found.as_ref().map_or(String::new(), |found| {
                            format!("Version {}{}", found.version, if found.managed { ", private copy of Setup" } else { "" })
                        }),
                        "Ready",
                    ),
                }
            }
            let mut mods: Vec<&str> = Vec::new();
            for item in app.candidates.iter().filter(|item| item.selected) {
                if let SourceChoice::Download(parent) = &item.source {
                    let label = mod_label(&item.mod_id);
                    if !mods.contains(&label) {
                        mods.push(label);
                        status_row(
                            ui,
                            &palette,
                            Icon::Install,
                            &format!("{label} source code"),
                            &format!("From GitHub into {}", parent.display()),
                            "",
                        );
                    }
                }
            }
            status_row(
                ui,
                &palette,
                Icon::Install,
                "Build packages",
                "pnpm, if yours does not fit, and what the source code asks for, from npmjs.org",
                "",
            );
        });
    });
    app_options(app, ui);
    Footer {
        back: true,
        primary: Some(("Next".into(), !blocked && app.latest_version().is_some())),
        cancel: cancel(),
    }
}

fn skips_folders(app: &App) -> bool {
    app.candidates.iter().filter(|item| item.selected).all(|item| item.first_setup)
}

fn needs_setup(app: &App, detection: &Detection) -> bool {
    app.candidates.iter().any(|item| item.selected && matches!(item.source, SourceChoice::Download(_))) || !missing_tools(detection, chosen_needs(app, detection)).is_empty()
}

fn folder_choices(app: &mut App, ui: &mut Ui, detection: &Detection) -> bool {
    let palette = app.palette;
    let ctx = ui.ctx().clone();
    let mut blocked = false;
    let mut added = None;
    {
        for candidate in app.candidates.iter_mut().filter(|item| item.selected) {
            ui.label(strong(&candidate.title, 14.0));
            if candidate.mods.len() > 1 {
                ui.horizontal(|ui| {
                    for mod_id in candidate.mods.clone() {
                        if option(ui, &palette, Mark::Radio(candidate.mod_id == mod_id), true, mod_label(&mod_id)) {
                            candidate.source = default_source(detection, &mod_id);
                            candidate.mod_id = mod_id;
                        }
                    }
                });
            }
            if let Some(other) = replaced_mod(candidate) {
                message(
                    ui,
                    &palette,
                    Icon::Warning,
                    &format!("{} uses {other} now. {} replaces it there.", candidate.title, mod_label(&candidate.mod_id)),
                );
            }
            ui.horizontal(|ui| {
                let width = ui.available_width() - theme::BUTTON.x - 10.0;
                ui.allocate_ui(egui::vec2(width, 32.0), |ui| {
                    egui::ComboBox::from_id_salt(&candidate.key)
                        .icon(theme::combo_icon)
                        .width(width)
                        .truncate()
                        .selected_text(source_label(&candidate.source, &candidate.mod_id))
                        .show_ui(ui, |ui| {
                            for source in detection.sources.iter().filter(|item| item.mod_id == candidate.mod_id) {
                                let choice = SourceChoice::Existing(source.root.clone());
                                let current = matches!(&candidate.source, SourceChoice::Existing(path) if path == &source.root);
                                if ui.selectable_label(current, source_label(&choice, &candidate.mod_id)).clicked() {
                                    candidate.source = choice;
                                }
                            }
                            let fresh = SourceChoice::Download(crate::platform::home());
                            let current = matches!(candidate.source, SourceChoice::Download(_));
                            if ui.selectable_label(current, source_label(&fresh, &candidate.mod_id)).clicked() {
                                candidate.source = fresh;
                            }
                        });
                });
                if button(ui, &palette, "Browse...", false, true).clicked()
                    && let Some(folder) = rfd::FileDialog::new().set_title("Choose a folder").pick_folder()
                {
                    match crate::detection::sources::read_source(&folder) {
                        Some(source) if source.mod_id == candidate.mod_id => {
                            candidate.source = SourceChoice::Existing(source.root.clone());
                            added = Some(source.root);
                        }
                        _ => candidate.source = SourceChoice::Download(folder),
                    }
                }
            });
            if let Some(problem) = folder_problem(detection, &candidate.source) {
                blocked = true;
                message(ui, &palette, Icon::Warning, problem);
            }
            if let SourceChoice::Existing(root) = &candidate.source {
                let shared: Vec<&str> = detection
                    .installations
                    .iter()
                    .filter(|item| item.source.has_plugin && crate::platform::same_path(&item.source.root, root))
                    .filter(|item| !(item.target == candidate.target && item.app == candidate.app))
                    .map(|item| item.label.as_str())
                    .collect();
                if !shared.is_empty() {
                    message(
                        ui,
                        &palette,
                        Icon::Info,
                        &format!("{} uses this folder too, so the plugin changes there as well.", shared.join(", ")),
                    );
                }
            }
            ui.add_space(10.0);
        }
    }
    if let Some(folder) = added {
        app.extra_folders.push(folder);
        app.refresh(&ctx);
    }
    blocked
}

fn app_options(app: &mut App, ui: &mut Ui) {
    let palette = app.palette;
    let apps = app.candidates.iter().any(|item| item.selected && item.target != "web");
    if apps {
        ui.add_space(4.0);
        ui.spacing_mut().item_spacing.y = 0.0;
        if option(ui, &palette, Mark::Check(app.close_clients), true, "Close the app if it has to be connected") {
            app.close_clients = !app.close_clients;
        }
        if option(ui, &palette, Mark::Check(app.restart), true, "Restart the app when Setup is done") {
            app.restart = !app.restart;
        }
    }
}

fn outdated(app: &App, detection: &Detection) -> Vec<Installation> {
    let Some(latest) = app.latest_version() else { return Vec::new() };
    installed(detection)
        .into_iter()
        .filter(|item| matches!(compare(item.source.plugin_version.as_deref(), &latest), Comparison::Newer))
        .collect()
}

fn restart_option(app: &mut App, ui: &mut Ui) {
    ui.add_space(6.0);
    if option(ui, &app.palette, Mark::Check(app.restart), true, "Restart the app when Setup is done") {
        app.restart = !app.restart;
    }
}

fn updates(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    let latest = app.latest_version().unwrap_or_default();
    heading(ui, &palette, "What do you want to update?", &format!("The newest version is {latest}."));
    let list = outdated(app, detection);
    list_box(ui, &palette, (ui.available_height() - 50.0).max(120.0), |ui| {
        for item in &list {
            let on = app.selected_updates.contains(&item.id);
            let row = Row {
                mark: Mark::Check(on),
                enabled: true,
                title: &item.label,
                detail: &item.source.root.display().to_string(),
                right: &format!("{} installed", version(item)),
            };
            if list_row(ui, &palette, &row) {
                if on {
                    app.selected_updates.remove(&item.id)
                } else {
                    app.selected_updates.insert(item.id.clone())
                };
            }
        }
    });
    restart_option(app, ui);
    Footer {
        back: true,
        primary: Some(("Next".into(), list.iter().any(|item| app.selected_updates.contains(&item.id)))),
        cancel: cancel(),
    }
}

fn earlier_version(item: &Installation) -> Option<String> {
    crate::rollback::available(item)
        .into_iter()
        .find(|(_, version)| version.is_some() && version != &item.source.plugin_version)
        .and_then(|(_, version)| version)
}

fn maintain(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    let list = installed(detection);
    if app.maintain.as_ref().is_none_or(|id| !list.iter().any(|item| &item.id == id)) {
        app.maintain = list.first().map(|item| item.id.clone());
    }
    heading(
        ui,
        &palette,
        "Repair or go back",
        if list.is_empty() {
            "MultiMessageCopy is not installed yet."
        } else {
            "Choose an installation and what to do with it."
        },
    );
    list_box(ui, &palette, (ui.available_height() - 218.0).max(104.0), |ui| {
        for item in &list {
            if app.reveal_maintain && app.maintain.as_ref() == Some(&item.id) {
                app.reveal_maintain = false;
                let row = egui::Rect::from_min_size(ui.cursor().min, egui::vec2(ui.available_width(), 48.0));
                ui.scroll_to_rect_animation(row, None, egui::style::ScrollAnimation::none());
            }
            let row = Row {
                mark: Mark::Radio(app.maintain.as_ref() == Some(&item.id)),
                enabled: true,
                title: &item.label,
                detail: &item.source.root.display().to_string(),
                right: version(item),
            };
            if list_row(ui, &palette, &row) {
                app.maintain = Some(item.id.clone());
                app.notice = None;
            }
        }
    });
    let chosen = list.iter().find(|item| app.maintain.as_ref() == Some(&item.id));
    if let Some(item) = chosen {
        ui.add_space(8.0);
        let earlier = earlier_version(item);
        if earlier.is_none() && app.maintain_operation == Operation::Rollback {
            app.maintain_operation = Operation::Verify;
        }
        let back = earlier.as_ref().map_or("Go back to an earlier version (no backup yet)".to_string(), |version| {
            format!("Go back to version {version}")
        });
        let newest_mod = format!("Get the newest {} and build it again", item.source.label);
        for (operation, enabled, label) in [
            (Operation::Verify, true, "Check whether everything is in order"),
            (Operation::Repair, true, "Repair: download the same version again and build it"),
            (Operation::Rollback, earlier.is_some(), back.as_str()),
            (Operation::UpdateMod, item.source.is_git, newest_mod.as_str()),
        ] {
            if option(ui, &palette, Mark::Radio(app.maintain_operation == operation), enabled, label) {
                app.maintain_operation = operation;
                app.notice = None;
            }
        }
        if ui.link("Open the plugin folder").clicked() {
            crate::platform::open_in_explorer(&item.source.plugin);
        }
    }
    notice(app, ui);
    Footer {
        back: true,
        primary: Some((if app.maintain_operation == Operation::Verify { "Check" } else { "Next" }.into(), chosen.is_some())),
        cancel: cancel(),
    }
}

fn uninstall(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        "Where should it be removed?",
        "Only MultiMessageCopy is removed. Your settings, other plugins, Vencord and Equicord stay.",
    );
    let list = installed(detection);
    list_box(ui, &palette, (ui.available_height() - 50.0).max(120.0), |ui| {
        for item in &list {
            let on = app.selected_uninstall.contains(&item.id);
            let row = Row {
                mark: Mark::Check(on),
                enabled: true,
                title: &item.label,
                detail: &item.source.root.display().to_string(),
                right: version(item),
            };
            if list_row(ui, &palette, &row) {
                if on {
                    app.selected_uninstall.remove(&item.id)
                } else {
                    app.selected_uninstall.insert(item.id.clone())
                };
            }
        }
    });
    restart_option(app, ui);
    Footer {
        back: true,
        primary: Some(("Next".into(), list.iter().any(|item| app.selected_uninstall.contains(&item.id)))),
        cancel: cancel(),
    }
}

fn ready(app: &mut App, ui: &mut Ui) -> Footer {
    let palette = app.palette;
    let Some(confirm) = &app.confirm else {
        return Footer { back: true, ..Default::default() };
    };
    heading(
        ui,
        &palette,
        confirm.texts.ready,
        &format!("Nothing has been changed yet. Select {} to start.", confirm.texts.button),
    );
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        for (title, path) in &confirm.items {
            ui.label(title);
            ui.add(egui::Label::new(caption(&palette, path)).truncate());
            ui.add_space(4.0);
        }
        ui.add_space(8.0);
        ui.label(strong("Setup will", 14.0));
        for (index, step) in confirm.steps.iter().enumerate() {
            ui.horizontal_top(|ui| {
                ui.label(format!("{}.", index + 1));
                ui.add(egui::Label::new(step).wrap());
            });
        }
    });
    Footer {
        back: true,
        primary: Some((confirm.texts.button.into(), true)),
        cancel: cancel(),
    }
}

fn stale_clients(detection: Option<&Detection>, ids: &[String]) -> Vec<Client> {
    let Some(detection) = detection else { return Vec::new() };
    let mut found: Vec<Client> = Vec::new();
    for item in detection.installations.iter().filter(|item| ids.contains(&item.id)) {
        for client in item.clients.iter().filter_map(|key| detection.client(key)).filter(|client| client.running) {
            if !found.iter().any(|known| known.key == client.key) {
                found.push(client.clone());
            }
        }
    }
    found
}

pub fn job(app: &mut App, ui: &mut Ui, detection: Option<&Detection>) -> Footer {
    let palette = app.palette;
    let ctx = ui.ctx().clone();
    let shared = app.shared.clone();
    let Ok(state) = shared.lock() else { return Footer::default() };
    let Some(job) = &state.job else { return Footer::default() };
    let (running, details, restarted) = (job.running, job.show_details, job.restarted);
    let cancelling = job.cancel.load(std::sync::atomic::Ordering::Relaxed);
    let outcomes = job.outcomes.clone();
    let good = !outcomes.is_empty() && outcomes.iter().all(|item| item.ok);
    let cancelled = outcomes.iter().any(|item| item.code == exit::CANCELLED);
    let title = match (running, good) {
        (true, _) => job.texts.running,
        (false, true) => job.texts.done,
        _ if cancelled => "Setup was cancelled",
        _ => job.texts.failed,
    };
    let (step, part, percent) = (job.step.clone(), job.part.clone(), job.percent);
    let log: Vec<(Level, String)> = if details {
        job.events.iter().map(|event| (event.level, event.text.clone())).collect()
    } else {
        Vec::new()
    };
    drop(state);
    heading(ui, &palette, title, if running { &part } else { "" });
    if running {
        ui.label(if cancelling { "Stopping and putting everything back..." } else { &step });
        ui.add_space(4.0);
        let shown = if app.settings.reduce_motion {
            percent
        } else {
            ctx.animate_value_with_time(egui::Id::unique("job-progress"), percent, 0.3)
        };
        theme::progress_bar(ui, &palette, Some(shown));
        ctx.request_repaint_after(std::time::Duration::from_millis(120));
    } else {
        ScrollArea::vertical()
            .id_salt("results")
            .auto_shrink([false, true])
            .max_height(if details { 130.0 } else { ui.available_height() - 56.0 })
            .show(ui, |ui| {
                for outcome in &outcomes {
                    message(
                        ui,
                        &palette,
                        if outcome.ok {
                            Icon::Done
                        } else if cancelled {
                            Icon::Info
                        } else {
                            Icon::Failed
                        },
                        &outcome.message,
                    );
                    for note in &outcome.notes {
                        message(ui, &palette, Icon::Info, note);
                    }
                    ui.add_space(6.0);
                }
            });
        let ids: Vec<String> = outcomes
            .iter()
            .filter(|item| item.ok && item.code == exit::OK)
            .filter_map(|item| item.installation_id.clone())
            .collect();
        let stale = if app.restart || restarted { Vec::new() } else { stale_clients(detection, &ids) };
        if !stale.is_empty() {
            let names = stale.iter().map(|client| client.name.as_str()).collect::<Vec<_>>().join(", ");
            message(
                ui,
                &palette,
                Icon::Info,
                &format!("{names} is still running with the old build. The change shows after a restart."),
            );
            if ui.horizontal(|ui| button(ui, &palette, "Restart now", false, true).clicked()).inner {
                app.restart_clients(&ctx, stale);
            }
        } else if restarted {
            message(ui, &palette, Icon::Info, "The app is restarting.");
        }
    }
    if details {
        ui.add_space(8.0);
        let height = ui.available_height() - 12.0;
        egui::Frame::new()
            .fill(palette.field)
            .stroke(egui::Stroke::new(1.0, palette.line))
            .corner_radius(4)
            .inner_margin(8)
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.spacing_mut().item_spacing.y = 2.0;
                ScrollArea::vertical()
                    .id_salt("log")
                    .max_height(height.max(80.0))
                    .auto_shrink([false, false])
                    .stick_to_bottom(true)
                    .show(ui, |ui| {
                        for (level, text) in &log[log.len().saturating_sub(500)..] {
                            let color = match level {
                                Level::Error => palette.bad,
                                Level::Warn => palette.warn,
                                Level::Output => palette.secondary,
                                _ => palette.text,
                            };
                            ui.add(egui::Label::new(egui::RichText::new(text).monospace().color(color)).wrap());
                        }
                    });
            });
    }
    if running {
        Footer {
            cancel: Some(("Cancel".into(), !cancelling)),
            ..Default::default()
        }
    } else {
        Footer {
            back: true,
            primary: Some(("Finish".into(), true)),
            cancel: None,
        }
    }
}

pub fn setting(ui: &mut Ui, label: &str, content: impl FnOnce(&mut Ui)) {
    ui.horizontal(|ui| {
        let (rect, _) = ui.allocate_exact_size(egui::vec2(190.0, 32.0), egui::Sense::hover());
        ui.painter().text(
            rect.left_center(),
            egui::Align2::LEFT_CENTER,
            label,
            egui::FontId::proportional(14.0),
            ui.visuals().text_color(),
        );
        content(ui);
    });
}

fn open_folder(folder: PathBuf) {
    let _ = std::fs::create_dir_all(&folder);
    crate::platform::open_in_explorer(&folder);
}

fn settings(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(ui, &palette, "Settings", "");
    let before = app.settings.clone();
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        setting(ui, "Color mode", |ui| {
            let modes = [("system", "Use the Windows setting"), ("light", "Light"), ("dark", "Dark")];
            let current = modes.iter().find(|(id, _)| *id == app.settings.theme).map_or(modes[0].1, |(_, label)| label);
            egui::ComboBox::from_id_salt("mode")
                .icon(theme::combo_icon)
                .width(210.0)
                .selected_text(current)
                .show_ui(ui, |ui| {
                    for (id, label) in modes {
                        if ui.selectable_label(app.settings.theme == id, label).clicked() {
                            app.settings.theme = id.into();
                        }
                    }
                });
        });
        setting(ui, "Animations", |ui| {
            if option(ui, &palette, Mark::Check(!app.settings.reduce_motion), true, "Show animations") {
                app.settings.reduce_motion = !app.settings.reduce_motion;
            }
        });
        setting(ui, "Backups per installation", |ui| {
            ui.add(egui::DragValue::new(&mut app.settings.keep_backups).range(1..=30));
        });
        setting(ui, "Folders", |ui| {
            if ui.link("Backups").clicked() {
                open_folder(crate::configuration::backup_root());
            }
            ui.add_space(8.0);
            if ui.link("Log files").clicked() {
                open_folder(crate::logging::log_folder());
            }
        });
        setting(ui, "Setup version", |ui| {
            let newer = app
                .latest_version()
                .is_some_and(|latest| matches!(compare(Some(crate::VERSION), &latest), Comparison::Newer));
            ui.label(crate::VERSION);
            if newer {
                ui.add_space(8.0);
                if ui.link("Update Setup").clicked() {
                    ask_self_update(app, Page::Settings);
                }
            }
        });
        let tool = |item: &Option<crate::detection::tools::Tool>| {
            item.as_ref()
                .map_or("not found".to_string(), |tool| format!("{}{}", tool.version, if tool.managed { " (private)" } else { "" }))
        };
        setting(ui, "Build tools", |ui| {
            ui.label(format!(
                "Node.js {}, pnpm {}, Git {}",
                tool(&detection.tools.node),
                tool(&detection.tools.pnpm),
                tool(&detection.tools.git)
            ));
        });
    });
    if before.theme != app.settings.theme || before.reduce_motion != app.settings.reduce_motion || before.keep_backups != app.settings.keep_backups {
        app.save_settings();
    }
    Footer { back: true, ..Default::default() }
}

fn about(app: &App, ui: &mut Ui) -> Footer {
    start_header(app, ui);
    let repo = definitions::get().plugin.repo.as_str();
    for text in [
        "Installs, updates, repairs and removes the MultiMessageCopy plugin for Vencord, Equicord, Vesktop and Equibop.",
        "By Eiris, Nexus Realm. Published under the Apache License 2.0. Built with egui.",
        "This is an unofficial project. It is not connected to Discord, Vencord or Equicord. Discord Phoenix is not supported and is never changed.",
        "Setup collects no data. It connects to GitHub, and to nodejs.org and npmjs.org for what a build needs. Privacy & data on the first page shows the details.",
        "The program is not signed yet. Compare its checksum with SHA256SUMS.txt in the release if you want to be sure.",
    ] {
        ui.add(egui::Label::new(text).wrap());
        ui.add_space(6.0);
    }
    ui.horizontal(|ui| {
        for (label, link) in [("Website and source code", repo.to_string()), ("Report a problem", format!("{repo}/issues"))] {
            if ui.link(label).clicked() {
                crate::platform::open_url(&link);
            }
            ui.add_space(8.0);
        }
    });
    Footer { back: true, ..Default::default() }
}

pub fn act(app: &mut App, ctx: &egui::Context, detection: Option<&Detection>, running: Option<bool>, click: Click) {
    match running {
        Some(true) => return app.cancel_job(),
        Some(false) => {
            if click == Click::Primary {
                ctx.send_viewport_cmd(ViewportCommand::Close);
            } else if let Ok(mut state) = app.shared.lock() {
                state.job = None;
            }
            for candidate in &mut app.candidates {
                candidate.selected = false;
            }
            app.confirm = None;
            return app.go(Page::Home);
        }
        None => {}
    }
    match (click, app.page) {
        (Click::Cancel, _) => ctx.send_viewport_cmd(ViewportCommand::Close),
        (Click::Back, Page::Folders) => app.go(Page::Targets),
        (Click::Back, Page::Setup) => app.go(if skips_folders(app) { Page::Targets } else { Page::Folders }),
        (Click::Back, Page::Privacy) => app.go(app.privacy.back),
        (Click::Back, Page::Ready) => {
            let back = app.confirm.take().map_or(Page::Home, |confirm| confirm.back);
            app.go(back);
        }
        (Click::Back, _) => app.go(Page::Home),
        (Click::Primary, Page::Targets) => app.go(if skips_folders(app) { Page::Setup } else { Page::Folders }),
        (Click::Primary, Page::Ready) => {
            if let Some(confirm) = app.confirm.take() {
                app.start(ctx, confirm.texts, confirm.action);
            }
        }
        (Click::Primary, page) => {
            let Some(detection) = detection else { return };
            let chosen = |ids: &std::collections::BTreeSet<String>| -> Vec<Installation> { installed(detection).into_iter().filter(|item| ids.contains(&item.id)).collect() };
            match page {
                Page::Folders if needs_setup(app, detection) => app.go(Page::Setup),
                Page::Folders | Page::Setup => ask_install(app, detection),
                Page::Updates => {
                    let list = chosen(&app.selected_updates);
                    ask(app, detection, Operation::Update, &list, page);
                }
                Page::Uninstall => {
                    let list = chosen(&app.selected_uninstall);
                    ask(app, detection, Operation::Uninstall, &list, page);
                }
                Page::Maintain => {
                    let Some(item) = app.maintain.as_ref().and_then(|id| detection.find(id)).cloned() else {
                        return;
                    };
                    if app.maintain_operation == Operation::Verify {
                        let outcome = crate::verification::report(detection, &item);
                        app.notice = Some((outcome.message, outcome.ok));
                    } else {
                        ask(app, detection, app.maintain_operation, &[item], page);
                    }
                }
                _ => {}
            }
        }
    }
}
