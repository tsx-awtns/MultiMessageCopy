// Nexus Realm
// File: gui/privacy.rs
// Purpose: Shows the privacy documents without internet and lets the user delete logs, backups, temporary files and private build tools.

use super::pages::heading;
use super::theme::{self, Icon, Mark, Palette, button, caption, message, option, strong};
use super::{App, Footer, Page, Shared};
use crate::privacy::{Amount, Block, Document, KINDS, Kind, info, texts};
use eframe::egui::{self, Key, ScrollArea, Ui};
use std::sync::{Arc, Mutex};

pub struct View {
    pub back: Page,
    german: bool,
    policy: bool,
    question: Option<Kind>,
}

impl Default for View {
    fn default() -> Self {
        Self {
            back: Page::Home,
            german: crate::platform::prefers_german(),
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

struct Words {
    setup: &'static str,
    policy: &'static str,
    version: &'static str,
    stored: &'static str,
    reading: &'static str,
    nothing: &'static str,
    open: &'static str,
    delete: &'static str,
    keep: &'static str,
    done: &'static str,
}

const ENGLISH: Words = Words {
    setup: "This Setup",
    policy: "Privacy Policy",
    version: "Version",
    stored: "Stored on this computer",
    reading: "Looking...",
    nothing: "Nothing stored",
    open: "Open folder",
    delete: "Delete",
    keep: "Cancel",
    done: "Deleted.",
};

const GERMAN: Words = Words {
    setup: "Dieses Setup",
    policy: "Datenschutzerklärung",
    version: "Version",
    stored: "Auf diesem Computer gespeichert",
    reading: "Wird ermittelt...",
    nothing: "Nichts gespeichert",
    open: "Ordner öffnen",
    delete: "Löschen",
    keep: "Abbrechen",
    done: "Gelöscht.",
};

fn name(kind: Kind, german: bool) -> &'static str {
    match (kind, german) {
        (Kind::Logs, false) => "Logs",
        (Kind::Logs, true) => "Protokolle",
        (Kind::Backups, false) => "Backups",
        (Kind::Backups, true) => "Sicherungen",
        (Kind::Temporary, false) => "Temporary files",
        (Kind::Temporary, true) => "Temporäre Dateien",
        (Kind::Tools, false) => "Private build tools",
        (Kind::Tools, true) => "Private Build-Werkzeuge",
    }
}

fn question(kind: Kind, german: bool) -> &'static str {
    match (kind, german) {
        (Kind::Logs, false) => "Delete all logs of Setup? This cannot be undone.",
        (Kind::Logs, true) => "Alle Protokolle von Setup löschen? Das lässt sich nicht rückgängig machen.",
        (Kind::Backups, false) => "Delete all backups? You cannot go back to an earlier version afterwards.",
        (Kind::Backups, true) => "Alle Sicherungen löschen? Danach kannst du nicht mehr zu einer früheren Version zurück.",
        (Kind::Temporary, false) => "Delete temporary files that were left behind?",
        (Kind::Temporary, true) => "Zurückgebliebene temporäre Dateien löschen?",
        (Kind::Tools, false) => "Delete the private copies of Node.js and Git? Setup asks to download them again when a build needs them.",
        (Kind::Tools, true) => "Die privaten Kopien von Node.js und Git löschen? Setup fragt nach, bevor es sie für einen Build erneut lädt.",
    }
}

fn amount_text(amount: Amount, german: bool) -> String {
    let megabytes = amount.bytes as f64 / 1024.0 / 1024.0;
    let size = if amount.bytes >= 1024 * 1024 {
        format!("{megabytes:.1} MB")
    } else {
        format!("{} KB", amount.bytes.div_ceil(1024))
    };
    let size = if german { size.replace('.', ",") } else { size };
    format!("{} ({size})", amount.count)
}

pub fn measure(shared: &Arc<Mutex<Shared>>, ctx: &egui::Context, delete: Option<(Kind, bool)>) {
    let shared = shared.clone();
    let ctx = ctx.clone();
    if let Ok(mut state) = shared.lock() {
        state.stored = None;
        state.stored_notice = None;
    }
    std::thread::spawn(move || {
        let notice = delete.map(|(kind, german)| match kind.delete() {
            Ok(_) => (if german { GERMAN.done } else { ENGLISH.done }.to_string(), true),
            Err(failure) => (failure.message, false),
        });
        let amounts = KINDS.iter().map(|kind| kind.amount()).collect();
        if let Ok(mut state) = shared.lock() {
            state.stored = Some(amounts);
            state.stored_notice = notice;
        }
        ctx.request_repaint();
    });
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

fn stored(app: &mut App, ui: &mut Ui, palette: &Palette, words: &Words) {
    let german = app.privacy.german;
    let (amounts, notice) = app.shared.lock().map_or((None, None), |state| (state.stored.clone(), state.stored_notice.clone()));
    ui.add_space(12.0);
    ui.label(strong(words.stored, 15.0));
    for (index, kind) in KINDS.into_iter().enumerate() {
        let amount = amounts.as_ref().and_then(|list| list.get(index)).copied();
        ui.push_id(index, |ui| {
            super::pages::setting(ui, name(kind, german), |ui| {
                let text = match amount {
                    None => words.reading.to_string(),
                    Some(amount) if amount.count == 0 => words.nothing.to_string(),
                    Some(amount) => amount_text(amount, german),
                };
                ui.label(text);
                if amount.is_some_and(|amount| amount.count > 0) {
                    ui.add_space(8.0);
                    if kind != Kind::Temporary && ui.link(words.open).clicked() {
                        crate::platform::open_in_explorer(&kind.folder());
                    }
                    ui.add_space(8.0);
                    if ui.link(words.delete).clicked() {
                        app.privacy.question = Some(kind);
                    }
                }
            });
            if app.privacy.question == Some(kind) {
                message(ui, palette, Icon::Warning, question(kind, german));
                ui.horizontal(|ui| {
                    ui.add_space(26.0);
                    if button(ui, palette, words.delete, false, true).clicked() {
                        app.privacy.question = None;
                        measure(&app.shared, ui.ctx(), Some((kind, german)));
                    }
                    if button(ui, palette, words.keep, false, true).clicked() {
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
    let words = if app.privacy.german { &GERMAN } else { &ENGLISH };
    let texts = texts(app.privacy.german);
    let shown = if app.privacy.policy { &texts.policy } else { &texts.setup };
    heading(ui, &palette, &shown.title, "");
    ui.horizontal(|ui| {
        for (policy, label) in [(false, words.setup), (true, words.policy)] {
            if option(ui, &palette, Mark::Radio(app.privacy.policy == policy), true, label) {
                app.privacy.policy = policy;
            }
        }
        ui.add_space((ui.available_width() - 130.0).max(0.0));
        egui::ComboBox::from_id_salt("privacy-language")
            .icon(theme::combo_icon)
            .width(120.0)
            .selected_text(if app.privacy.german { "Deutsch" } else { "English" })
            .show_ui(ui, |ui| {
                for (german, label) in [(false, "English"), (true, "Deutsch")] {
                    if ui.selectable_label(app.privacy.german == german, label).clicked() {
                        app.privacy.german = german;
                    }
                }
            });
    });
    ui.add_space(4.0);
    ScrollArea::vertical().id_salt(("privacy", app.privacy.policy)).auto_shrink([false, false]).show(ui, |ui| {
        scroll_by_keys(ui);
        ui.set_max_width(ui.available_width() - 12.0);
        ui.label(caption(&palette, format!("{} {}, {}", words.version, info().version, info().date)));
        ui.add(egui::Label::new(&shown.intro).wrap());
        document(ui, shown);
        if !app.privacy.policy {
            stored(app, ui, &palette, words);
        }
    });
    Footer { back: true, ..Default::default() }
}
