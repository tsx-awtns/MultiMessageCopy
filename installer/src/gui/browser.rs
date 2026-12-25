// Nexus Realm
// File: gui/browser.rs
// Purpose: The page that helps to load or reload the extension in the browser, and remembers what the user confirmed.

use super::pages::{heading, notice};
use super::theme::{Icon, Mark, button, caption, message, option, strong};
use super::{App, Footer, Page};
use crate::browser::{self, BROWSERS, Browser, Confirmed, DISCORD, Definition, Engine, Setup, Web};
use crate::detection::{Detection, Installation};
use crate::language::{self, label, tf, tr};
use eframe::egui::{self, ScrollArea, Ui};
use std::path::Path;

#[derive(Default)]
pub struct View {
    pub waiting: Vec<String>,
    pub browser: String,
    pub result: Vec<String>,
    pub back: Option<Page>,
}

pub fn unfinished(detection: &Detection) -> Vec<&Installation> {
    let open = |item: &&Installation| item.source.has_plugin && item.web.as_ref().is_some_and(|web| web.next_step().is_some());
    detection.installations.iter().filter(open).collect()
}

fn preferred(detection: &Detection, web: &Web) -> String {
    match &web.setup {
        Setup::ToReload(id) | Setup::Confirmed(id) => id.clone(),
        Setup::ToLoad => detection.browsers.first().map_or(BROWSERS[0].id, |item| item.id).into(),
    }
}

pub fn open(app: &mut App, detection: &Detection, ids: Vec<String>, result: Vec<String>, back: Page) {
    let Some(web) = ids.first().and_then(|id| detection.find(id)).and_then(|item| item.web.as_ref()) else {
        return;
    };
    app.browser = View {
        browser: preferred(detection, web),
        waiting: ids,
        result,
        back: Some(back),
    };
    app.go(Page::Browser);
}

fn current<'a>(app: &App, detection: &'a Detection) -> Option<(&'a Installation, &'a Web)> {
    let item = detection.find(app.browser.waiting.first()?)?;
    Some((item, item.web.as_ref()?))
}

fn step(ui: &mut Ui, number: &mut usize, text: &str, content: impl FnOnce(&mut Ui)) {
    *number += 1;
    ui.horizontal_top(|ui| {
        let (rect, _) = ui.allocate_exact_size(egui::vec2(20.0, 20.0), egui::Sense::hover());
        ui.painter().text(
            rect.left_top(),
            egui::Align2::LEFT_TOP,
            format!("{number}."),
            egui::FontId::proportional(14.0),
            ui.visuals().text_color(),
        );
        ui.vertical(|ui| {
            ui.add(egui::Label::new(text).wrap());
            content(ui);
        });
    });
    ui.add_space(6.0);
}

fn place(app: &mut App, ui: &mut Ui, path: &Path, folder: &Path) {
    let palette = app.palette;
    let shown = path.display().to_string();
    ui.add(egui::Label::new(caption(&palette, &shown)).wrap().selectable(true));
    ui.horizontal_wrapped(|ui| {
        if button(ui, &palette, tr("Copy path"), false, true).clicked() {
            ui.ctx().copy_text(shown.clone());
            app.notice = Some((tf("Copied: {0}", &[&shown]), true));
        }
        if button(ui, &palette, tr("Open folder"), false, true).clicked() {
            crate::platform::open_in_explorer(folder);
        }
    });
}

fn start_button(app: &mut App, ui: &mut Ui, found: Option<&Browser>, title: &str, address: Option<&str>) {
    let palette = app.palette;
    if let Some(found) = found
        && button(ui, &palette, title, false, true).clicked()
        && !browser::open(found, address)
    {
        app.notice = Some((tr("The browser could not be opened.").into(), false));
    }
}

