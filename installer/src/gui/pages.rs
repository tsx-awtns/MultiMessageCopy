// Nexus Realm
// File: gui/pages.rs
// Purpose: The pages of the installation manager: Welcome, Installation, Updates, Maintenance, Uninstall, Settings and About.

use super::theme::{self, bold, button, card, checkbox_mark, chip, group_title};
use super::{Action, App, Candidate, Confirm, Page, SourceChoice};
use crate::definitions;
use crate::detection::{Detection, Installation};
use crate::engine::{NewTarget, Operation};
use crate::logging::Level;
use crate::update::{Comparison, compare};
use eframe::egui::{self, Color32, Margin, RichText, ScrollArea, Ui};
use std::path::{Path, PathBuf};

const GOOD: u8 = 1;
const WARN: u8 = 2;
const PLAIN: u8 = 0;

fn chip_color(app: &App, kind: u8) -> Color32 {
    match kind {
        GOOD => app.palette.good,
        WARN => app.palette.warn,
        _ => app.palette.accent_text,
    }
}

fn body(ui: &mut Ui, reserve: f32, content: impl FnOnce(&mut Ui)) {
    let height = (ui.available_height() - reserve).max(80.0);
    ScrollArea::vertical().max_height(height).auto_shrink([false, false]).show(ui, |ui| {
        egui::Frame::new()
            .inner_margin(Margin {
                left: 32,
                right: 32,
                top: 6,
                bottom: 12,
            })
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                content(ui);
            });
    });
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

pub fn candidates(detection: &Detection, previous: &[Candidate]) -> Vec<Candidate> {
    let mut list = Vec::new();
    for client in detection.clients.iter().filter(|client| client.app.is_none()) {
        let loaded = source_for_client(detection, client.loads.as_deref());
        let source = loaded.as_ref().and_then(|root| detection.sources.iter().find(|item| &item.root == root));
        let mod_id = source.map_or("vencord".to_string(), |item| item.mod_id.clone());
        let mut chips = Vec::new();
        if client.running {
            chips.push(("running".into(), GOOD));
        }
        if !client.is_classic {
            chips.push(("Phoenix, not supported".into(), WARN));
        } else if client.has_phoenix {
            chips.push(("Phoenix stays untouched".into(), PLAIN));
        }
        list.push(Candidate {
            key: format!("desktop-{}", client.key),
            group: "Discord desktop",
            target: "desktop".into(),
            app: None,
            mods: if source.is_some() {
                vec![mod_id.clone()]
            } else {
                vec!["vencord".into(), "equicord".into()]
            },
            client: Some(client.key.clone()),
            title: format!("{}{}", client.name, source.map_or(String::new(), |item| format!(" · {}", item.label))),
            meta: match (&client.loads, client.version.as_deref()) {
                (Some(path), _) => format!("loads {}", path.display()),
                (None, Some(version)) => format!("version {version} · no client mod yet"),
                _ => client.base.display().to_string(),
            },
            chips,
            selected: false,
            source: loaded.clone().map_or_else(|| default_source(detection, &mod_id), SourceChoice::Existing),
            installed: source.filter(|item| item.has_plugin).and_then(|item| item.plugin_version.clone()),
            mod_id,
        });
    }
    for client in detection.clients.iter().filter(|client| client.app.is_some()) {
        let app = client.app.clone().unwrap_or_default();
        let Some(definition) = definitions::get().find_app(&app) else { continue };
        let loaded = client
            .loads
            .as_ref()
            .and_then(|loads| detection.sources.iter().find(|source| crate::platform::same_path(&source.dist(), loads)))
            .map(|source| source.root.clone());
        let source = loaded.as_ref().and_then(|root| detection.sources.iter().find(|item| &item.root == root));
        let mut chips = Vec::new();
        if client.portable {
            chips.push(("portable".into(), PLAIN));
        }
        if client.running {
            chips.push(("running".into(), GOOD));
        }
        list.push(Candidate {
            key: format!("app-{}", client.key),
            group: "Alternative clients",
            target: "app".into(),
            app: Some(app),
            mod_id: definition.mod_id.clone(),
            mods: vec![definition.mod_id.clone()],
            client: Some(client.key.clone()),
            title: format!(
                "{} · {}",
                client.name,
                definitions::get().find_mod(&definition.mod_id).map_or("", |item| item.label.as_str())
            ),
            meta: client
                .loads
                .as_ref()
                .map_or(format!("data {}", client.base.display()), |path| format!("loads {}", path.display())),
            chips,
            selected: false,
            source: loaded.clone().map_or_else(|| default_source(detection, &definition.mod_id), SourceChoice::Existing),
            installed: source.filter(|item| item.has_plugin).and_then(|item| item.plugin_version.clone()),
        });
    }
    for definition in &definitions::get().mods {
        let existing = detection.installations.iter().find(|item| item.target == "web" && item.source.mod_id == definition.id);
        list.push(Candidate {
            key: format!("web-{}", definition.id),
            group: "Browser",
            target: "web".into(),
            app: None,
            mod_id: definition.id.clone(),
            mods: vec![definition.id.clone()],
            client: None,
            title: format!("{} Web", definition.label),
            meta: "Chrome, Edge, Brave, Opera, Vivaldi, Firefox Developer Edition, userscripts".into(),
            chips: if detection.browsers.is_empty() {
                Vec::new()
            } else {
                vec![(detection.browsers.iter().map(|item| item.name.as_str()).collect::<Vec<_>>().join(", "), PLAIN)]
            },
            selected: false,
            source: existing.map_or_else(|| default_source(detection, &definition.id), |item| SourceChoice::Existing(item.source.root.clone())),
            installed: existing.and_then(|item| item.source.plugin_version.clone()),
        });
    }
    for candidate in &mut list {
        if let Some(old) = previous.iter().find(|item| item.key == candidate.key) {
            candidate.selected = old.selected;
            if candidate.mods.contains(&old.mod_id) {
                candidate.mod_id = old.mod_id.clone();
                candidate.source = old.source.clone();
            }
        }
    }
    list
}

