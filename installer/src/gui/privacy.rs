// Nexus Realm
// File: gui/privacy.rs
// Purpose: Shows the privacy documents without internet and lets the user delete logs, backups, temporary files and private build tools.

use super::pages::heading;
use super::theme::{Icon, Mark, Palette, button, caption, message, option, strong};
use super::{App, Footer, Page, Shared};
use crate::language::{self, tf, tr};
use crate::privacy::{Amount, Block, Document, KINDS, Kind, info, texts};
use eframe::egui::{self, Key, ScrollArea, Ui};
use std::sync::{Arc, Mutex};

pub struct View {
    pub back: Page,
    original: bool,
    policy: bool,
    question: Option<Kind>,
}

impl Default for View {
    fn default() -> Self {
        Self {
            back: Page::Home,
            original: false,
            policy: false,
            question: None,
        }
    }
}

impl View {
    pub fn open(&mut self, back: Page) {
        self.back = back;
        self.policy = false;
        self.question = None;
    }
}

fn name(kind: Kind) -> &'static str {
    match kind {
        Kind::Logs => tr("Log files"),
        Kind::Backups => tr("Backups"),
        Kind::Records => tr("Change records and reports"),
        Kind::Temporary => tr("Temporary files"),
        Kind::Tools => tr("Private build tools"),
    }
}

fn question(kind: Kind) -> &'static str {
    match kind {
        Kind::Logs => tr("Delete all logs of Setup? This cannot be undone."),
        Kind::Backups => tr("Delete all backups? You cannot go back to an earlier version afterwards."),
        Kind::Records => tr("Delete the records of finished changes and all reports? Unfinished changes keep theirs."),
        Kind::Temporary => tr("Delete temporary files that were left behind?"),
        Kind::Tools => tr("Delete the private copies of Node.js and Git? Setup asks to download them again when a build needs them."),
    }
}

fn amount_text(amount: Amount) -> String {
    let size = if amount.bytes >= 1024 * 1024 {
        format!("{} MB", language::decimal(amount.bytes as f64 / 1024.0 / 1024.0))
    } else {
        format!("{} KB", amount.bytes.div_ceil(1024))
    };
    format!("{} ({size})", amount.count)
}

pub fn measure(shared: &Arc<Mutex<Shared>>, ctx: &egui::Context, delete: Option<Kind>) {
    let shared = shared.clone();
    let ctx = ctx.clone();
    if let Ok(mut state) = shared.lock() {
        state.stored = None;
        state.stored_notice = None;
    }
    std::thread::spawn(move || {
        let notice = delete.map(|kind| match kind.delete() {
            Ok(_) => (tr("Deleted.").to_string(), true),
            Err(failure) => (language::message(&failure.message), false),
        });
        let amounts = KINDS.iter().map(|kind| kind.amount()).collect();
        if let Ok(mut state) = shared.lock() {
            state.stored = Some(amounts);
            state.stored_notice = notice;
        }
        ctx.request_repaint();
    });
}

fn texts_name(code: &str) -> &'static str {
    texts(code).name.as_str()
}

fn document(ui: &mut Ui, document: &Document) {
    for section in &document.sections {
        ui.add_space(8.0);
        ui.add(egui::Label::new(strong(&section.title, 15.0)).wrap());
        for block in &section.blocks {
            match block {
                Block::P(text) => {
                    ui.add(egui::Label::new(text).wrap());
                }
                Block::Ul(items) => {
                    for item in items {
                        ui.horizontal_top(|ui| {
                            ui.add_space(6.0);
                            ui.label("•");
                            ui.add(egui::Label::new(item).wrap());
                        });
                    }
                }
            }
        }
    }
}

