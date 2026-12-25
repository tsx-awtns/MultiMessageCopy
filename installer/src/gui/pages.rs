// Nexus Realm
// File: gui/pages.rs
// Purpose: The steps of the setup window: start, targets, folders, updates, repair, uninstall, summary, progress, settings and about.

use super::theme::{self, Icon, Mark, Palette, Row, button, caption, command, list_box, list_frame, list_group, list_row, message, option, status_row, strong};
use super::{Action, App, Candidate, Click, Confirm, Footer, Page, SourceChoice, Task, Texts};
use crate::definitions;
use crate::detection::clients::Client;
use crate::detection::tools::Need;
use crate::detection::{Detection, Installation};
use crate::engine::{NewTarget, Operation, Outcome, exit};
use crate::environment::{Lack, Reason, lacking};
use crate::language::{self, label, tf, tr};
use crate::logging::{Event, Level};
use crate::update::check::{self, Item, Kind, State};
use crate::update::{Comparison, compare};
use eframe::egui::{self, ScrollArea, Ui, ViewportCommand};
use std::path::{Path, PathBuf};

fn texts(operation: Operation) -> Texts {
    match operation {
        Operation::Install => Texts {
            ready: tr("Ready to install"),
            running: tr("Installing MultiMessageCopy"),
            done: tr("MultiMessageCopy is installed"),
            failed: tr("MultiMessageCopy was not installed"),
            button: tr("Install"),
        },
        Operation::Update => Texts {
            ready: tr("Ready to update"),
            running: tr("Updating MultiMessageCopy"),
            done: tr("MultiMessageCopy is up to date"),
            failed: tr("The update did not finish"),
            button: tr("Update"),
        },
        Operation::Repair | Operation::Verify => Texts {
            ready: tr("Ready to repair"),
            running: tr("Repairing MultiMessageCopy"),
            done: tr("MultiMessageCopy was repaired"),
            failed: tr("The repair did not finish"),
            button: tr("Repair"),
        },
        Operation::Rollback => Texts {
            ready: tr("Ready to go back"),
            running: tr("Going back to the earlier version"),
            done: tr("The earlier version is back"),
            failed: tr("The version was not changed"),
            button: tr("Go back"),
        },
        Operation::Uninstall => Texts {
            ready: tr("Ready to uninstall"),
            running: tr("Removing MultiMessageCopy"),
            done: tr("MultiMessageCopy was removed"),
            failed: tr("MultiMessageCopy was not removed"),
            button: tr("Uninstall"),
        },
        Operation::UpdateMod => Texts {
            ready: tr("Ready to update the client mod"),
            running: tr("Updating the client mod"),
            done: tr("The client mod is up to date"),
            failed: tr("The client mod was not updated"),
            button: tr("Update"),
        },
        Operation::UpdateTools => Texts {
            ready: tr("Ready to update"),
            running: tr("Updating the build tools"),
            done: tr("The build tools are up to date"),
            failed: tr("The update did not finish"),
            button: tr("Update"),
        },
    }
}

fn self_update_texts() -> Texts {
    Texts {
        ready: tr("Ready to update Setup"),
        running: tr("Updating Setup"),
        done: tr("Setup is up to date"),
        failed: tr("Setup was not updated"),
        button: tr("Update"),
    }
}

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

fn unused(detection: &Detection) -> usize {
    let counts = |used: bool| detection.installations.iter().filter(|item| item.source.has_plugin && item.is_used() == used).count();
    if counts(true) > 0 { counts(false) } else { 0 }
}

fn hides_unused(app: &App, detection: &Detection) -> bool {
    app.settings.hide_unused && unused(detection) > 0
}

fn installed(app: &App, detection: &Detection) -> Vec<Installation> {
    let hide = hides_unused(app, detection);
    detection
        .installations
        .iter()
        .filter(|item| item.source.has_plugin && (item.is_used() || !hide))
        .cloned()
        .collect()
}

fn unused_link(app: &mut App, ui: &mut Ui, detection: &Detection) {
    let count = unused(detection);
    if count == 0 {
        return;
    }
    let text = if app.settings.hide_unused {
        tf("Show unused installations ({0})", &[&count.to_string()])
    } else {
        tf("Hide unused installations ({0})", &[&count.to_string()])
    };
    if ui.link(text).clicked() {
        app.settings.hide_unused = !app.settings.hide_unused;
        app.save_settings();
    }
}

fn unused_height(detection: &Detection) -> f32 {
    if unused(detection) > 0 { 24.0 } else { 0.0 }
}

fn place(item: &Installation) -> String {
    let folder = item.source.root.display();
    if item.is_used() {
        folder.to_string()
    } else {
        format!("{} - {folder}", tr("Not used by any app"))
    }
}

fn version(item: &Installation) -> &str {
    item.source.plugin_version.as_deref().unwrap_or("unknown")
}

fn cancel() -> Option<(String, bool)> {
    Some((tr("Cancel").into(), true))
}

pub fn notice(app: &App, ui: &mut Ui) {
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
        .map(|lack| {
            tf(
                "{0} {1} from {2} ({3} MB)",
                &[&lack.tool.label, &lack.tool.version, &lack.tool.site, &lack.megabytes().to_string()],
            )
        })
        .collect();
    let joined = names.into_iter().reduce(|all, name| tf("{0} and {1}", &[&all, &name]))?;
    Some(tf("Download {0} as private copies for the build. Windows is not changed", &[&joined]))
}

fn lack_text(lack: &Lack) -> String {
    let template = match lack.reason {
        Reason::Missing => tr("{0} is missing"),
        Reason::TooOld => tr("{0} is too old"),
        Reason::Damaged => tr("{0} is not working"),
    };
    tf(template, &[&lack.tool.label])
}

fn lack_sentence(lack: &Lack) -> &'static str {
    match lack.reason {
        Reason::Missing => tr("It is missing."),
        Reason::TooOld => tr("It is too old."),
        Reason::Damaged => tr("It is not working."),
    }
}

fn shared_labels(clients: &[String]) -> String {
    clients.iter().map(|name| label(name)).collect::<Vec<_>>().join(", ")
}

fn shown_event(event: &Event) -> String {
    match event.level {
        Level::Command | Level::Output => event.text.clone(),
        _ => language::message(&event.text),
    }
}

