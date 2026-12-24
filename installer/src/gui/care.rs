// Nexus Realm
// File: gui/care.rs
// Purpose: The page for interrupted changes and the page that looks for problems and saves a report.

use super::pages::{heading, notice};
use super::theme::{Icon, Mark, Row, caption, list_box, list_row, message, option, progress_bar};
use super::{Action, App, Footer, Texts};
use crate::definitions;
use crate::detection::Detection;
use crate::diagnosis::{self, Level, describe, report};
use crate::language::{self, label, tf, tr};
use crate::recovery::{self, Case, Choice, Kind};
use eframe::egui::{self, ScrollArea, Ui};

pub fn interrupted(detection: &Detection) -> Vec<Case> {
    let mut cases = recovery::cases(&crate::engine::source_roots(detection));
    cases.retain(|case| case.kind != Kind::Unstarted);
    cases
}

fn operation(case: &Case) -> &'static str {
    match case.operation.as_str() {
        "install" => tr("Installing MultiMessageCopy"),
        "update" => tr("Updating MultiMessageCopy"),
        "repair" => tr("Repairing MultiMessageCopy"),
        "rollback" => tr("Going back to the earlier version"),
        "uninstall" => tr("Removing MultiMessageCopy"),
        "update-mod" => tr("Updating the client mod"),
        "tools" => tr("Updating the build tools"),
        _ => tr("An earlier change was interrupted"),
    }
}

fn stopped_at(case: &Case) -> Option<String> {
    let folder = case.root.as_deref().and_then(crate::detection::sources::read_source);
    let name = folder.map_or_else(|| definitions::get().plugin.name.clone(), |source| source.label);
    let text = match case.step.as_str() {
        "source" => format!("Updating {name}"),
        "plugin" => "Replacing the plugin files".into(),
        "dependencies" => format!("Installing the dependencies of {name}"),
        "build" | "activate" => format!("Building {name}"),
        "verify" => "Checking requirements".into(),
        "rollback" | "recovery-required" => "Restoring the earlier state".into(),
        _ => return None,
    };
    Some(tf("It stopped at: {0}", &[&language::message(&text)]))
}

fn moment(started: &str) -> String {
    match (started.get(..10), started.get(11..16)) {
        (Some(day), Some(time)) => format!("{day} {time} UTC"),
        _ => started.to_string(),
    }
}

pub fn recovery(app: &mut App, ui: &mut Ui) -> Footer {
    let palette = app.palette;
    let cases = app.shared.lock().map(|state| state.cases.clone()).unwrap_or_default();
    heading(
        ui,
        &palette,
        tr("Recovery"),
        if cases.is_empty() {
            tr("There is no interrupted change.")
        } else {
            tr("A change did not finish. Other changes of this folder wait until you decide.")
        },
    );
    if app.case.as_ref().is_none_or(|id| !cases.iter().any(|case| &case.id == id)) {
        app.case = cases.first().map(|case| case.id.clone());
    }
    let Some(chosen) = cases.iter().find(|case| Some(&case.id) == app.case.as_ref()) else {
        notice(app, ui);
        return Footer { back: true, ..Default::default() };
    };
    list_box(ui, &palette, 152.0, |ui| {
        for case in &cases {
            let place = case.root.as_ref().map_or_else(|| case.id.clone(), |root| root.display().to_string());
            let started = moment(&case.started);
            let row = Row {
                mark: Mark::Radio(case.id == chosen.id),
                enabled: true,
                title: operation(case),
                detail: &place,
                right: &started,
            };
            if list_row(ui, &palette, &row) {
                app.case = Some(case.id.clone());
            }
        }
    });
    ui.add_space(8.0);
    let can_restore = chosen.restorable;
    ScrollArea::vertical()
        .max_height((ui.available_height() - 78.0).max(60.0))
        .auto_shrink([false, true])
        .show(ui, |ui| {
            match stopped_at(chosen) {
                Some(text) if chosen.kind != Kind::Damaged => message(ui, &palette, Icon::Info, &text),
                _ => message(ui, &palette, Icon::Info, &language::message(&describe(chosen))),
            }
            if can_restore {
                message(ui, &palette, Icon::Done, tr("The backups are complete and were checked."));
            }
            for problem in &chosen.problems {
                message(ui, &palette, Icon::Warning, &language::message(problem));
            }
        });
    let keep = app.keep_files || !can_restore;
    if option(ui, &palette, Mark::Radio(!keep), can_restore, tr("Put everything back as it was before")) {
        app.keep_files = false;
    }
    if option(ui, &palette, Mark::Radio(keep), true, tr("Keep the files as they are now. The backups stay")) {
        app.keep_files = true;
    }
    Footer {
        back: true,
        primary: Some((tr("Recover").into(), true)),
        cancel: None,
    }
}

