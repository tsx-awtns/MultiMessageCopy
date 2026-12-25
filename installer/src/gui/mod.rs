// Nexus Realm
// File: gui/mod.rs
// Purpose: The setup window: its state, the background work and the frame with the buttons.

mod browser;
mod care;
mod pages;
mod privacy;
mod single;
pub mod theme;

use crate::cli::Arguments;
use crate::configuration::{Settings, load_settings, save_settings};
use crate::detection::Detection;
use crate::diagnosis::Finding;
use crate::engine::{self, NewTarget, Operation, Options, Outcome};
use crate::language::{self, tf, tr};
use crate::logging::{Event, Level, Progress};
use crate::recovery::{Case, Choice};
use crate::update::check::{self, Item};
use crate::update::release::{Release, ReleaseSource};
use eframe::egui::{self, Margin, Stroke, UiBuilder, ViewportCommand};
use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use theme::{Palette, button};

type Work = Box<dyn FnOnce(&Progress) -> Outcome + Send>;

#[derive(Debug, Clone)]
pub struct Request {
    pub command: String,
    pub arguments: Arguments,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Page {
    Home,
    Targets,
    Folders,
    Setup,
    Updates,
    Offers,
    Maintain,
    Uninstall,
    Ready,
    Settings,
    About,
    Privacy,
    Recovery,
    Diagnosis,
    Browser,
}

#[derive(Clone, Copy)]
pub struct Texts {
    pub ready: &'static str,
    pub running: &'static str,
    pub done: &'static str,
    pub failed: &'static str,
    pub button: &'static str,
}

pub struct Job {
    pub texts: Texts,
    pub running: bool,
    pub events: Vec<Event>,
    pub outcomes: Vec<Outcome>,
    pub percent: f32,
    pub step: String,
    pub part: String,
    pub cancel: Arc<AtomicBool>,
    pub show_details: bool,
    pub restarted: bool,
    pub followed: bool,
}

#[derive(Default)]
pub struct Shared {
    pub detection: Option<Detection>,
    pub detecting: bool,
    pub generation: usize,
    pub latest: Option<Result<Release, String>>,
    pub items: Option<Vec<Item>>,
    pub cases: Vec<Case>,
    pub findings: Option<Vec<Finding>>,
    pub job: Option<Job>,
    pub stored: Option<Vec<crate::privacy::Amount>>,
    pub stored_notice: Option<(String, bool)>,
}

#[derive(Clone)]
pub enum Action {
    Install(Vec<(NewTarget, bool)>, Vec<String>),
    Run(Vec<Task>, Vec<String>),
    Recover(String, Choice),
    SelfUpdate,
}

#[derive(Clone)]
pub struct Task {
    pub operation: Operation,
    pub id: String,
    pub label: String,
    pub update_mod: bool,
    pub force: bool,
}

pub struct Confirm {
    pub texts: Texts,
    pub items: Vec<(String, String)>,
    pub steps: Vec<String>,
    pub back: Page,
    pub action: Action,
}

#[derive(Clone)]
pub enum SourceChoice {
    Existing(PathBuf),
    Download(PathBuf),
}

#[derive(Clone)]
pub struct Candidate {
    pub key: String,
    pub group: &'static str,
    pub target: String,
    pub app: Option<String>,
    pub mod_id: String,
    pub mods: Vec<String>,
    pub loaded_mod: Option<String>,
    pub first_setup: bool,
    pub client: Option<String>,
    pub title: String,
    pub detail: String,
    pub usable: bool,
    pub selected: bool,
    pub source: SourceChoice,
    pub installed: Option<String>,
}

#[derive(Default)]
pub struct Footer {
    pub back: bool,
    pub primary: Option<(String, bool)>,
    pub cancel: Option<(String, bool)>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Click {
    Back,
    Primary,
    Cancel,
}

pub struct App {
    pub shared: Arc<Mutex<Shared>>,
    pub page: Page,
    pub visit: usize,
    pub browser: browser::View,
    called: Arc<AtomicBool>,
    fitted: bool,
    _single: single::Single,
    pub palette: Palette,
    pub logo: egui::TextureHandle,
    pub settings: Settings,
    pub candidates: Vec<Candidate>,
    pub candidates_generation: usize,
    pub chosen: BTreeSet<String>,
    pub offers_back: Page,
    pub selected_uninstall: BTreeSet<String>,
    pub maintain: Option<String>,
    pub reveal_maintain: bool,
    pub maintain_operation: Operation,
    pub close_clients: bool,
    pub restart: bool,
    pub confirm: Option<Confirm>,
    pub request: Option<Request>,
    pub extra_folders: Vec<PathBuf>,
    pub release: ReleaseSource,
    pub notice: Option<(String, bool)>,
    pub privacy: privacy::View,
    pub case: Option<String>,
    pub keep_files: bool,
}

const ICON: &[u8] = include_bytes!("../../assets/icon.png");
const FOOTER_HEIGHT: f32 = 60.0;
const WINDOW: egui::Vec2 = egui::vec2(760.0, 596.0);
const SMALLEST: egui::Vec2 = egui::vec2(640.0, 440.0);
const TITLE_AND_TASKBAR: f32 = 88.0;

fn fitting(screen: egui::Vec2) -> Option<egui::Vec2> {
    let room = egui::vec2(screen.x - 16.0, screen.y - TITLE_AND_TASKBAR);
    let size = WINDOW.min(room).max(SMALLEST);
    (size != WINDOW).then_some(size)
}

pub fn run(request: Option<Request>, arguments: &[String]) -> i32 {
    let Some(single) = single::claim(arguments) else { return 0 };
    let icon = eframe::icon_data::from_png_bytes(ICON).unwrap_or_default();
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("MultiMessageCopy Setup")
            .with_inner_size(WINDOW)
            .with_min_inner_size(SMALLEST)
            .with_icon(Arc::new(icon)),
        ..Default::default()
    };
    let result = eframe::run_native(
        "MultiMessageCopy Setup",
        options,
        Box::new(move |creation| Ok(Box::new(App::new(&creation.egui_ctx, request, single)))),
    );
    if result.is_ok() { 0 } else { 1 }
}

impl App {
    fn new(ctx: &egui::Context, request: Option<Request>, single: single::Single) -> Self {
        theme::install_fonts(ctx);
        let settings = load_settings();
        let palette = theme::palette(is_dark(&settings, ctx));
        theme::apply(ctx, &palette);
        let icon = eframe::icon_data::from_png_bytes(ICON).unwrap_or_default();
        let logo = ctx.load_texture(
            "logo",
            egui::ColorImage::from_rgba_unmultiplied([icon.width as usize, icon.height as usize], &icon.rgba),
            egui::TextureOptions::LINEAR.with_mipmap_mode(Some(egui::TextureFilter::Linear)),
        );
        let release = request
            .as_ref()
            .and_then(|request| request.arguments.release_api.as_deref())
            .and_then(|api| ReleaseSource::custom(api).ok())
            .unwrap_or_else(ReleaseSource::official);
        let extra_folders = request.as_ref().and_then(|request| request.arguments.source_path.clone()).into_iter().collect();
        let mut app = Self {
            shared: Arc::new(Mutex::new(Shared::default())),
            page: if request.as_ref().is_some_and(|request| request.command == "manage") {
                Page::Maintain
            } else {
                Page::Home
            },
            visit: 0,
            browser: browser::View::default(),
            called: single.listen(ctx),
            fitted: false,
            _single: single,
            palette,
            logo,
            settings,
            candidates: Vec::new(),
            candidates_generation: usize::MAX,
            chosen: BTreeSet::new(),
            offers_back: Page::Home,
            selected_uninstall: BTreeSet::new(),
            maintain: None,
            reveal_maintain: false,
            maintain_operation: Operation::Verify,
            close_clients: request.as_ref().is_some_and(|request| request.arguments.close_clients),
            restart: request.as_ref().is_some_and(|request| request.arguments.restart),
            confirm: None,
            request,
            extra_folders,
            release,
            notice: None,
            privacy: privacy::View::default(),
            case: None,
            keep_files: false,
        };
        app.refresh(ctx);
        app
    }