fn replaced_mod(item: &Candidate) -> Option<String> {
    let loaded = item.loaded_mod.as_deref().filter(|loaded| *loaded != item.mod_id)?;
    Some(definitions::get().find_mod(loaded).map_or(tr("another client mod").into(), |found| found.label.clone()))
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
        _ if !usable => tr("Runs as Discord Phoenix, which is not supported").to_string(),
        Some(source) => format!("{}, {}", source.label, source.root.display()),
        None if client.app.is_none() && client.loads.is_some() => tf(
            tr("Uses {0}, installed without a source folder"),
            &[client
                .loaded_mod
                .as_deref()
                .map(mod_label)
                .filter(|label| !label.is_empty())
                .unwrap_or(tr("another client mod"))],
        ),
        None if client.portable => tf(
            "Portable, {0}",
            &[&client.program.as_deref().and_then(Path::parent).unwrap_or(&client.base).display().to_string()],
        ),
        None => client
            .version
            .as_ref()
            .map_or_else(|| client.base.display().to_string(), |version| tf("Version {0}", &[version])),
    };
    Some(Candidate {
        key: client.key.clone(),
        group: if client.app.is_some() { tr("Vesktop and Equibop") } else { "Discord" },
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
            group: tr("Browser"),
            target: "web".into(),
            app: None,
            mod_id: definition.id.clone(),
            mods: vec![definition.id.clone()],
            loaded_mod: None,
            first_setup: first_setup(detection, std::slice::from_ref(&definition.id)),
            client: None,
            title: label(&format!("Browser with {}", definition.label)),
            detail: if browsers.is_empty() {
                tr("You load the extension once yourself").into()
            } else {
                format!("{}: {browsers}", tr("You load the extension once yourself"))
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

fn chosen_tools(app: &App) -> Vec<String> {
    let tools = &definitions::get().tools.items;
    tools.iter().map(|tool| tool.id.clone()).filter(|id| app.chosen.contains(&check::tool_key(id))).collect()
}

fn takes_mod(app: &App, root: &Path) -> bool {
    app.chosen.contains(&check::mod_key(root))
}

fn chosen_steps(app: &App, roots: &[&Path]) -> Vec<String> {
    let mut steps: Vec<String> = chosen_tools(app)
        .iter()
        .map(|id| definitions::get().find_tool(id))
        .map(|tool| tf("Update the private copy of {0} to {1}", &[&tool.label, &tool.version]))
        .collect();
    for item in app
        .items()
        .unwrap_or_default()
        .iter()
        .filter(|item| item.kind == Kind::Mod && app.chosen.contains(&item.key))
    {
        if item.folders.iter().any(|folder| roots.contains(&folder.as_path())) {
            steps.push(tf("Update {0} first. Your settings, other plugins and own files stay", &[&item.label]));
        }
    }
    steps
}

fn ask_updates(app: &mut App, detection: &Detection) {
    let list = installed(app, detection);
    let mut tasks: Vec<Task> = Vec::new();
    for (operation, wanted) in [(Operation::Update, true), (Operation::UpdateMod, false)] {
        for item in &list {
            let plugin = app.chosen.contains(&check::plugin_key(&item.id));
            let update_mod = takes_mod(app, &item.source.root);
            if plugin == wanted && (plugin || update_mod) {
                tasks.push(task(operation, item, update_mod));
            }
        }
    }
    let roots: Vec<&Path> = list
        .iter()
        .filter(|item| tasks.iter().any(|task| task.id == item.id))
        .map(|item| item.source.root.as_path())
        .collect();
    let mut steps: Vec<String> = tool_step(&missing_tools(
        detection,
        list.iter().filter(|item| roots.contains(&item.source.root.as_path())).map(|item| Need::of(&item.source)),
    ))
    .into_iter()
    .collect();
    steps.extend(chosen_steps(app, &roots));
    let operation = tasks.first().map_or(Operation::UpdateTools, |task| task.operation);
    match operation {
        Operation::Update => {
            steps.push(tf("Download version {0} from GitHub and check it", &[&app.latest_version().unwrap_or_default()]));
            steps.push(tr("Back up the plugin, replace its files and build").into());
        }
        Operation::UpdateMod => steps.push(tr("Build it with MultiMessageCopy. If that fails, everything is put back").into()),
        _ => {}
    }
    let mut items: Vec<(String, String)> = Vec::new();
    for item in list.iter().filter(|item| tasks.iter().any(|task| task.id == item.id)) {
        items.push((label(&item.label), item.source.root.display().to_string()));
    }
    if tasks.is_empty() {
        items.push((tr("Build tools").into(), crate::detection::tools::managed_folder().display().to_string()));
        tasks.push(Task {
            operation,
            id: String::new(),
            label: tr("Build tools").into(),
            update_mod: false,
            force: false,
        });
    }
    let names = running_names(list.iter().filter(|item| tasks.iter().any(|task| task.id == item.id)));
    if app.restart && !names.is_empty() {
        steps.push(tf("Restart {0}", &[&names.join(", ")]));
    }
    app.confirm = Some(Confirm {
        texts: texts(operation),
        items,
        steps,
        back: Page::Updates,
        action: Action::Run(tasks, chosen_tools(app)),
    });
    app.go(Page::Ready);
}

fn task(operation: Operation, item: &Installation, update_mod: bool) -> Task {
    Task {
        operation,
        id: item.id.clone(),
        label: item.label.clone(),
        update_mod,
        force: false,
    }
}

fn running_names<'a>(installations: impl Iterator<Item = &'a Installation>) -> Vec<String> {
    let mut names: Vec<String> = Vec::new();
    for name in installations.filter(|item| item.running).flat_map(|item| &item.client_names) {
        if !names.contains(name) {
            names.push(name.clone());
        }
    }
    names
}

pub fn ask(app: &mut App, detection: &Detection, operation: Operation, installations: &[Installation], back: Page) {
    let latest = app.latest_version();
    let missing = missing_tools(detection, installations.iter().map(|item| Need::of(&item.source)));
    let mut steps: Vec<String> = tool_step(&missing).into_iter().collect();
    let extras = matches!(operation, Operation::Update | Operation::Repair);
    if extras {
        steps.extend(chosen_steps(app, &installations.iter().map(|item| item.source.root.as_path()).collect::<Vec<_>>()));
    }
    match operation {
        Operation::Uninstall => {
            steps.push(tr("Back up the plugin and remove only its own folder").into());
            steps.push(tr("Build the client mod again without it").into());
            for item in installations.iter().filter(|item| !item.shared_with.is_empty()) {
                steps.push(tf("Also remove it for {0}, which uses the same folder", &[&shared_labels(&item.shared_with)]));
            }
        }
        Operation::Rollback => {
            steps.push(tr("Back up the version you have now").into());
            steps.push(tr("Put the newest backup with another version back and build it").into());
        }
        Operation::UpdateMod => {
            steps.push(tr("Get the newest version from GitHub and keep the files you changed").into());
            steps.push(tr("Build it with MultiMessageCopy. If that fails, everything is put back").into());
        }
        Operation::Repair => {
            steps.push(tr("Download the installed version again and check it").into());
            steps.push(tr("Back up the plugin, replace its files and build").into());
        }
        _ => {
            steps.push(tf("Download version {0} from GitHub and check it", &[latest.as_deref().unwrap_or("")]));
            steps.push(tr("Back up the plugin, replace its files and build").into());
        }
    }
    let names = running_names(installations.iter());
    if app.restart && !names.is_empty() {
        steps.push(tf("Restart {0}", &[&names.join(", ")]));
    }
    app.confirm = Some(Confirm {
        texts: texts(operation),
        items: installations.iter().map(|item| (label(&item.label), item.source.root.display().to_string())).collect(),
        steps,
        back,
        action: Action::Run(
            installations
                .iter()
                .map(|item| Task {
                    force: operation == Operation::Update,
                    ..task(operation, item, extras && takes_mod(app, &item.source.root))
                })
                .collect(),
            if extras { chosen_tools(app) } else { Vec::new() },
        ),
    });
    app.go(Page::Ready);
}

pub fn ask_self_update(app: &mut App, back: Page) {
    app.confirm = Some(Confirm {
        texts: self_update_texts(),
        items: vec![("MultiMessageCopy Setup".into(), crate::configuration::installed_setup().display().to_string())],
        steps: vec![tr("Download the newest Setup from GitHub, check it and replace this copy").into()],
        back,
        action: Action::SelfUpdate,
    });
    app.go(Page::Ready);
}

fn ask_install(app: &mut App, detection: &Detection, back: Page) {
    let chosen: Vec<Candidate> = app.candidates.iter().filter(|item| item.selected).cloned().collect();
    let mut steps: Vec<String> = tool_step(&missing_tools(detection, chosen_needs(app, detection))).into_iter().collect();
    for item in &chosen {
        if let SourceChoice::Download(parent) = &item.source {
            let step = tf(
                "Download the source code of {0} from GitHub into {1}",
                &[mod_label(&item.mod_id), &parent.display().to_string()],
            );
            let shared = chosen.iter().take_while(|other| other.key != item.key).any(|other| {
                other.target == item.target && other.app == item.app && other.mod_id == item.mod_id && matches!(&other.source, SourceChoice::Download(path) if path == parent)
            });
            if !shared {
                steps.push(step);
            }
        }
    }
    let roots: Vec<&Path> = chosen
        .iter()
        .filter_map(|item| match &item.source {
            SourceChoice::Existing(root) => Some(root.as_path()),
            SourceChoice::Download(_) => None,
        })
        .collect();
    steps.extend(chosen_steps(app, &roots));
    steps.push(tf("Download MultiMessageCopy {0} from GitHub and check it", &[&app.latest_version().unwrap_or_default()]));
    steps.push(tr("Load the packages the build needs from npmjs.org, copy the plugin and build. If that fails, everything is put back").into());
    for item in &chosen {
        if let Some(other) = replaced_mod(item) {
            steps.push(tf("Replace {0} with {1} in {2}. Its settings stay", &[&other, mod_label(&item.mod_id), &item.title]));
        }
    }
    if chosen.iter().any(|item| item.target != "web") {
        steps.push(if app.close_clients {
            tr("Close the app if needed and connect it").into()
        } else {
            tr("Connect the app if it is not running").into()
        });
    }
    if chosen.iter().any(|item| item.target == "web") {
        steps.push(tr("Show how to load the extension in your browser").into());
    }
    if app.restart {
        steps.push(tr("Restart the app").into());
    }
    app.confirm = Some(Confirm {
        texts: texts(Operation::Install),
        items: chosen.iter().map(|item| (item.title.clone(), source_label(&item.source, &item.mod_id))).collect(),
        steps,
        back,
        action: Action::Install(
            chosen
                .iter()
                .map(|item| {
                    let (source, new_source_parent) = match &item.source {
                        SourceChoice::Existing(path) => (Some(path.clone()), None),
                        SourceChoice::Download(path) => (None, Some(path.clone())),
                    };
                    let update_mod = source.as_deref().is_some_and(|root| takes_mod(app, root));
                    let request = NewTarget {
                        target: item.target.clone(),
                        app: item.app.clone(),
                        mod_id: item.mod_id.clone(),
                        source,
                        new_source_parent,
                        client: item.client.clone(),
                    };
                    (request, update_mod)
                })
                .collect(),
            chosen_tools(app),
        ),
    });
    app.go(Page::Ready);
}

pub fn loading(app: &App, ui: &mut Ui) -> Footer {
    start_header(app, ui);
    ui.add_space(12.0);
    ui.label(tr("Looking for Discord, Vesktop, Equibop and your folders..."));
    ui.add_space(4.0);
    theme::progress_bar(ui, &app.palette, None);
    Footer {
        cancel: Some((tr("Close").into(), true)),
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
            ui.label(caption(&app.palette, tf("Version {0}", &[crate::VERSION])));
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
        Page::Offers => offers(app, ui, detection),
        Page::Maintain => maintain(app, ui, detection),
        Page::Uninstall => uninstall(app, ui, detection),
        Page::Ready => ready(app, ui),
        Page::Settings => settings(app, ui, detection),
        Page::About => about(app, ui),
        Page::Privacy => super::privacy::page(app, ui),
        Page::Recovery => super::care::recovery(app, ui),
        Page::Diagnosis => super::care::diagnosis(app, ui),
        Page::Browser => super::browser::page(app, ui, detection),
    }
}

fn count_labels(items: &[Installation]) -> String {
    let mut labels: Vec<(String, usize)> = Vec::new();
    for item in items {
        let shown = label(&item.label);
        match labels.iter_mut().find(|(label, _)| *label == shown) {
            Some((_, count)) => *count += 1,
            None => labels.push((shown, 1)),
        }
    }
    labels
        .into_iter()
        .map(|(label, count)| if count > 1 { tf("{0} ({1} folders)", &[&label, &count.to_string()]) } else { label })
        .collect::<Vec<_>>()
        .join(", ")
}

fn home(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    start_header(app, ui);
    let present = installed(app, detection);
    let found = used_items(app, detection).map(|items| {
        let unknown = items.iter().any(|item| item.kind == Kind::Mod && item.state == State::Unknown);
        let newer = items.into_iter().filter(|item| {
            let kept = item.state == State::Blocked && item.available.is_some();
            kept || [State::Available, State::Manual].contains(&item.state)
        });
        (newer.collect::<Vec<_>>(), unknown)
    });
    let latest = app.shared.lock().ok().and_then(|state| state.latest.clone());
    let newest = app.latest_version();
    if present.is_empty() {
        ui.add(egui::Label::new(tr("Setup adds MultiMessageCopy to Discord, Vesktop, Equibop or your browser.")).wrap());
    } else {
        ui.add(egui::Label::new(tf("Installed for {0}.", &[&count_labels(&present)])).wrap());
    }
    if let Some(Err(error)) = &latest {
        message(
            ui,
            &palette,
            Icon::Warning,
            &if error.starts_with("GitHub did not answer") {
                format!("{} {}", tr("GitHub could not be reached, so nothing can be downloaded."), language::message(error))
            } else {
                language::message(error)
            },
        );
    }
    let missing = missing_tools(detection, std::iter::once(Need::general()));
    if !missing.is_empty() {
        let names: Vec<String> = missing.iter().map(lack_text).collect();
        message(ui, &palette, Icon::Info, &tf("{0}. Setup can add what it needs, after you agree.", &[&names.join(", ")]));
    }
    notice(app, ui);
    ui.add_space(8.0);
    ui.spacing_mut().item_spacing.y = 2.0;
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        let has = !present.is_empty();
        let interrupted = app.shared.lock().is_ok_and(|state| !state.cases.is_empty());
        if interrupted
            && command(
                ui,
                &palette,
                Icon::Warning,
                tr("An earlier change was interrupted"),
                tr("See what happened and decide. Nothing is changed until then"),
                true,
            )
            .clicked()
        {
            app.go(Page::Recovery);
        }
        let open: Vec<String> = super::browser::unfinished(detection).iter().map(|item| item.id.clone()).collect();
        let step = open.first().and_then(|id| detection.find(id)?.web.as_ref()?.next_step());
        if let Some(step) = step
            && command(ui, &palette, Icon::Info, tr("Browser setup"), tr(step), true).clicked()
        {
            super::browser::open(app, detection, open, Vec::new(), Page::Home);
        }
        let (title, detail) = if has {
            (tr("Install for another app"), tr("Add the plugin to one more app or browser"))
        } else {
            (tr("Install"), tr("Choose where you want to use the plugin"))
        };
        if command(ui, &palette, Icon::Install, title, detail, true).clicked() {
            app.go(Page::Targets);
        }
        let detail = match (&newest, &found) {
            _ if !has => tr("Nothing is installed yet").to_string(),
            (_, Some((found, true))) if found.is_empty() => tr("Could not be checked").into(),
            (Some(version), Some((found, _))) if found.is_empty() => tf("You have the newest version, {0}", &[version]),
            (Some(version), Some((found, _))) if found.iter().all(|item| item.kind == Kind::Plugin) => tf("Version {0} is available", &[version]),
            (_, Some((found, _))) if !found.is_empty() => tf("Updates found: {0}", &[&update_names(found)]),
            (_, Some(_)) => tr("Could not be checked").into(),
            _ => tr("Looking for the newest version").into(),
        };
        if command(ui, &palette, Icon::Update, tr("Update"), &detail, has && found.is_some()).clicked() {
            let plugins = found.iter().flat_map(|(found, _)| found).filter(|item| item.kind == Kind::Plugin);
            app.chosen = plugins.map(|item| item.key.clone()).collect();
            app.go(Page::Updates);
        }
        if command(
            ui,
            &palette,
            Icon::Repair,
            tr("Repair or go back"),
            tr("Check the files, install them again or return to an earlier version"),
            has,
        )
        .clicked()
        {
            app.go(Page::Maintain);
        }
        if command(ui, &palette, Icon::Uninstall, tr("Uninstall"), tr("Remove the plugin. Your settings stay"), has).clicked() {
            app.selected_uninstall.clear();
            app.go(Page::Uninstall);
        }
    });
    Footer {
        cancel: Some((tr("Close").into(), true)),
        ..Default::default()
    }
}