pub fn confirm_for(operation: Operation, installations: &[Installation], close_clients: bool, restart: bool) -> Confirm {
    let mut lines: Vec<String> = installations.iter().map(|item| format!("{}  ·  {}", item.label, item.source.root.display())).collect();
    match operation {
        Operation::Uninstall => {
            lines.push("Only the MultiMessageCopy folder is removed, after a backup. Your settings, other plugins, the clients and the client mods stay.".into());
            for item in installations.iter().filter(|item| !item.shared_with.is_empty()) {
                lines.push(format!(
                    "{} shares its folder with {}, so it loses the plugin too.",
                    item.label,
                    item.shared_with.join(", ")
                ));
            }
        }
        Operation::Rollback => lines.push("The newest backup with another version is put back and built.".into()),
        Operation::Repair => lines.push("The installed version is downloaded again, checked, built and connected.".into()),
        _ => lines.push("The newest release is downloaded, checked against its checksum and built. A failed build is rolled back.".into()),
    }
    if close_clients {
        lines.push("Clients may be closed to connect them.".into());
    }
    if restart {
        lines.push("Clients that load these folders are restarted afterwards.".into());
    }
    Confirm {
        title: format!(
            "{} {} installation{}?",
            operation.label(),
            installations.len(),
            if installations.len() == 1 { "" } else { "s" }
        ),
        lines,
        button: operation.label().into(),
        danger: operation == Operation::Uninstall,
        action: Action::Run(operation, installations.iter().map(|item| (item.id.clone(), item.label.clone())).collect()),
    }
}

pub fn loading(app: &App, ui: &mut Ui) {
    app.frame_header(
        ui,
        "Looking for your installations",
        "Discord, Vesktop, Equibop, source folders and tools. This takes a moment.",
    );
    ui.add_space(30.0);
    ui.vertical_centered(|ui| ui.spinner());
}

fn tools_line(detection: &Detection) -> String {
    let tool = |name: &str, item: &Option<crate::detection::tools::Tool>| format!("{name} {}", item.as_ref().map_or("missing".to_string(), |tool| tool.version.clone()));
    [
        tool("Node.js", &detection.tools.node),
        tool("pnpm", &detection.tools.pnpm),
        tool("Git", &detection.tools.git),
    ]
    .join("  ·  ")
}

fn notice(app: &mut App, ui: &mut Ui) {
    if let Some((text, good)) = app.notice.clone() {
        theme::card(&app.palette, false).show(ui, |ui| {
            ui.horizontal(|ui| {
                ui.label(RichText::new(text).color(if good { app.palette.good } else { app.palette.warn }));
                if ui.small_button("Dismiss").clicked() {
                    app.notice = None;
                }
            });
        });
        ui.add_space(6.0);
    }
}

fn summary_of(installed: &[&Installation]) -> String {
    let mut labels: Vec<(String, usize)> = Vec::new();
    for item in installed {
        match labels.iter_mut().find(|(label, _)| *label == item.label) {
            Some((_, count)) => *count += 1,
            None => labels.push((item.label.clone(), 1)),
        }
    }
    labels
        .into_iter()
        .map(|(label, count)| if count > 1 { format!("{label} ×{count}") } else { label })
        .collect::<Vec<_>>()
        .join(", ")
}