    pub fn refresh(&mut self, ctx: &egui::Context) {
        let shared = self.shared.clone();
        let extra = self.extra_folders.clone();
        let release = self.release.clone();
        let ctx = ctx.clone();
        if let Ok(mut state) = shared.lock() {
            if state.detecting {
                return;
            }
            state.detecting = true;
        }
        std::thread::spawn(move || {
            let detection = engine::detect(&extra);
            let cases = care::interrupted(&detection);
            if let Ok(mut state) = shared.lock() {
                state.cases = cases;
                state.detection = Some(detection.clone());
                state.items = None;
                state.detecting = false;
                state.generation += 1;
            }
            ctx.request_repaint();
            compare_versions(&shared, &detection, &release, &ctx);
        });
    }

    pub fn options(&self) -> Options {
        Options {
            close_clients: self.close_clients,
            restart: self.restart,
            allow_downgrade: false,
            force: false,
            setup_tools: true,
            replace_mod: true,
            update_mod: false,
            update_tools: Vec::new(),
            release: self.release.clone(),
        }
    }

    pub fn start(&mut self, ctx: &egui::Context, texts: Texts, action: Action) {
        let cancel = Arc::new(AtomicBool::new(false));
        if let Ok(mut state) = self.shared.lock() {
            state.job = Some(Job {
                texts,
                running: true,
                events: Vec::new(),
                outcomes: Vec::new(),
                percent: 0.0,
                step: tr("Starting").into(),
                part: String::new(),
                cancel: cancel.clone(),
                show_details: false,
                restarted: false,
                followed: false,
            });
        }
        let shared = self.shared.clone();
        let options = self.options();
        let release = self.release.clone();
        let extra = self.extra_folders.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let sink_shared = shared.clone();
            let sink_ctx = ctx.clone();
            let progress = Progress::with_cancel(
                move |event| {
                    if let Ok(mut state) = sink_shared.lock()
                        && let Some(job) = state.job.as_mut()
                    {
                        if event.level == Level::Step {
                            job.step = language::message(&event.text);
                            if let Some(percent) = event.percent {
                                job.percent = percent / 100.0;
                            }
                        }
                        job.events.push(event.clone());
                    }
                    sink_ctx.request_repaint();
                },
                cancel,
            );
            let parts: Vec<(String, Work)> = match action {
                Action::Install(requests, tools) => requests
                    .into_iter()
                    .map(|(request, update_mod)| {
                        let options = Options {
                            update_mod,
                            update_tools: tools.clone(),
                            ..options.clone()
                        };
                        let label = crate::detection::label_for(
                            &request.target,
                            request.app.as_deref(),
                            &crate::definitions::get().find_mod(&request.mod_id).map_or(String::new(), |item| item.label.clone()),
                            &[],
                        );
                        (label, Box::new(move |progress: &Progress| engine::install_new(&request, &options, progress)) as Work)
                    })
                    .collect(),
                Action::Run(tasks, tools) => tasks
                    .into_iter()
                    .map(|task| {
                        let options = Options {
                            update_mod: task.update_mod,
                            force: task.force,
                            update_tools: tools.clone(),
                            ..options.clone()
                        };
                        let work = move |progress: &Progress| match task.operation {
                            Operation::UpdateTools => engine::finish(crate::environment::update_tools(&options, progress), None, progress),
                            operation => engine::run(operation, &task.id, &options, progress),
                        };
                        (task.label, Box::new(work) as Work)
                    })
                    .collect(),
                Action::Recover(id, choice) => {
                    let (options, extra) = (options.clone(), extra.clone());
                    let work = move |progress: &Progress| engine::recover(&id, &engine::source_roots(&engine::detect(&extra)), choice, &options, progress);
                    vec![(tr("Recovery").to_string(), Box::new(work) as Work)]
                }
                Action::SelfUpdate => {
                    let options = options.clone();
                    vec![(
                        tr("Installation manager").to_string(),
                        Box::new(move |progress: &Progress| engine::finish(crate::update::self_update(&options, progress), None, progress)) as Work,
                    )]
                }
            };
            let total = parts.len();
            for (index, (label, work)) in parts.into_iter().enumerate() {
                if let Ok(mut state) = shared.lock()
                    && let Some(job) = state.job.as_mut()
                {
                    let label = language::label(&label);
                    job.part = if total > 1 {
                        tf("{0} of {1}: {2}", &[&(index + 1).to_string(), &total.to_string(), &label])
                    } else {
                        label
                    };
                    job.percent = 0.0;
                }
                let outcome = work(&progress);
                let stop = progress.cancelled();
                if let Ok(mut state) = shared.lock()
                    && let Some(job) = state.job.as_mut()
                {
                    job.outcomes.push(outcome);
                }
                if stop {
                    break;
                }
            }
            let detection = engine::detect(&extra);
            let cases = care::interrupted(&detection);
            if let Ok(mut state) = shared.lock() {
                state.cases = cases;
                if let Some(job) = state.job.as_mut() {
                    job.running = false;
                    job.show_details |= !job.cancel.load(Ordering::Relaxed) && job.outcomes.iter().any(|outcome| !outcome.ok);
                    job.percent = 1.0;
                }
                state.detection = Some(detection.clone());
                state.items = None;
                state.generation += 1;
            }
            ctx.request_repaint();
            compare_versions(&shared, &detection, &release, &ctx);
        });
    }

    pub fn open_link(&mut self, ctx: &egui::Context, page: Page) {
        if page == Page::Privacy {
            self.privacy.open(self.page);
            privacy::measure(&self.shared, ctx, None);
        }
        if page == Page::Diagnosis {
            care::look(self, ctx);
        }
        self.go(page);
    }

    pub fn go(&mut self, page: Page) {
        self.page = page;
        self.visit += 1;
        self.notice = None;
    }

    pub fn restart_clients(&mut self, ctx: &egui::Context, clients: Vec<crate::detection::clients::Client>) {
        let options = Options { restart: true, ..self.options() };
        if let Ok(mut state) = self.shared.lock()
            && let Some(job) = state.job.as_mut()
        {
            job.restarted = true;
        }
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            crate::installation::connect::restart(&clients.iter().collect::<Vec<_>>(), &options, &Progress::quiet());
            ctx.request_repaint();
        });
    }

    fn fit_screen(&mut self, ctx: &egui::Context) {
        let Some(screen) = ctx.input(|input| input.viewport().monitor_size).filter(|_| !self.fitted) else {
            return;
        };
        self.fitted = true;
        if let Some(size) = fitting(screen) {
            ctx.send_viewport_cmd(ViewportCommand::InnerSize(size));
            ctx.send_viewport_cmd(ViewportCommand::OuterPosition(egui::pos2(((screen.x - size.x) / 2.0).max(0.0), 0.0)));
        }
    }

    fn answer_call(&mut self, ctx: &egui::Context) {
        let detecting = self.shared.lock().is_ok_and(|state| state.detecting);
        if detecting || !self.called.swap(false, Ordering::Relaxed) {
            return;
        }
        ctx.send_viewport_cmd(ViewportCommand::Minimized(false));
        ctx.send_viewport_cmd(ViewportCommand::Focus);
        let request = single::take_request();
        let free = self.shared.lock().is_ok_and(|mut state| {
            let free = request.is_some() && state.job.as_ref().is_none_or(|job| !job.running);
            if free {
                state.job = None;
                state.detection = None;
            }
            free
        });
        if free {
            self.extra_folders.extend(request.as_ref().and_then(|request| request.arguments.source_path.clone()));
            self.request = request;
            self.confirm = None;
            self.go(Page::Home);
            self.refresh(ctx);
        }
    }

    fn follow_job(&mut self, detection: &Detection) {
        let Some((outcomes, ids)) = self.shared.lock().ok().and_then(|mut state| {
            let job = state.job.as_mut().filter(|job| !job.running && !job.followed)?;
            job.followed = true;
            Some((job.outcomes.clone(), pages::browser_ids(&job.outcomes, detection)))
        }) else {
            return;
        };
        if ids.is_empty() || ids.len() < outcomes.len() {
            return;
        }
        if let Ok(mut state) = self.shared.lock() {
            state.job = None;
        }
        self.confirm = None;
        for candidate in &mut self.candidates {
            candidate.selected = false;
        }
        let result = outcomes.into_iter().flat_map(|outcome| outcome.notes).collect();
        browser::open(self, detection, ids, result, Page::Home);
    }

    fn handle_request(&mut self, detection: &Detection) {
        let Some(request) = self.request.take() else { return };
        let arguments = &request.arguments;
        let id = arguments.installation_id.clone().or_else(|| {
            let root = arguments.source_path.as_ref()?;
            detection
                .find_by_source(root, arguments.target.as_deref()?, arguments.app.as_deref())
                .map(|item| item.id.clone())
        });
        let operation = match request.command.as_str() {
            "update" => Some(Operation::Update),
            "repair" => Some(Operation::Repair),
            "rollback" => Some(Operation::Rollback),
            "update-mod" => Some(Operation::UpdateMod),
            "uninstall" => Some(Operation::Uninstall),
            _ => None,
        };
        if let Some(operation) = operation {
            match id.and_then(|id| detection.find(&id).cloned()) {
                Some(installation) => {
                    self.settings.hide_unused &= installation.is_used();
                    self.chosen.clear();
                    if arguments.with_mod_update {
                        self.chosen.insert(check::mod_key(&installation.source.root));
                    }
                    match operation {
                        Operation::Update => {
                            self.chosen.insert(check::plugin_key(&installation.id));
                            self.go(Page::Updates);
                        }
                        Operation::Repair => {
                            self.maintain = Some(installation.id);
                            self.maintain_operation = operation;
                            pages::offer(self, detection, Page::Home);
                        }
                        _ => pages::ask(self, detection, operation, &[installation], Page::Home),
                    }
                }
                None => self.notice = Some((tr("The installation named on the command line was not found.").into(), false)),
            }
        } else if request.command == "update-tools" {
            self.go(Page::Updates);
        } else if request.command == "recover" {
            self.case = arguments.transaction.clone();
            self.keep_files = arguments.keep_current;
            self.go(Page::Recovery);
        } else if request.command == "self-update" {
            pages::ask_self_update(self, Page::Home);
        } else if request.command == "install" {
            self.go(Page::Targets);
        } else if request.command == "manage" {
            self.go(Page::Maintain);
            self.reveal_maintain = id.is_some();
            self.settings.hide_unused &= id.as_ref().and_then(|id| detection.find(id)).is_none_or(|item| item.is_used());
            self.maintain = id;
        }
    }

    pub fn save_settings(&mut self) {
        let _ = save_settings(&self.settings);
    }
}