fn titles(choice: Choice) -> (&'static str, &'static str) {
    if choice == Choice::Keep {
        ("Recovery", "The recovery is not complete")
    } else {
        ("Restoring the earlier state", "The recovery is complete")
    }
}

pub fn start(app: &mut App, ctx: &egui::Context) {
    let case = app
        .shared
        .lock()
        .ok()
        .and_then(|state| state.cases.iter().find(|case| Some(&case.id) == app.case.as_ref()).cloned());
    let Some(case) = case else { return };
    let choice = if app.keep_files || !case.restorable { Choice::Keep } else { Choice::Restore };
    let (running, done) = titles(choice);
    let texts = Texts {
        ready: tr("Recovery"),
        running: tr(running),
        done: tr(done),
        failed: tr("The recovery is not complete"),
        button: tr("Recover"),
    };
    app.keep_files = false;
    app.start(ctx, texts, Action::Recover(case.id, choice));
}

pub fn look(app: &App, ctx: &egui::Context) {
    let (shared, release, ctx) = (app.shared.clone(), app.release.clone(), ctx.clone());
    let detection = shared.lock().ok().and_then(|mut state| {
        state.findings = None;
        state.detection.clone()
    });
    let Some(detection) = detection else { return };
    std::thread::spawn(move || {
        let findings = diagnosis::look(&detection, &release.latest());
        if let Ok(mut state) = shared.lock() {
            state.findings = Some(findings);
        }
        ctx.request_repaint();
    });
}

pub fn diagnosis(app: &mut App, ui: &mut Ui) -> Footer {
    let palette = app.palette;
    heading(ui, &palette, tr("Diagnosis"), tr("Setup only looks. Nothing is changed and nothing is sent."));
    let findings = app.shared.lock().ok().and_then(|state| state.findings.clone());
    let Some(findings) = findings else {
        ui.label(tr("Looking..."));
        ui.add_space(4.0);
        progress_bar(ui, &palette, None);
        return Footer { back: true, ..Default::default() };
    };
    let count = diagnosis::problems(&findings);
    if count == 0 {
        message(ui, &palette, Icon::Done, tr("No problems were found."));
    } else {
        message(ui, &palette, Icon::Warning, &tf("Needs attention: {0}", &[&count.to_string()]));
    }
    notice(app, ui);
    ui.add_space(6.0);
    let mut sorted: Vec<_> = findings.iter().collect();
    sorted.sort_by_key(|finding| match finding.level {
        Level::Problem => 0,
        Level::Warning => 1,
        _ => 2,
    });
    ScrollArea::vertical().auto_shrink([false, false]).show(ui, |ui| {
        for finding in sorted {
            let icon = match finding.level {
                Level::Good => Icon::Done,
                Level::Info => Icon::Info,
                Level::Warning => Icon::Warning,
                Level::Problem => Icon::Failed,
            };
            let text = format!("{}: {}", label(&finding.title), language::message(&finding.text));
            message(ui, &palette, icon, &text);
            if let Some(solution) = finding.solution {
                ui.horizontal(|ui| {
                    ui.add_space(26.0);
                    ui.add(egui::Label::new(caption(&palette, language::message(solution))).wrap());
                });
            }
        }
    });
    Footer {
        back: true,
        primary: Some((tr("Save report").into(), true)),
        cancel: None,
    }
}

pub fn save(app: &mut App, detection: Option<&Detection>) {
    let findings = app.shared.lock().ok().and_then(|state| state.findings.clone());
    let (Some(findings), Some(detection)) = (findings, detection) else { return };
    let file = report::new_file();
    app.notice = Some(match report::save(&file, &findings, detection) {
        Ok(()) => {
            crate::platform::open_in_explorer(&diagnosis::reports_folder());
            (tf("The report was saved: {0}", &[&file.display().to_string()]), true)
        }
        Err(error) => (tf("The report could not be saved: {0}", &[&error.to_string()]), false),
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeping_the_files_is_never_called_a_complete_recovery() {
        assert_eq!(titles(Choice::Keep), ("Recovery", "The recovery is not complete"));
        assert_eq!(titles(Choice::Restore), ("Restoring the earlier state", "The recovery is complete"));
    }
}