pub fn welcome(app: &mut App, ui: &mut Ui, ctx: &egui::Context, detection: &Detection) {
    let palette = app.palette;
    let installed: Vec<&Installation> = detection.installations.iter().filter(|item| item.source.has_plugin).collect();
    let updates = app.update_count(Some(detection));
    app.frame_header(
        ui,
        if installed.is_empty() { "Welcome" } else { "Welcome back" },
        "Copy and export Discord messages, managed in one place.",
    );
    body(ui, 64.0, |ui| {
        notice(app, ui);
        egui::Frame::new()
            .fill(theme::blend(palette.surface, palette.accent, 0.12))
            .stroke(egui::Stroke::new(1.0, palette.line))
            .corner_radius(14)
            .inner_margin(Margin::same(24))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                let headline = match installed.len() {
                    0 => "No installation yet".to_string(),
                    1 => "1 installation found".to_string(),
                    count => format!("{count} installations found"),
                };
                ui.label(bold(headline, 24.0));
                let summary = if installed.is_empty() {
                    "Pick where MultiMessageCopy should go: the Discord app, Vesktop, Equibop or the browser.".to_string()
                } else {
                    summary_of(&installed)
                };
                ui.label(RichText::new(summary).color(palette.muted));
                ui.add_space(12.0);
                ui.horizontal(|ui| {
                    if updates > 0 && button(ui, &palette, &format!("Update {updates}"), true, true).clicked() {
                        app.go(Page::Updates);
                    }
                    if button(ui, &palette, if installed.is_empty() { "Start installing" } else { "Add a target" }, updates == 0, true).clicked() {
                        app.go(Page::Installation);
                    }
                    if !installed.is_empty() && button(ui, &palette, "Maintenance", false, true).clicked() {
                        app.go(Page::Maintenance);
                    }
                });
            });
        ui.add_space(12.0);
        ui.columns(3, |columns| {
            let tiles = [
                (
                    "6".to_string(),
                    "Supported targets",
                    "Discord with Vencord or Equicord, Vesktop, Equibop, and both mods in the browser.",
                ),
                (
                    detection.clients.len().to_string(),
                    "Clients found",
                    "Discord Stable, PTB and Canary, Vesktop and Equibop, portable ones included.",
                ),
                (
                    "0".to_string(),
                    "Changes without your yes",
                    "Everything shows what it touches first. Backups are kept, failed builds roll back.",
                ),
            ];
            for (column, (number, title, text)) in columns.iter_mut().zip(tiles) {
                card(&palette, false).show(column, |ui| {
                    ui.set_width(ui.available_width());
                    ui.with_layout(egui::Layout::top_down(egui::Align::Min), |ui| {
                        ui.label(bold(number, 26.0).color(palette.accent_text));
                        ui.label(bold(title, 15.0));
                        ui.label(RichText::new(text).size(12.5).color(palette.muted));
                    });
                });
            }
        });
        ui.add_space(8.0);
        if let Some(Err(error)) = app.shared.lock().ok().and_then(|state| state.latest.clone()) {
            ui.label(RichText::new(format!("The newest release could not be read: {error}")).size(12.5).color(palette.warn));
        }
    });
    super::bar(&palette, ui, |ui| {
        ui.label(RichText::new(tools_line(detection)).size(12.5).color(palette.muted));
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if button(ui, &palette, "Search again", false, true).clicked() {
                app.refresh(ctx);
            }
        });
    });
}

fn source_label(choice: &SourceChoice, mod_id: &str) -> String {
    let label = definitions::get().find_mod(mod_id).map_or("", |item| item.label.as_str());
    match choice {
        SourceChoice::Existing(path) => path.display().to_string(),
        SourceChoice::Download(parent) => format!("Download {label} into {}", parent.display()),
    }
}