fn targets(app: &mut App, ui: &mut Ui) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        tr("Where do you want to use it?"),
        tr("You can choose more than one. Each is updated and removed on its own."),
    );
    let none = !app.candidates.iter().any(|item| item.target != "web");
    if none {
        message(
            ui,
            &palette,
            Icon::Info,
            tr("No Discord app was found. Install Discord, Vesktop or Equibop first, or use the plugin in your browser."),
        );
        if ui.link(tr("Look again")).clicked() {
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
            let state = candidate
                .installed
                .as_ref()
                .map_or(tr("Not installed").to_string(), |version| tf("{0} installed", &[version]));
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
    if ui.link(tr("Vesktop or Equibop is not in the list")).clicked()
        && let Some(folder) = rfd::FileDialog::new().set_title(tr("Choose the folder with Vesktop.exe or Equibop.exe")).pick_folder()
    {
        if definitions::get().apps.iter().any(|item| folder.join(format!("{}.exe", item.label)).is_file()) {
            app.notice = None;
            app.extra_folders.push(folder);
            app.refresh(&ui.ctx().clone());
        } else {
            app.notice = Some((tr("There is no Vesktop.exe or Equibop.exe in this folder.").into(), false));
        }
    }
    notice(app, ui);
    Footer {
        back: true,
        primary: Some((tr("Next").into(), app.candidates.iter().any(|item| item.selected))),
        cancel: cancel(),
    }
}

fn source_label(choice: &SourceChoice, mod_id: &str) -> String {
    match choice {
        SourceChoice::Existing(path) => path.display().to_string(),
        SourceChoice::Download(parent) => tf("New {0} folder in {1}", &[mod_label(mod_id), &parent.display().to_string()]),
    }
}

fn folder_problem(detection: &Detection, choice: &SourceChoice) -> Option<&'static str> {
    let SourceChoice::Existing(root) = choice else { return None };
    let source = detection.sources.iter().find(|item| &item.root == root)?;
    if source.plugin_is_git {
        Some(tr("The plugin in this folder is a Git repository. Setup leaves it alone, so choose another folder."))
    } else if source.plugin_is_link {
        Some(tr("The plugin in this folder is a link. Setup leaves it alone, so choose another folder."))
    } else if source.problem.is_some() {
        Some(tr("Setup cannot use this folder. Choose another one."))
    } else {
        None
    }
}