fn compare_versions(shared: &Mutex<Shared>, detection: &Detection, release: &ReleaseSource, ctx: &egui::Context) {
    let latest = release.latest();
    if let Ok(mut state) = shared.lock() {
        state.latest = Some(latest.clone());
    }
    ctx.request_repaint();
    let items = check::check(detection, &latest, release);
    if let Ok(mut state) = shared.lock() {
        state.items = Some(items);
    }
    ctx.request_repaint();
}

fn is_dark(settings: &Settings, ctx: &egui::Context) -> bool {
    match settings.theme.as_str() {
        "dark" => true,
        "light" => false,
        _ => ctx.system_theme().map_or_else(crate::platform::apps_use_dark_theme, |theme| theme == egui::Theme::Dark),
    }
}

impl eframe::App for App {
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        let dark = is_dark(&self.settings, &ctx);
        if self.palette.dark != dark {
            self.palette = theme::palette(dark);
            theme::apply(&ctx, &self.palette);
        }
        let palette = self.palette;
        self.fit_screen(&ctx);
        self.answer_call(&ctx);
        if let Some(detection) = self.shared.lock().ok().and_then(|state| state.detection.clone()) {
            self.follow_job(&detection);
        }
        let checked = self.shared.lock().map_or(None, |state| state.items.as_ref().map(|items| pages::available(items)));
        if let Some(available) = checked {
            self.chosen.retain(|key| available.contains(key));
        }
        let (detection, generation, running) = self.shared.lock().map_or((None, 0, None), |state| {
            (state.detection.clone(), state.generation, state.job.as_ref().map(|job| job.running))
        });
        if let Some(detection) = &detection {
            if self.candidates_generation != generation {
                self.candidates = pages::candidates(detection, &self.candidates);
                self.candidates_generation = generation;
            }
            self.handle_request(detection);
        }
        if running == Some(true) && ctx.input(|input| input.viewport().close_requested()) {
            ctx.send_viewport_cmd(ViewportCommand::CancelClose);
            self.cancel_job();
        }
        let area = ui.max_rect();
        let split = area.bottom() - FOOTER_HEIGHT;
        let body = egui::Rect::from_min_max(area.min, egui::pos2(area.right(), split));
        let foot = egui::Rect::from_min_max(egui::pos2(area.left(), split), area.max);
        ui.painter().rect_filled(body, 0.0, palette.body);
        ui.painter().rect_filled(foot, 0.0, palette.footer);
        ui.painter().hline(area.x_range(), split, Stroke::new(1.0, palette.line));
        let inner = body.shrink2(egui::vec2(28.0, 22.0));
        let footer = ui
            .scope_builder(UiBuilder::new().max_rect(inner).id_salt((self.visit, running)), |ui| {
                ui.set_clip_rect(body);
                match (&detection, running) {
                    (_, Some(_)) => pages::job(self, ui, detection.as_ref()),
                    (None, _) => pages::loading(self, ui),
                    (Some(detection), None) => pages::show(self, ui, detection),
                }
            })
            .inner;
        let click = ui
            .scope_builder(UiBuilder::new().max_rect(foot).id_salt("footer"), |ui| {
                egui::Frame::new()
                    .inner_margin(Margin::symmetric(28, 14))
                    .show(ui, |ui| self.footer(ui, &footer, running))
                    .inner
            })
            .inner;
        if let Some(click) = click {
            pages::act(self, &ctx, detection.as_ref(), running, click);
        }
    }
}