pub fn installation(app: &mut App, ui: &mut Ui, ctx: &egui::Context, detection: &Detection) {
    let palette = app.palette;
    let latest = app.latest_version();
    app.frame_header(
        ui,
        "Choose where to install",
        "Pick one or more targets. Each one is installed, updated and removed on its own.",
    );
    let mut add_folder = false;
    body(ui, 64.0, |ui| {
        notice(app, ui);
        let mut group = "";
        let count = app.candidates.len();
        for index in 0..count {
            let candidate = app.candidates[index].clone();
            if candidate.group != group {
                group = candidate.group;
                group_title(ui, &palette, group);
            }
            let mut selected = candidate.selected;
            let mut chosen_mod = candidate.mod_id.clone();
            let mut chosen_source = candidate.source.clone();
            card(&palette, selected).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    checkbox_mark(ui, &palette, &mut selected, &candidate.title);
                    ui.vertical(|ui| {
                        ui.horizontal(|ui| {
                            ui.label(bold(&candidate.title, 14.5));
                            for (text, kind) in &candidate.chips {
                                chip(ui, text, chip_color(app, *kind));
                            }
                        });
                        ui.label(RichText::new(&candidate.meta).monospace().size(11.5).color(palette.muted));
                    });
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        let text = match (&candidate.installed, &latest) {
                            (Some(version), Some(latest)) if matches!(compare(Some(version), latest), Comparison::Newer) => format!("MMC {version} → {latest}"),
                            (Some(version), _) => format!("MMC {version}"),
                            (None, _) => "not installed".into(),
                        };
                        ui.label(RichText::new(text).size(12.5).color(palette.muted));
                    });
                });
                if selected {
                    ui.add_space(6.0);
                    ui.horizontal(|ui| {
                        ui.add_space(32.0);
                        if candidate.mods.len() > 1 {
                            for mod_id in &candidate.mods {
                                let label = definitions::get().find_mod(mod_id).map_or("", |item| item.label.as_str());
                                if ui.selectable_label(&chosen_mod == mod_id, label).clicked() && &chosen_mod != mod_id {
                                    chosen_mod = mod_id.clone();
                                    chosen_source = default_source(detection, mod_id);
                                }
                            }
                            ui.separator();
                        }
                        egui::ComboBox::from_id_salt(("source", &candidate.key))
                            .width(ui.available_width().min(460.0))
                            .selected_text(source_label(&chosen_source, &chosen_mod))
                            .show_ui(ui, |ui| {
                                for source in detection.sources.iter().filter(|item| item.mod_id == chosen_mod) {
                                    let usable = source.problem.is_none() && !source.plugin_is_git && !source.plugin_is_link;
                                    let text = format!(
                                        "{}  ({} {}{})",
                                        source.root.display(),
                                        source.label,
                                        source.mod_version,
                                        if usable { "" } else { ", cannot be used" }
                                    );
                                    let current = matches!(&chosen_source, SourceChoice::Existing(path) if path == &source.root);
                                    if ui.add_enabled(usable, egui::Button::selectable(current, text)).clicked() {
                                        chosen_source = SourceChoice::Existing(source.root.clone());
                                    }
                                }
                                if ui
                                    .selectable_label(
                                        matches!(chosen_source, SourceChoice::Download(_)),
                                        format!("Download a new {}…", definitions::get().find_mod(&chosen_mod).map_or("", |item| item.label.as_str())),
                                    )
                                    .clicked()
                                    && let Some(folder) = rfd::FileDialog::new()
                                        .set_title("Folder to download the client mod into")
                                        .set_directory(crate::platform::home())
                                        .pick_folder()
                                {
                                    chosen_source = SourceChoice::Download(folder);
                                }
                            });
                    });
                    let shared: Vec<String> = match &chosen_source {
                        SourceChoice::Existing(root) => detection
                            .installations
                            .iter()
                            .filter(|item| crate::platform::same_path(&item.source.root, root) && !(item.target == candidate.target && item.app == candidate.app))
                            .map(|item| item.label.clone())
                            .collect(),
                        SourceChoice::Download(_) => Vec::new(),
                    };
                    if !shared.is_empty() {
                        ui.horizontal(|ui| {
                            ui.add_space(32.0);
                            ui.label(
                                RichText::new(format!("Also used by {}. Changing the plugin here changes it there too.", shared.join(", ")))
                                    .size(12.5)
                                    .color(palette.warn),
                            );
                        });
                    }
                }
            });
            let entry = &mut app.candidates[index];
            entry.selected = selected;
            entry.mod_id = chosen_mod;
            entry.source = chosen_source;
            ui.add_space(4.0);
        }
        ui.add_space(6.0);
        ui.horizontal(|ui| {
            ui.checkbox(&mut app.close_clients, "Close running clients to connect them");
            ui.checkbox(&mut app.restart, "Restart them afterwards");
        });
        if ui.link("My source folder is somewhere else…").clicked() {
            add_folder = true;
        }
    });
    if add_folder && let Some(folder) = rfd::FileDialog::new().set_title("Choose a Vencord or Equicord source folder").pick_folder() {
        if crate::detection::sources::read_source(&folder).is_some() {
            app.extra_folders.push(folder);
            app.refresh(ctx);
        } else {
            app.notice = Some(("That is not a Vencord or Equicord source folder. It needs package.json and src.".into(), false));
        }
    }
    let selected: Vec<Candidate> = app.candidates.iter().filter(|item| item.selected).cloned().collect();
    super::bar(&palette, ui, |ui| {
        ui.label(
            RichText::new(format!("{} selected{}", selected.len(), if app.close_clients { " · clients may be closed" } else { "" }))
                .size(12.5)
                .color(palette.muted),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            let label = latest.as_ref().map_or("Install".to_string(), |version| format!("Install {version}"));
            if button(ui, &palette, &label, true, !selected.is_empty() && latest.is_some()).clicked() {
                let requests: Vec<NewTarget> = selected
                    .iter()
                    .map(|item| NewTarget {
                        target: item.target.clone(),
                        app: item.app.clone(),
                        mod_id: item.mod_id.clone(),
                        source: match &item.source {
                            SourceChoice::Existing(path) => Some(path.clone()),
                            SourceChoice::Download(_) => None,
                        },
                        new_source_parent: match &item.source {
                            SourceChoice::Download(path) => Some(path.clone()),
                            SourceChoice::Existing(_) => None,
                        },
                        client: item.client.clone(),
                    })
                    .collect();
                let mut lines: Vec<String> = selected
                    .iter()
                    .map(|item| format!("{}  ·  {}", item.title, source_label(&item.source, &item.mod_id)))
                    .collect();
                lines.push("The release is checked against its checksum, the plugin and the build are backed up, and a failed build is rolled back.".into());
                if app.close_clients {
                    lines.push("Running clients are closed to connect them.".into());
                }
                app.confirm = Some(Confirm {
                    title: format!("Install MultiMessageCopy for {} target{}?", requests.len(), if requests.len() == 1 { "" } else { "s" }),
                    lines,
                    button: "Install".into(),
                    danger: false,
                    action: Action::Install(requests),
                });
            }
        });
    });
}