fn stored(app: &mut App, ui: &mut Ui, palette: &Palette) {
    let (amounts, notice) = app.shared.lock().map_or((None, None), |state| (state.stored.clone(), state.stored_notice.clone()));
    ui.add_space(12.0);
    ui.label(strong(tr("Stored on this computer"), 15.0));
    for (index, kind) in KINDS.into_iter().enumerate() {
        let amount = amounts.as_ref().and_then(|list| list.get(index)).copied();
        ui.push_id(index, |ui| {
            super::pages::setting(ui, name(kind), |ui| {
                let text = match amount {
                    None => tr("Looking...").to_string(),
                    Some(amount) if amount.count == 0 => tr("Nothing stored").to_string(),
                    Some(amount) => amount_text(amount),
                };
                ui.label(text);
                if amount.is_some_and(|amount| amount.count > 0) {
                    ui.add_space(8.0);
                    if kind != Kind::Temporary && ui.link(tr("Open folder")).clicked() {
                        crate::platform::open_in_explorer(&kind.folder());
                    }
                    ui.add_space(8.0);
                    if ui.link(tr("Delete")).clicked() {
                        app.privacy.question = Some(kind);
                    }
                }
            });
            if app.privacy.question == Some(kind) {
                message(ui, palette, Icon::Warning, question(kind));
                ui.horizontal(|ui| {
                    ui.add_space(26.0);
                    if button(ui, palette, tr("Delete"), false, true).clicked() {
                        app.privacy.question = None;
                        measure(&app.shared, ui.ctx(), Some(kind));
                    }
                    if button(ui, palette, tr("Cancel"), false, true).clicked() {
                        app.privacy.question = None;
                    }
                });
            }
        });
    }
    if let Some((text, good)) = notice {
        message(ui, palette, if good { Icon::Done } else { Icon::Warning }, &text);
    }
    ui.add_space(4.0);
    for folder in crate::privacy::known_folders() {
        ui.add(egui::Label::new(caption(palette, folder.display().to_string())).wrap());
    }
}

fn scroll_by_keys(ui: &Ui) {
    if ui.memory(|memory| memory.focused().is_some()) {
        return;
    }
    let page = ui.clip_rect().height() - 40.0;
    let steps = [
        (Key::ArrowDown, -40.0),
        (Key::ArrowUp, 40.0),
        (Key::PageDown, -page),
        (Key::PageUp, page),
        (Key::Home, f32::MAX),
        (Key::End, -f32::MAX),
    ];
    let delta: f32 = ui.input(|input| steps.iter().filter(|(key, _)| input.key_pressed(*key)).map(|(_, delta)| delta).sum());
    if delta != 0.0 {
        ui.scroll_with_delta(egui::vec2(0.0, delta));
    }
}

pub fn page(app: &mut App, ui: &mut Ui) -> Footer {
    let palette = app.palette;
    let shown_language = if app.privacy.original { language::ENGLISH } else { language::current() };
    let texts = texts(shown_language);
    let shown = if app.privacy.policy { &texts.policy } else { &texts.setup };
    heading(ui, &palette, &shown.title, "");
    ui.horizontal(|ui| {
        for (policy, label) in [(false, tr("This Setup")), (true, texts.policy.title.as_str())] {
            if option(ui, &palette, Mark::Radio(app.privacy.policy == policy), true, label) {
                app.privacy.policy = policy;
            }
        }
        if language::current() != language::ENGLISH {
            ui.add_space(8.0);
            let other = if app.privacy.original {
                texts_name(language::current())
            } else {
                texts_name(language::ENGLISH)
            };
            if ui.link(other).clicked() {
                app.privacy.original = !app.privacy.original;
            }
        }
    });
    ui.add_space(4.0);
    ScrollArea::vertical().id_salt(("privacy", app.privacy.policy)).auto_shrink([false, false]).show(ui, |ui| {
        scroll_by_keys(ui);
        ui.set_max_width(ui.available_width() - 12.0);
        ui.label(caption(&palette, format!("{}, {}", tf("Version {0}", &[&info().version]), info().date)));
        ui.add(egui::Label::new(&shown.intro).wrap());
        document(ui, shown);
        if !app.privacy.policy {
            stored(app, ui, &palette);
        }
    });
    Footer { back: true, ..Default::default() }
}