impl App {
    fn footer(&mut self, ui: &mut egui::Ui, footer: &Footer, running: Option<bool>) -> Option<Click> {
        let palette = self.palette;
        let mut click = None;
        ui.horizontal(|ui| {
            if self.page == Page::Home && running.is_none() {
                for (label, page) in [
                    (tr("Settings"), Page::Settings),
                    (tr("Privacy & data"), Page::Privacy),
                    (tr("Diagnosis"), Page::Diagnosis),
                    (tr("About"), Page::About),
                ] {
                    if ui.link(label).clicked() {
                        self.open_link(ui.ctx(), page);
                    }
                    ui.add_space(8.0);
                }
            } else if [Page::Setup, Page::Offers, Page::Ready].contains(&self.page) && running.is_none() {
                if ui.link(tr("Privacy & data")).clicked() {
                    self.open_link(ui.ctx(), Page::Privacy);
                }
            } else if running.is_some()
                && let Ok(mut state) = self.shared.lock()
                && let Some(job) = state.job.as_mut()
                && ui.link(if job.show_details { tr("Hide details") } else { tr("Show details") }).clicked()
            {
                job.show_details = !job.show_details;
            }
            let labels = [
                footer.back.then(|| tr("Back")),
                footer.primary.as_ref().map(|(label, _)| label.as_str()),
                footer.cancel.as_ref().map(|(label, _)| label.as_str()),
            ];
            let widths: Vec<f32> = labels.into_iter().flatten().map(|label| theme::button_width(ui, label)).collect();
            let width = widths.iter().sum::<f32>() + widths.len().saturating_sub(1) as f32 * ui.spacing().item_spacing.x;
            ui.add_space((ui.available_width() - width).max(0.0));
            if footer.back && button(ui, &palette, tr("Back"), false, true).clicked() {
                click = Some(Click::Back);
            }
            if let Some((label, enabled)) = &footer.primary
                && button(ui, &palette, label, true, *enabled).clicked()
            {
                click = Some(Click::Primary);
            }
            if let Some((label, enabled)) = &footer.cancel
                && button(ui, &palette, label, false, *enabled).clicked()
            {
                click = Some(Click::Cancel);
            }
        });
        let toggle = theme::enter_starts_default(ui);
        let unfocused = (toggle || ui.memory(|memory| memory.focused().is_none())) && !egui::Popup::is_any_open(ui.ctx());
        if unfocused && click.is_none() {
            let (enter, escape) = ui.input(|input| (input.key_pressed(egui::Key::Enter), input.key_pressed(egui::Key::Escape)));
            if enter && footer.primary.as_ref().is_some_and(|(_, enabled)| *enabled) {
                click = Some(Click::Primary);
            } else if escape && footer.back {
                click = Some(Click::Back);
            }
        }
        click
    }

    pub fn cancel_job(&self) {
        if let Ok(state) = self.shared.lock()
            && let Some(job) = &state.job
        {
            job.cancel.store(true, Ordering::Relaxed);
        }
    }
}

impl App {
    pub fn latest_version(&self) -> Option<String> {
        self.shared
            .lock()
            .ok()
            .and_then(|state| state.latest.as_ref().and_then(|latest| latest.as_ref().ok().map(|release| release.version.clone())))
    }

    pub fn items(&self) -> Option<Vec<Item>> {
        self.shared.lock().ok().and_then(|state| state.items.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_window_fits_on_small_and_scaled_screens() {
        assert_eq!(fitting(egui::vec2(1920.0, 1080.0)), None);
        assert_eq!(fitting(egui::vec2(1366.0, 768.0)), None);
        assert_eq!(fitting(egui::vec2(1366.0 / 1.25, 768.0 / 1.25)).map(|size| size.y.floor()), Some(526.0));
        assert_eq!(fitting(egui::vec2(960.0, 540.0)), Some(egui::vec2(760.0, 452.0)));
        assert_eq!(fitting(egui::vec2(600.0, 300.0)), Some(SMALLEST));
    }
}