fn installation_row(app: &App, ui: &mut Ui, item: &Installation, selected: Option<&mut bool>, right: impl FnOnce(&mut Ui)) {
    let palette = app.palette;
    let is_selected = selected.as_ref().is_some_and(|value| **value);
    card(&palette, is_selected).show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.horizontal(|ui| {
            if let Some(selected) = selected {
                checkbox_mark(ui, &palette, selected, &item.label);
            }
            ui.vertical(|ui| {
                ui.horizontal(|ui| {
                    ui.label(bold(&item.label, 14.5));
                    if item.running {
                        chip(ui, "running", palette.good);
                    }
                    if !item.shared_with.is_empty() {
                        chip(ui, "shared folder", palette.warn);
                    }
                    if item.source.is_git {
                        chip(ui, "Git", palette.accent_text);
                    }
                });
                ui.label(
                    RichText::new(format!("{}  ·  {}", item.id, item.source.root.display()))
                        .monospace()
                        .size(11.5)
                        .color(palette.muted),
                );
                for issue in item.issues.iter().filter(|issue| !issue.contains("not installed")) {
                    ui.label(RichText::new(issue).size(12.0).color(palette.warn));
                }
            });
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), right);
        });
    });
    ui.add_space(4.0);
}

pub fn updates(app: &mut App, ui: &mut Ui, ctx: &egui::Context, detection: &Detection) {
    let palette = app.palette;
    let latest = app.latest_version();
    app.frame_header(
        ui,
        "Updates",
        &latest
            .as_ref()
            .map_or("Reading the newest release…".to_string(), |version| format!("The newest release is {version}.")),
    );
    let installed: Vec<Installation> = detection.installations.iter().filter(|item| item.source.has_plugin).cloned().collect();
    body(ui, 64.0, |ui| {
        if installed.is_empty() {
            ui.label(RichText::new("Nothing is installed yet.").color(palette.muted));
        }
        for item in &installed {
            let state = latest.as_deref().map(|latest| compare(item.source.plugin_version.as_deref(), latest));
            let mut selected = app.selected_updates.contains(&item.id);
            let can = matches!(state, Some(Comparison::Newer));
            installation_row(app, ui, item, if can { Some(&mut selected) } else { None }, |ui| {
                let version = item.source.plugin_version.as_deref().unwrap_or("?");
                let text = match (&state, &latest) {
                    (Some(Comparison::Newer), Some(latest)) => format!("{version} → {latest}"),
                    (Some(Comparison::Same), _) => format!("{version} · up to date"),
                    (Some(Comparison::Older), _) => format!("{version} · newer than the release"),
                    _ => version.to_string(),
                };
                ui.label(RichText::new(text).size(12.5).color(if can { palette.accent_text } else { palette.muted }));
            });
            if can && selected {
                app.selected_updates.insert(item.id.clone())
            } else {
                app.selected_updates.remove(&item.id)
            };
        }
        ui.add_space(6.0);
        ui.checkbox(&mut app.restart, "Restart the clients afterwards");
    });
    let chosen: Vec<Installation> = installed.iter().filter(|item| app.selected_updates.contains(&item.id)).cloned().collect();
    super::bar(&palette, ui, |ui| {
        if button(ui, &palette, "Check again", false, true).clicked() {
            app.fetch_latest(ctx);
            app.refresh(ctx);
        }
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if button(ui, &palette, &format!("Update {}", chosen.len()), true, !chosen.is_empty()).clicked() {
                app.confirm = Some(confirm_for(Operation::Update, &chosen, app.close_clients, app.restart));
            }
        });
    });
}