fn address_step(app: &mut App, ui: &mut Ui, number: &mut usize, chosen: &Definition, found: Option<&Browser>) {
    let palette = app.palette;
    step(
        ui,
        number,
        &tf(
            "Open the extensions page. {0} does not let Setup open it, so paste this into its address bar:",
            &[chosen.name],
        ),
        |ui| {
            ui.add(egui::Label::new(caption(&palette, chosen.page)).selectable(true));
            ui.horizontal_wrapped(|ui| {
                if button(ui, &palette, tr("Copy address"), false, true).clicked() {
                    ui.ctx().copy_text(chosen.page.into());
                    app.notice = Some((tf("Copied: {0}", &[chosen.page]), true));
                }
                start_button(app, ui, found, &tf("Open {0}", &[chosen.name]), None);
            });
        },
    );
}

fn choice(app: &mut App, ui: &mut Ui, detection: &Detection) {
    let palette = app.palette;
    let known = |id: &str| detection.browsers.iter().any(|item| item.id == id);
    ui.label(strong(tr("Which browser do you use?"), 14.0));
    let chosen = app.browser.browser.clone();
    ui.horizontal_wrapped(|ui| {
        for item in BROWSERS.iter().filter(|item| detection.browsers.is_empty() || known(item.id) || chosen == item.id) {
            if option(ui, &palette, Mark::Radio(chosen == item.id), true, item.name) && chosen != item.id {
                app.browser.browser = item.id.into();
                app.notice = None;
            }
            ui.add_space(12.0);
        }
    });
}

fn overview(app: &App, ui: &mut Ui, item: &Installation, web: &Web, engine: Engine) {
    let palette = app.palette;
    message(ui, &palette, Icon::Done, &tf("{0} source code: installed", &[&item.source.label]));
    let version = item.source.plugin_version.as_deref().unwrap_or("-");
    message(ui, &palette, Icon::Done, &tf("MultiMessageCopy {0}: installed", &[version]));
    match web.extension(engine) {
        Ok(found) => message(
            ui,
            &palette,
            Icon::Done,
            &tf("Browser build: ready as {0}", &[&format!("{} {}", found.name, found.version)]),
        ),
        Err(problem) => message(ui, &palette, Icon::Failed, &language::message(problem)),
    }
    let (icon, text) = match &web.setup {
        Setup::Confirmed(id) => (
            Icon::Info,
            tf("In the browser: confirmed by you for {0}", &[browser::definition(id).map_or(id.as_str(), |item| item.name)]),
        ),
        _ => (Icon::Warning, tr(web.next_step().unwrap_or_default()).into()),
    };
    message(ui, &palette, icon, &text);
    ui.add(egui::Label::new(caption(&palette, tr("Setup cannot look into the browser, so it only knows what you confirm here."))).wrap());
}

pub fn page(app: &mut App, ui: &mut Ui, detection: &Detection) -> Footer {
    let palette = app.palette;
    let Some((item, web)) = current(app, detection) else {
        heading(ui, &palette, tr("Browser setup"), "");
        return Footer { back: true, ..Default::default() };
    };
    let chosen = browser::definition(&app.browser.browser).unwrap_or(&BROWSERS[0]);
    let subtitle = format!("{}. {}", label(&item.label), tr("Setup has built the extension. Only you can load it in the browser."));
    heading(ui, &palette, tr("Browser setup"), &subtitle);
    let ready = web.extension(chosen.engine).is_ok();
    let below = if app.notice.is_some() { 34.0 } else { 0.0 };
    ScrollArea::vertical()
        .auto_shrink([false, false])
        .max_height((ui.available_height() - below).max(120.0))
        .show(ui, |ui| {
            for text in &app.browser.result {
                message(ui, &palette, Icon::Info, &language::message(text));
            }
            overview(app, ui, item, web, chosen.engine);
            ui.add_space(10.0);
            choice(app, ui, detection);
            ui.add_space(8.0);
            if ready {
                steps(app, ui, detection, item, web, chosen);
            } else {
                message(ui, &palette, Icon::Info, tr("Choose Repair to install the packages again and build."));
            }
        });
    notice(app, ui);
    let confirmed = matches!(&web.setup, Setup::Confirmed(id) if *id == chosen.id);
    Footer {
        back: true,
        primary: Some(if !ready {
            (tr("Repair").into(), true)
        } else if confirmed {
            (tr("Finish").into(), true)
        } else {
            (tr("I have done this").into(), true)
        }),
        cancel: None,
    }
}