fn folders(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        tr("Which folder should be used?"),
        tr("The plugin is built into a Vencord or Equicord source folder. Setup can download one for you."),
    );
    let mut blocked = false;
    ScrollArea::vertical().auto_shrink([false, false]).max_height(ui.available_height() - 76.0).show(ui, |ui| {
        blocked = folder_choices(app, ui, detection);
    });
    app_options(app, ui);
    Footer {
        back: true,
        primary: Some((tr("Next").into(), !blocked && app.latest_version().is_some())),
        cancel: cancel(),
    }
}

fn first_steps(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    let first = skips_folders(app);
    heading(
        ui,
        &palette,
        tr("Set up what is missing"),
        tr("MultiMessageCopy is built into Vencord or Equicord. Setup adds what is needed, only for itself."),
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
                        &format!(
                            "{} {}",
                            lack_sentence(lack),
                            tf("Setup downloads a private copy of {0} from {1}", &[&tool.version, &tool.site])
                        ),
                        &format!("{} MB", lack.megabytes()),
                    ),
                    None => status_row(
                        ui,
                        &palette,
                        Icon::Done,
                        &tool.label,
                        &found.as_ref().map_or(String::new(), |found| {
                            tf(if found.managed { tr("Version {0}, private copy of Setup") } else { tr("Version {0}") }, &[&found.version])
                        }),
                        tr("Ready"),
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
                            &tf("{0} source code", &[label]),
                            &tf("From GitHub into {0}", &[&parent.display().to_string()]),
                            "",
                        );
                    }
                }
            }
            status_row(
                ui,
                &palette,
                Icon::Install,
                tr("Build packages"),
                tr("pnpm, if yours does not fit, and what the source code asks for, from npmjs.org"),
                "",
            );
        });
    });
    app_options(app, ui);
    Footer {
        back: true,
        primary: Some((tr("Next").into(), !blocked && app.latest_version().is_some())),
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
                    &tf("{0} uses {1} now. {2} replaces it there.", &[&candidate.title, &other, mod_label(&candidate.mod_id)]),
                );
            }
            ui.horizontal(|ui| {
                let width = ui.available_width() - theme::button_width(ui, tr("Browse...")) - 10.0;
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
                if button(ui, &palette, tr("Browse..."), false, true).clicked()
                    && let Some(folder) = rfd::FileDialog::new().set_title(tr("Choose a folder")).pick_folder()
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
                let shared: Vec<String> = detection
                    .installations
                    .iter()
                    .filter(|item| item.source.has_plugin && crate::platform::same_path(&item.source.root, root))
                    .filter(|item| !(item.target == candidate.target && item.app == candidate.app))
                    .map(|item| label(&item.label))
                    .collect();
                if !shared.is_empty() {
                    message(
                        ui,
                        &palette,
                        Icon::Info,
                        &tf("{0} uses this folder too, so the plugin changes there as well.", &[&shared.join(", ")]),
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
        if option(ui, &palette, Mark::Check(app.close_clients), true, tr("Close the app if it has to be connected")) {
            app.close_clients = !app.close_clients;
        }
        if option(ui, &palette, Mark::Check(app.restart), true, tr("Restart the app when Setup is done")) {
            app.restart = !app.restart;
        }
    }
}

pub fn available(items: &[Item]) -> Vec<String> {
    items.iter().filter(|item| item.state == State::Available).map(|item| item.key.clone()).collect()
}

fn update_names(items: &[Item]) -> String {
    let mut names: Vec<&str> = Vec::new();
    for item in items {
        let name = if item.kind == Kind::Plugin { "MultiMessageCopy" } else { item.label.as_str() };
        if !names.contains(&name) {
            names.push(name);
        }
    }
    names.join(", ")
}

fn item_detail(item: &Item) -> String {
    let folder = item.folders.first().filter(|_| item.kind != Kind::Tool).map(|folder| folder.display().to_string());
    let reason = item.reason.as_deref().map(language::message);
    let version = item.installed.as_ref().and_then(|version| match (item.state, item.kind) {
        (State::Available, Kind::Tool) => Some(tf("Version {0}, private copy of Setup", &[version])),
        (State::Available, _) => None,
        _ => Some(tf("Version {0}", &[version])),
    });
    let mut parts: Vec<String> = Vec::new();
    match reason {
        Some(reason) => parts.push(reason),
        None => parts.extend(version),
    }
    if !item.used {
        parts.insert(0, tr("Not used by any app").into());
    }
    parts.extend(folder);
    parts.join(" - ")
}

fn item_versions(item: &Item) -> String {
    match (item.state, &item.installed, &item.available) {
        (State::Newest, ..) => tr("Newest version").into(),
        (State::Unknown, ..) | (State::Blocked, _, None) => tr("Could not be checked").into(),
        (_, Some(installed), Some(available)) => format!("{installed} \u{2192} {available}"),
        (_, _, available) => available.clone().unwrap_or_default(),
    }
}

fn item_rows(app: &mut App, ui: &mut Ui, items: &[Item], height: f32) {
    let palette = app.palette;
    list_box(ui, &palette, height, |ui| {
        for (kind, group) in [
            (Kind::Plugin, "MultiMessageCopy"),
            (Kind::Mod, "Vencord, Equicord"),
            (Kind::Tool, tr("Build tools")),
            (Kind::App, tr("Vesktop and Equibop")),
        ] {
            let mut rows = items.iter().filter(|item| item.kind == kind).peekable();
            if rows.peek().is_some() {
                list_group(ui, &palette, group);
            }
            for item in rows {
                let title = label(&item.label);
                let (detail, right) = (item_detail(item), item_versions(item));
                if item.state != State::Available {
                    let icon = match item.state {
                        State::Newest => Icon::Done,
                        State::Blocked => Icon::Warning,
                        _ => Icon::Info,
                    };
                    status_row(ui, &palette, icon, &title, &detail, &right);
                    continue;
                }
                let on = app.chosen.contains(&item.key);
                let row = Row {
                    mark: Mark::Check(on),
                    enabled: true,
                    title: &title,
                    detail: &detail,
                    right: &right,
                };
                if list_row(ui, &palette, &row) {
                    if on {
                        app.chosen.remove(&item.key);
                    } else {
                        app.chosen.insert(item.key.clone());
                    }
                }
            }
        }
    });
    let pages: Vec<&Item> = items.iter().filter(|item| item.state == State::Manual && item.page.is_some()).collect();
    ui.horizontal(|ui| {
        for item in pages {
            if ui.link(tf("Open the download page of {0}", &[&item.label])).clicked()
                && let Some(page) = &item.page
            {
                crate::platform::open_url(page);
            }
        }
    });
}

fn installs(app: &App) -> bool {
    [Page::Folders, Page::Setup].contains(&app.offers_back)
}

fn offered(app: &App, detection: &Detection) -> Option<Vec<Item>> {
    let (mut roots, mut clients, mut plugin): (Vec<PathBuf>, Vec<String>, Option<String>) = (Vec::new(), Vec::new(), None);
    if installs(app) {
        for item in app.candidates.iter().filter(|item| item.selected) {
            clients.extend(item.client.as_deref().map(check::app_key));
            if let SourceChoice::Existing(root) = &item.source {
                roots.push(root.clone());
            }
        }
    } else if let Some(item) = app.maintain.as_ref().and_then(|id| detection.find(id)) {
        roots.push(item.source.root.clone());
        clients.extend(item.clients.iter().map(|key| check::app_key(key)));
        plugin = Some(check::plugin_key(&item.id));
    }
    let fits = |item: &Item| match item.kind {
        Kind::Plugin => plugin.as_ref() == Some(&item.key),
        Kind::App => clients.contains(&item.key),
        _ => item.folders.is_empty() || item.folders.iter().any(|folder| roots.contains(folder)),
    };
    app.items().map(|items| items.into_iter().filter(fits).collect())
}

pub fn offer(app: &mut App, detection: &Detection, back: Page) {
    app.offers_back = back;
    let nothing = offered(app, detection).is_some_and(|items| !items.iter().any(|item| [State::Available, State::Manual].contains(&item.state)));
    if nothing {
        after_offers(app, detection);
    } else {
        app.go(Page::Offers);
    }
}

fn after_offers(app: &mut App, detection: &Detection) {
    let skipped = app.page != Page::Offers;
    let back = if skipped { app.offers_back } else { Page::Offers };
    if installs(app) {
        return ask_install(app, detection, back);
    }
    let Some(item) = app.maintain.as_ref().and_then(|id| detection.find(id)).cloned() else {
        return;
    };
    let newer = app.chosen.contains(&check::plugin_key(&item.id));
    ask(app, detection, if newer { Operation::Update } else { Operation::Repair }, &[item], back);
}

fn offers(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        tr("Do you want to update this as well?"),
        tr("Only what you select is updated. Vencord or Equicord come first, and everything is built once at the end."),
    );
    let items = offered(app, detection);
    match &items {
        Some(items) => item_rows(app, ui, items, (ui.available_height() - 36.0).max(120.0)),
        None => looking(app, ui),
    }
    Footer {
        back: true,
        primary: Some((tr("Next").into(), items.is_some())),
        cancel: cancel(),
    }
}

fn looking(app: &App, ui: &mut Ui) {
    ui.label(tr("Looking for the newest version"));
    ui.add_space(4.0);
    theme::progress_bar(ui, &app.palette, None);
}

fn restart_option(app: &mut App, ui: &mut Ui) {
    ui.add_space(6.0);
    if option(ui, &app.palette, Mark::Check(app.restart), true, tr("Restart the app when Setup is done")) {
        app.restart = !app.restart;
    }
}

fn used_items(app: &App, detection: &Detection) -> Option<Vec<Item>> {
    let roots: Vec<PathBuf> = installed(app, detection).into_iter().map(|item| item.source.root).collect();
    let hide = hides_unused(app, detection);
    let used = |item: &Item| (item.used || !hide) && (item.folders.is_empty() || item.folders.iter().any(|folder| roots.contains(folder)));
    app.items().map(|items| items.into_iter().filter(used).collect())
}

fn updates(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        tr("What do you want to update?"),
        tr("Only what you select is updated. Vencord or Equicord come first, and everything is built once at the end."),
    );
    let items = used_items(app, detection);
    match &items {
        Some(items) => item_rows(app, ui, items, (ui.available_height() - 104.0).max(120.0)),
        None => looking(app, ui),
    }
    ui.horizontal(|ui| {
        if ui.add_enabled(items.is_some(), egui::Link::new(tr("Look again"))).clicked() {
            app.refresh(&ui.ctx().clone());
        }
        ui.add_space(8.0);
        unused_link(app, ui, detection);
    });
    restart_option(app, ui);
    Footer {
        back: true,
        primary: Some((
            tr("Next").into(),
            items.iter().flatten().any(|item| item.state == State::Available && app.chosen.contains(&item.key)),
        )),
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
    let list = installed(app, detection);
    if app.maintain.as_ref().is_none_or(|id| !list.iter().any(|item| &item.id == id)) {
        app.maintain = list.first().map(|item| item.id.clone());
    }
    heading(
        ui,
        &palette,
        tr("Repair or go back"),
        if list.is_empty() {
            tr("MultiMessageCopy is not installed yet.")
        } else {
            tr("Choose an installation and what to do with it.")
        },
    );
    list_box(ui, &palette, (ui.available_height() - 218.0 - unused_height(detection)).max(104.0), |ui| {
        for item in &list {
            if app.reveal_maintain && app.maintain.as_ref() == Some(&item.id) {
                app.reveal_maintain = false;
                let row = egui::Rect::from_min_size(ui.cursor().min, egui::vec2(ui.available_width(), 48.0));
                ui.scroll_to_rect_animation(row, None, egui::style::ScrollAnimation::none());
            }
            let row = Row {
                mark: Mark::Radio(app.maintain.as_ref() == Some(&item.id)),
                enabled: true,
                title: &label(&item.label),
                detail: &place(item),
                right: version(item),
            };
            if list_row(ui, &palette, &row) {
                app.maintain = Some(item.id.clone());
                app.notice = None;
            }
        }
    });
    unused_link(app, ui, detection);
    let chosen = list.iter().find(|item| app.maintain.as_ref() == Some(&item.id));
    if let Some(item) = chosen {
        ui.add_space(8.0);
        let earlier = earlier_version(item);
        if earlier.is_none() && app.maintain_operation == Operation::Rollback {
            app.maintain_operation = Operation::Verify;
        }
        let back = earlier.as_ref().map_or(tr("Go back to an earlier version (no backup yet)").to_string(), |version| {
            tf("Go back to version {0}", &[version])
        });
        let newest_mod = tf("Get the newest {0} and build it again", &[&item.source.label]);
        for (operation, enabled, label) in [
            (Operation::Verify, true, tr("Check whether everything is in order")),
            (Operation::Repair, true, tr("Repair: download the same version again and build it")),
            (Operation::Rollback, earlier.is_some(), back.as_str()),
            (Operation::UpdateMod, item.source.is_git, newest_mod.as_str()),
        ] {
            if option(ui, &palette, Mark::Radio(app.maintain_operation == operation), enabled, label) {
                app.maintain_operation = operation;
                app.notice = None;
            }
        }
        ui.horizontal(|ui| {
            if ui.link(tr("Open the plugin folder")).clicked() {
                crate::platform::open_in_explorer(&item.source.plugin);
            }
            if item.web.is_some() {
                ui.add_space(8.0);
                if ui.link(tr("Browser setup")).clicked() {
                    super::browser::open(app, detection, vec![item.id.clone()], Vec::new(), Page::Maintain);
                }
            }
        });
    }
    notice(app, ui);
    Footer {
        back: true,
        primary: Some((if app.maintain_operation == Operation::Verify { tr("Check") } else { tr("Next") }.into(), chosen.is_some())),
        cancel: cancel(),
    }
}

fn uninstall(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(
        ui,
        &palette,
        tr("Where should it be removed?"),
        tr("Only MultiMessageCopy is removed. Your settings, other plugins, Vencord and Equicord stay."),
    );
    let list = installed(app, detection);
    list_box(ui, &palette, (ui.available_height() - 50.0 - unused_height(detection)).max(120.0), |ui| {
        for item in &list {
            let on = app.selected_uninstall.contains(&item.id);
            let row = Row {
                mark: Mark::Check(on),
                enabled: true,
                title: &label(&item.label),
                detail: &place(item),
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
    unused_link(app, ui, detection);
    Footer {
        back: true,
        primary: Some((tr("Next").into(), list.iter().any(|item| app.selected_uninstall.contains(&item.id)))),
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
        &tf("Nothing has been changed yet. Select {0} to start.", &[confirm.texts.button]),
    );
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        for (title, path) in &confirm.items {
            ui.label(title);
            ui.add(egui::Label::new(caption(&palette, path)).truncate());
            ui.add_space(4.0);
        }
        ui.add_space(8.0);
        ui.label(strong(tr("Setup will"), 14.0));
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

pub fn browser_ids(outcomes: &[Outcome], detection: &Detection) -> Vec<String> {
    let open = super::browser::unfinished(detection);
    outcomes
        .iter()
        .filter(|item| item.ok && item.code == exit::OK)
        .filter_map(|item| item.installation_id.clone())
        .filter(|id| open.iter().any(|item| item.id == *id))
        .collect()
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
        _ if cancelled => tr("Setup was cancelled"),
        _ => job.texts.failed,
    };
    let (step, part, percent) = (job.step.clone(), job.part.clone(), job.percent);
    let log: Vec<(Level, String)> = if details {
        job.events.iter().map(|event| (event.level, shown_event(event))).collect()
    } else {
        Vec::new()
    };
    drop(state);
    heading(ui, &palette, title, if running { &part } else { "" });
    if running {
        ui.label(if cancelling { tr("Stopping and putting everything back...") } else { &step });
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
                        if outcome.ok && title == tr("The recovery is not complete") {
                            Icon::Warning
                        } else if outcome.ok {
                            Icon::Done
                        } else if cancelled {
                            Icon::Info
                        } else {
                            Icon::Failed
                        },
                        &language::message(&outcome.message),
                    );
                    for note in &outcome.notes {
                        message(ui, &palette, Icon::Info, &language::message(note));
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
                &tf("{0} may still be running with an older build. Restart it to be sure.", &[&names]),
            );
            if ui.horizontal(|ui| button(ui, &palette, tr("Restart now"), false, true).clicked()).inner {
                app.restart_clients(&ctx, stale);
            }
        } else if restarted {
            message(ui, &palette, Icon::Info, tr("The app is restarting."));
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
            cancel: Some((tr("Cancel").into(), !cancelling)),
            ..Default::default()
        }
    } else {
        Footer {
            back: true,
            primary: Some((
                if detection.is_some_and(|detection| !browser_ids(&outcomes, detection).is_empty()) {
                    tr("Browser setup").into()
                } else {
                    tr("Finish").into()
                },
                true,
            )),
            cancel: None,
        }
    }
}

pub fn setting(ui: &mut Ui, label: &str, content: impl FnOnce(&mut Ui)) {
    ui.horizontal(|ui| {
        let color = ui.visuals().text_color();
        let text = ui.painter().layout(label.to_string(), egui::FontId::proportional(14.0), color, 180.0);
        let (rect, _) = ui.allocate_exact_size(egui::vec2(190.0, text.size().y.max(32.0)), egui::Sense::hover());
        ui.painter().galley(egui::pos2(rect.left(), rect.center().y - text.size().y / 2.0), text, color);
        content(ui);
    });
}

fn open_folder(folder: PathBuf) {
    let _ = std::fs::create_dir_all(&folder);
    crate::platform::open_in_explorer(&folder);
}

fn settings(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    heading(ui, &palette, tr("Settings"), "");
    let before = app.settings.clone();
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        setting(ui, tr("Color mode"), |ui| {
            let modes = [("system", tr("Use the Windows setting")), ("light", tr("Light")), ("dark", tr("Dark"))];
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
        setting(ui, tr("Animations"), |ui| {
            if option(ui, &palette, Mark::Check(!app.settings.reduce_motion), true, tr("Show animations")) {
                app.settings.reduce_motion = !app.settings.reduce_motion;
            }
        });
        setting(ui, tr("Backups per installation"), |ui| {
            ui.add(egui::DragValue::new(&mut app.settings.keep_backups).range(1..=30));
        });
        setting(ui, tr("Folders"), |ui| {
            if ui.link(tr("Backups")).clicked() {
                open_folder(crate::configuration::backup_root());
            }
            ui.add_space(8.0);
            if ui.link(tr("Log files")).clicked() {
                open_folder(crate::logging::log_folder());
            }
        });
        setting(ui, tr("Setup version"), |ui| {
            let newer = app
                .latest_version()
                .is_some_and(|latest| matches!(compare(Some(crate::VERSION), &latest), Comparison::Newer));
            ui.label(crate::VERSION);
            if newer {
                ui.add_space(8.0);
                if ui.link(tr("Update Setup")).clicked() {
                    ask_self_update(app, Page::Settings);
                }
            }
        });
        let tool = |item: &Option<crate::detection::tools::Tool>| {
            item.as_ref().map_or(tr("not found").to_string(), |tool| {
                if tool.managed { tf("{0} (private)", &[&tool.version]) } else { tool.version.clone() }
            })
        };
        setting(ui, tr("Build tools"), |ui| {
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
        tr("Installs, updates, repairs and removes the MultiMessageCopy plugin for Vencord, Equicord, Vesktop and Equibop."),
        tr("By Eiris, Nexus Realm. Published under the Apache License 2.0. Built with egui."),
        tr("This is an unofficial project. It is not connected to Discord, Vencord or Equicord. Discord Phoenix is not supported and is never changed."),
        tr("Setup collects no data. It connects to GitHub, and to nodejs.org and npmjs.org for what a build needs. Privacy & data on the first page shows the details."),
        tr("The program is not signed yet. Compare its checksum with SHA256SUMS.txt in the release if you want to be sure."),
    ] {
        ui.add(egui::Label::new(text).wrap());
        ui.add_space(6.0);
    }
    ui.horizontal(|ui| {
        for (label, link) in [(tr("Website and source code"), repo.to_string()), (tr("Report a problem"), format!("{repo}/issues"))] {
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
            let outcomes = app.shared.lock().ok().and_then(|state| state.job.as_ref().map(|job| job.outcomes.clone()));
            let ids = detection.map_or(Vec::new(), |detection| browser_ids(&outcomes.unwrap_or_default(), detection));
            if click == Click::Primary && ids.is_empty() {
                ctx.send_viewport_cmd(ViewportCommand::Close);
            } else if let Ok(mut state) = app.shared.lock() {
                state.job = None;
            }
            for candidate in &mut app.candidates {
                candidate.selected = false;
            }
            app.confirm = None;
            app.go(Page::Home);
            if let (Click::Primary, Some(detection), false) = (click, detection, ids.is_empty()) {
                super::browser::open(app, detection, ids, Vec::new(), Page::Home);
            }
            return;
        }
        None => {}
    }
    match (click, app.page) {
        (Click::Cancel, _) => ctx.send_viewport_cmd(ViewportCommand::Close),
        (Click::Back, Page::Folders) => app.go(Page::Targets),
        (Click::Back, Page::Setup) => app.go(if skips_folders(app) { Page::Targets } else { Page::Folders }),
        (Click::Back, Page::Offers) => app.go(app.offers_back),
        (Click::Back, Page::Privacy) => app.go(app.privacy.back),
        (Click::Back, Page::Ready) => {
            let back = app.confirm.take().map_or(Page::Home, |confirm| confirm.back);
            app.go(back);
        }
        (Click::Back, Page::Browser) => super::browser::back(app),
        (Click::Back, _) => app.go(Page::Home),
        (Click::Primary, Page::Recovery) => super::care::start(app, ctx),
        (Click::Primary, Page::Diagnosis) => super::care::save(app, detection),
        (Click::Primary, Page::Targets) => app.go(if skips_folders(app) { Page::Setup } else { Page::Folders }),
        (Click::Primary, Page::Ready) => {
            if let Some(confirm) = app.confirm.take() {
                app.start(ctx, confirm.texts, confirm.action);
            }
        }
        (Click::Primary, page) => {
            let Some(detection) = detection else { return };
            let visible = installed(app, detection);
            let chosen = |ids: &std::collections::BTreeSet<String>| -> Vec<Installation> { visible.iter().filter(|item| ids.contains(&item.id)).cloned().collect() };
            match page {
                Page::Folders if needs_setup(app, detection) => app.go(Page::Setup),
                Page::Folders | Page::Setup => {
                    app.chosen.clear();
                    offer(app, detection, page);
                }
                Page::Browser => super::browser::confirm(app, ctx, detection),
                Page::Offers => after_offers(app, detection),
                Page::Updates => ask_updates(app, detection),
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
                        app.notice = Some((language::message(&outcome.message), outcome.ok));
                    } else if app.maintain_operation == Operation::Repair {
                        app.chosen.clear();
                        offer(app, detection, page);
                    } else {
                        ask(app, detection, app.maintain_operation, &[item], page);
                    }
                }
                _ => {}
            }
        }
    }
}