pub fn maintenance(app: &mut App, ui: &mut Ui, ctx: &egui::Context, detection: &Detection) {
    let palette = app.palette;
    app.frame_header(ui, "Maintenance", "Check, repair or roll back one installation at a time.");
    let installed: Vec<Installation> = detection.installations.iter().filter(|item| item.source.has_plugin).cloned().collect();
    let mut request: Option<(Operation, Installation)> = None;
    body(ui, 64.0, |ui| {
        notice(app, ui);
        if installed.is_empty() {
            ui.label(RichText::new("Nothing is installed yet.").color(palette.muted));
        }
        for item in &installed {
            let backups = crate::rollback::available(item)
                .into_iter()
                .filter(|(_, version)| version.is_some() && version != &item.source.plugin_version)
                .count();
            installation_row(app, ui, item, None, |ui| {
                if button(ui, &palette, "Open folder", false, true).clicked() {
                    crate::platform::open_in_explorer(&item.source.plugin);
                }
                if button(ui, &palette, "Roll back", false, backups > 0)
                    .on_hover_text(format!("{backups} backup(s) with another version"))
                    .clicked()
                {
                    request = Some((Operation::Rollback, item.clone()));
                }
                if button(ui, &palette, "Repair", false, true).clicked() {
                    request = Some((Operation::Repair, item.clone()));
                }
                if button(ui, &palette, "Verify", false, true).clicked() {
                    request = Some((Operation::Verify, item.clone()));
                }
            });
        }
    });
    if let Some((operation, item)) = request {
        if operation == Operation::Verify {
            let outcome = crate::verification::report(detection, &item);
            app.notice = Some((outcome.message, outcome.ok));
        } else {
            app.confirm = Some(confirm_for(operation, &[item], app.close_clients, app.restart));
        }
    }
    super::bar(&palette, ui, |ui| {
        ui.checkbox(&mut app.close_clients, "Close clients to reconnect them");
        ui.checkbox(&mut app.restart, "Restart afterwards");
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if button(ui, &palette, "Search again", false, true).clicked() {
                app.refresh(ctx);
            }
        });
    });
}

pub fn uninstall(app: &mut App, ui: &mut Ui, _ctx: &egui::Context, detection: &Detection) {
    let palette = app.palette;
    app.frame_header(
        ui,
        "Uninstall",
        "Removes MultiMessageCopy only. Clients, client mods, other plugins and your settings stay.",
    );
    let installed: Vec<Installation> = detection.installations.iter().filter(|item| item.source.has_plugin).cloned().collect();
    body(ui, 64.0, |ui| {
        if installed.is_empty() {
            ui.label(RichText::new("Nothing is installed.").color(palette.muted));
        }
        for item in &installed {
            let mut selected = app.selected_uninstall.contains(&item.id);
            installation_row(app, ui, item, Some(&mut selected), |ui| {
                ui.label(RichText::new(item.source.plugin_version.clone().unwrap_or_default()).size(12.5).color(palette.muted));
            });
            if selected {
                app.selected_uninstall.insert(item.id.clone())
            } else {
                app.selected_uninstall.remove(&item.id)
            };
        }
        ui.add_space(6.0);
        ui.checkbox(&mut app.restart, "Restart the clients afterwards");
    });
    let chosen: Vec<Installation> = installed.iter().filter(|item| app.selected_uninstall.contains(&item.id)).cloned().collect();
    super::bar(&palette, ui, |ui| {
        ui.label(
            RichText::new("A backup is made first. If the build fails, the plugin is put back.")
                .size(12.5)
                .color(palette.muted),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if button(ui, &palette, &format!("Uninstall {}", chosen.len()), true, !chosen.is_empty()).clicked() {
                app.confirm = Some(confirm_for(Operation::Uninstall, &chosen, app.close_clients, app.restart));
            }
        });
    });
}