fn steps(app: &mut App, ui: &mut Ui, detection: &Detection, item: &Installation, web: &Web, chosen: &'static Definition) {
    let found = detection.browsers.iter().find(|item| item.id == chosen.id);
    let folder = browser::folder(&item.source, chosen.engine);
    let name = web.extension(chosen.engine).as_ref().map_or("", |found| found.name.as_str());
    let known = matches!(&web.setup, Setup::ToReload(id) | Setup::Confirmed(id) if *id == chosen.id);
    let again = known && chosen.engine == Engine::Chromium;
    let number = &mut 0;
    address_step(app, ui, number, chosen, found);
    if again {
        step(
            ui,
            number,
            &tf("Find {0} in the list and select 'Reload'. If it is missing, load it again from this folder:", &[name]),
            |ui| {
                place(app, ui, &folder, &folder);
            },
        );
    } else if chosen.engine == Engine::Chromium {
        step(ui, number, tr("Turn on developer mode on that page."), |_| {});
        step(ui, number, tr("Choose 'Load unpacked' and select this folder:"), |ui| place(app, ui, &folder, &folder));
        step(
            ui,
            number,
            &tf("The list now shows {0}. Leave it on, and turn off any other extension of Vencord or Equicord.", &[name]),
            |_| {},
        );
    } else {
        step(ui, number, tr("Choose 'Load Temporary Add-on' and select this file:"), |ui| {
            place(app, ui, &folder.join("manifest.json"), &folder);
        });
    }
    step(ui, number, tr("Open Discord in the browser. If it is already open, reload the page."), |ui| {
        start_button(app, ui, found, tr("Open Discord"), Some(DISCORD));
    });
    step(
        ui,
        number,
        &tf(
            "Open the plugins of {0} in the Discord settings and make sure that MultiMessageCopy is on.",
            &[&item.source.label],
        ),
        |_| {},
    );
    if chosen.engine == Engine::Firefox {
        let script = browser::userscript(&item.source);
        message(
            ui,
            &app.palette.clone(),
            Icon::Info,
            tr("Firefox removes this extension when it closes. For permanent use, add this userscript to Violentmonkey or Tampermonkey instead, not both:"),
        );
        let parent = script.parent().unwrap_or(&script).to_path_buf();
        place(app, ui, &script, &parent);
    }
}

fn after(app: &mut App, detection: &Detection) {
    app.browser.waiting.remove(0);
    let next = std::mem::take(&mut app.browser.waiting);
    app.go(Page::Home);
    if !next.is_empty() {
        open(app, detection, next, Vec::new(), Page::Home);
    }
}

pub fn back(app: &mut App) {
    let page = app.browser.back.take().unwrap_or(Page::Home);
    app.browser = View::default();
    app.go(page);
}

pub fn confirm(app: &mut App, ctx: &egui::Context, detection: &Detection) {
    let Some((item, web)) = current(app, detection) else { return back(app) };
    let chosen = browser::definition(&app.browser.browser).unwrap_or(&BROWSERS[0]);
    if web.extension(chosen.engine).is_err() {
        app.maintain = Some(item.id.clone());
        app.maintain_operation = crate::engine::Operation::Repair;
        return super::pages::offer(app, detection, Page::Home);
    }
    if !matches!(&web.setup, Setup::Confirmed(id) if *id == chosen.id) {
        let confirmed = Confirmed {
            browser: chosen.id.into(),
            build: web.build.clone(),
        };
        app.settings.browsers.insert(item.id.clone(), confirmed);
        let ids: Vec<&str> = detection.installations.iter().map(|item| item.id.as_str()).collect();
        app.settings.browsers.retain(|id, _| ids.contains(&id.as_str()));
        app.save_settings();
        app.refresh(ctx);
    }
    after(app, detection);
}