pub fn settings(app: &mut App, ui: &mut Ui, ctx: &egui::Context, detection: &Detection) {
    let palette = app.palette;
    app.frame_header(ui, "Settings", "How the installation manager looks and what it keeps.");
    let latest = app.latest_version();
    let mut changed = false;
    body(ui, 64.0, |ui| {
        card(&palette, false).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(bold("Appearance", 15.0));
            ui.horizontal(|ui| {
                for (value, label) in [("dark", "Dark"), ("light", "Light")] {
                    if ui.selectable_label(app.settings.theme == value, label).clicked() && app.settings.theme != value {
                        app.settings.theme = value.into();
                        changed = true;
                    }
                }
            });
            changed |= ui.checkbox(&mut app.settings.reduce_motion, "Reduce motion").changed();
        });
        ui.add_space(6.0);
        card(&palette, false).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(bold("Backups", 15.0));
            changed |= ui
                .add(egui::Slider::new(&mut app.settings.keep_backups, 1..=30).text("backups kept per installation"))
                .changed();
            ui.horizontal(|ui| {
                if button(ui, &palette, "Open backups", false, true).clicked() {
                    let folder = crate::configuration::backup_root();
                    let _ = std::fs::create_dir_all(&folder);
                    crate::platform::open_in_explorer(&folder);
                }
                if button(ui, &palette, "Open logs", false, true).clicked() {
                    let folder = crate::logging::log_folder();
                    let _ = std::fs::create_dir_all(&folder);
                    crate::platform::open_in_explorer(&folder);
                }
            });
        });
        ui.add_space(6.0);
        card(&palette, false).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(bold("Installation manager", 15.0));
            ui.label(
                RichText::new(format!(
                    "This is version {}. It is kept at {} so the plugin can start it after your yes.",
                    crate::VERSION,
                    crate::configuration::installed_setup().display()
                ))
                .size(12.5)
                .color(palette.muted),
            );
            let newer = latest.as_deref().is_some_and(|latest| matches!(compare(Some(crate::VERSION), latest), Comparison::Newer));
            if button(ui, &palette, if newer { "Update the installation manager" } else { "Up to date" }, newer, newer).clicked() {
                app.confirm = Some(Confirm {
                    title: "Update the installation manager?".into(),
                    lines: vec![format!(
                        "Version {} is downloaded from GitHub and checked against its checksum.",
                        latest.clone().unwrap_or_default()
                    )],
                    button: "Update".into(),
                    danger: false,
                    action: Action::SelfUpdate,
                });
            }
        });
        ui.add_space(6.0);
        card(&palette, false).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(bold("Source folders", 15.0));
            for source in &detection.sources {
                ui.label(
                    RichText::new(format!("{} {}  ·  {}", source.label, source.mod_version, source.root.display()))
                        .monospace()
                        .size(11.5)
                        .color(palette.muted),
                );
            }
            if button(ui, &palette, "Add a folder…", false, true).clicked()
                && let Some(folder) = rfd::FileDialog::new().set_title("Choose a Vencord or Equicord source folder").pick_folder()
            {
                app.extra_folders.push(folder);
                app.refresh(ctx);
            }
        });
    });
    if changed {
        let dark = app.settings.theme != "light";
        app.palette = if dark { theme::DARK } else { theme::LIGHT };
        theme::apply(ctx, &app.palette, dark);
        app.save_settings();
    }
    super::bar(&palette, ui, |ui| {
        ui.label(
            RichText::new(format!("Settings: {}", crate::configuration::settings_file().display()))
                .size(12.0)
                .color(palette.faint),
        );
    });
}

pub fn about(app: &mut App, ui: &mut Ui) {
    let palette = app.palette;
    app.frame_header(ui, "About", "MultiMessageCopy Setup");
    body(ui, 64.0, |ui| {
        card(&palette, false).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.horizontal(|ui| {
                theme::logo(ui, 52.0, &palette);
                ui.vertical(|ui| {
                    ui.label(bold(format!("MultiMessageCopy Setup {}", crate::VERSION), 18.0));
                    ui.label(RichText::new("by Eiris · Nexus Realm · Apache-2.0").color(palette.muted));
                });
            });
            ui.add_space(8.0);
            ui.label("Installs, updates, repairs and removes the MultiMessageCopy userplugin for Vencord, Equicord, Vesktop and Equibop, in the Discord app and in the browser.");
            ui.label(
                RichText::new("MultiMessageCopy is not made by Discord, Vencord or Equicord. Discord Phoenix is not supported and never changed.")
                    .size(12.5)
                    .color(palette.muted),
            );
            ui.add_space(8.0);
            if ui.link(definitions::get().plugin.repo.as_str()).clicked() {
                crate::platform::open_url(&definitions::get().plugin.repo);
            }
            ui.label(RichText::new("Built with egui and eframe (MIT or Apache-2.0).").size(12.0).color(palette.faint));
            ui.label(
                RichText::new("This program is not code-signed yet, so Windows SmartScreen may warn the first time. Check the SHA-256 checksum in SHA256SUMS.txt of the release.")
                    .size(12.0)
                    .color(palette.faint),
            );
        });
    });
    super::bar(&palette, ui, |ui| {
        ui.label(RichText::new("No telemetry. No account data is read.").size(12.5).color(palette.muted));
    });
}

pub fn job_view(app: &mut App, ui: &mut Ui, ctx: &egui::Context) {
    let palette = app.palette;
    let Ok(mut state) = app.shared.lock() else { return };
    let Some(job) = state.job.as_mut() else { return };
    let target = job.percent;
    let shown = if app.settings.reduce_motion {
        target
    } else {
        ctx.animate_value_with_time(egui::Id::unique("job-progress"), target, 0.35)
    };
    let running = job.running;
    let title = job.title.clone();
    let part = job.part.clone();
    let step = job.step.clone();
    let steps: Vec<String> = job.events.iter().filter(|event| event.level == Level::Step).map(|event| event.text.clone()).collect();
    let outcomes = job.outcomes.clone();
    let show_details = job.show_details;
    let visible: Vec<(Level, String)> = job
        .events
        .iter()
        .filter(|event| show_details || event.level != Level::Output)
        .map(|event| (event.level, event.text.clone()))
        .collect();
    let log: Vec<(Level, String)> = visible[visible.len().saturating_sub(400)..].to_vec();
    drop(state);
    egui::Frame::new()
        .inner_margin(Margin {
            left: 32,
            right: 32,
            top: 26,
            bottom: 8,
        })
        .show(ui, |ui| {
            ui.label(bold(&title, 22.0));
            ui.label(
                RichText::new(if running { format!("{part} · {step}") } else { "Finished".into() })
                    .size(13.5)
                    .color(palette.muted),
            );
        });
    let mut close = false;
    let mut cancel = false;
    let mut toggle = false;
    body(ui, 64.0, |ui| {
        theme::progress_bar(ui, &palette, shown);
        ui.add_space(10.0);
        for (index, name) in steps.iter().enumerate().rev().take(6).collect::<Vec<_>>().into_iter().rev() {
            let current = running && index + 1 == steps.len();
            card(&palette, current).inner_margin(Margin::symmetric(14, 8)).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    if current {
                        ui.spinner();
                    } else {
                        ui.label(RichText::new("✓").color(palette.good));
                    }
                    ui.label(name);
                });
            });
        }
        for outcome in &outcomes {
            ui.add_space(6.0);
            card(&palette, false).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.label(RichText::new(&outcome.message).color(if outcome.ok { palette.good } else { palette.bad }).strong());
                for note in &outcome.notes {
                    ui.label(RichText::new(note).size(12.5).color(palette.muted));
                }
            });
        }
        ui.add_space(8.0);
        egui::Frame::new()
            .fill(palette.log)
            .stroke(egui::Stroke::new(1.0, palette.line))
            .corner_radius(10)
            .inner_margin(Margin::same(10))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ScrollArea::vertical().id_salt("job-log").max_height(220.0).stick_to_bottom(true).show(ui, |ui| {
                    for (level, text) in &log {
                        let color = match level {
                            Level::Ok => palette.good,
                            Level::Warn => palette.warn,
                            Level::Error => palette.bad,
                            Level::Command => palette.accent_text,
                            _ => palette.faint,
                        };
                        ui.label(RichText::new(text).monospace().size(11.5).color(color));
                    }
                });
            });
    });
    super::bar(&palette, ui, |ui| {
        ui.label(
            RichText::new("If anything fails, the previous version comes back on its own.")
                .size(12.5)
                .color(palette.muted),
        );
        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
            if running {
                if button(ui, &palette, "Cancel", false, true).clicked() {
                    cancel = true;
                }
            } else if button(ui, &palette, "Close", true, true).clicked() {
                close = true;
            }
            if button(ui, &palette, if show_details { "Hide details" } else { "Show details" }, false, true).clicked() {
                toggle = true;
            }
        });
    });
    if let Ok(mut state) = app.shared.lock() {
        if close {
            state.job = None;
        } else if let Some(job) = state.job.as_mut() {
            if cancel {
                job.cancel.store(true, std::sync::atomic::Ordering::Relaxed);
            }
            if toggle {
                job.show_details = !job.show_details;
            }
        }
    }
    if running {
        ctx.request_repaint_after(std::time::Duration::from_millis(120));
    }
}

pub fn confirm_dialog(app: &mut App, ctx: &egui::Context) {
    let Some(confirm) = &app.confirm else { return };
    let palette = app.palette;
    let mut decision: Option<bool> = None;
    egui::Modal::new(egui::Id::unique("confirm"))
        .frame(
            egui::Frame::new()
                .fill(palette.surface)
                .stroke(egui::Stroke::new(1.0, palette.line))
                .corner_radius(14)
                .inner_margin(Margin::same(22)),
        )
        .show(ctx, |ui| {
            ui.set_max_width(520.0);
            ui.label(bold(&confirm.title, 18.0));
            ui.add_space(6.0);
            for line in &confirm.lines {
                ui.label(RichText::new(line).size(13.0).color(palette.muted));
            }
            ui.add_space(12.0);
            ui.horizontal(|ui| {
                if button(ui, &palette, "Cancel", false, true).clicked() || ui.input(|input| input.key_pressed(egui::Key::Escape)) {
                    decision = Some(false);
                }
                let response = egui::Button::new(bold(&confirm.button, 14.0).color(palette.on_accent))
                    .fill(if confirm.danger { palette.bad } else { palette.accent })
                    .corner_radius(9)
                    .min_size(egui::vec2(0.0, 34.0));
                if ui.add(response).clicked() {
                    decision = Some(true);
                }
            });
        });
    match decision {
        Some(true) => {
            let confirm = app.confirm.take().expect("confirm exists");
            app.start(ctx, confirm.title.trim_end_matches('?').to_string(), confirm.action);
        }
        Some(false) => app.confirm = None,
        None => {}
    }
}
