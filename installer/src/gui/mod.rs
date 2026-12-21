// Nexus Realm
// File: gui/mod.rs
// Purpose: The installation manager window: state, background work and the frame around the pages.

mod pages;
pub mod theme;

use crate::cli::Arguments;
use crate::configuration::{Settings, load_settings, save_settings};
use crate::detection::Detection;
use crate::engine::{self, NewTarget, Operation, Options, Outcome};
use crate::logging::{Event, Level, Progress};
use crate::update::release::{Release, ReleaseSource};
use eframe::egui::{self, CornerRadius, Margin, RichText, Stroke};
use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::Instant;
use theme::Palette;

type Work = Box<dyn FnOnce(&Progress) -> Outcome + Send>;

#[derive(Debug, Clone)]
pub struct Request {
    pub command: String,
    pub arguments: Arguments,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Page {
    Welcome,
    Installation,
    Updates,
    Maintenance,
    Uninstall,
    Settings,
    About,
}

impl Page {
    const ALL: [Page; 7] = [
        Page::Welcome,
        Page::Installation,
        Page::Updates,
        Page::Maintenance,
        Page::Uninstall,
        Page::Settings,
        Page::About,
    ];

    fn label(self) -> &'static str {
        match self {
            Page::Welcome => "Welcome",
            Page::Installation => "Installation",
            Page::Updates => "Updates",
            Page::Maintenance => "Maintenance",
            Page::Uninstall => "Uninstall",
            Page::Settings => "Settings",
            Page::About => "About",
        }
    }
}

pub struct Job {
    pub title: String,
    pub running: bool,
    pub events: Vec<Event>,
    pub outcomes: Vec<Outcome>,
    pub percent: f32,
    pub step: String,
    pub part: String,
    pub cancel: Arc<AtomicBool>,
    pub show_details: bool,
}

#[derive(Default)]
pub struct Shared {
    pub detection: Option<Detection>,
    pub detecting: bool,
    pub generation: usize,
    pub latest: Option<Result<Release, String>>,
    pub job: Option<Job>,
}

#[derive(Clone)]
pub enum Action {
    Install(Vec<NewTarget>),
    Run(Operation, Vec<(String, String)>),
    SelfUpdate,
}

pub struct Confirm {
    pub title: String,
    pub lines: Vec<String>,
    pub button: String,
    pub danger: bool,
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
    pub client: Option<String>,
    pub title: String,
    pub meta: String,
    pub chips: Vec<(String, u8)>,
    pub selected: bool,
    pub source: SourceChoice,
    pub installed: Option<String>,
}

pub struct App {
    pub shared: Arc<Mutex<Shared>>,
    pub page: Page,
    pub page_changed: Instant,
    pub palette: Palette,
    pub settings: Settings,
    pub candidates: Vec<Candidate>,
    pub candidates_generation: usize,
    pub selected_updates: BTreeSet<String>,
    pub selected_uninstall: BTreeSet<String>,
    pub close_clients: bool,
    pub restart: bool,
    pub confirm: Option<Confirm>,
    pub request: Option<Request>,
    pub extra_folders: Vec<PathBuf>,
    pub release: ReleaseSource,
    pub notice: Option<(String, bool)>,
}

pub fn run(request: Option<Request>) -> i32 {
    let icon = egui::IconData {
        rgba: theme::icon_rgba(64),
        width: 64,
        height: 64,
    };
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_title("MultiMessageCopy Setup")
            .with_inner_size([980.0, 660.0])
            .with_min_inner_size([760.0, 520.0])
            .with_icon(Arc::new(icon)),
        ..Default::default()
    };
    let result = eframe::run_native(
        "MultiMessageCopy Setup",
        options,
        Box::new(move |creation| Ok(Box::new(App::new(&creation.egui_ctx, request)))),
    );
    if result.is_ok() { 0 } else { 1 }
}

impl App {
    fn new(ctx: &egui::Context, request: Option<Request>) -> Self {
        theme::install_fonts(ctx);
        let settings = load_settings();
        let dark = settings.theme != "light";
        let palette = if dark { theme::DARK } else { theme::LIGHT };
        theme::apply(ctx, &palette, dark);
        let release = request
            .as_ref()
            .and_then(|request| request.arguments.release_api.as_deref())
            .and_then(|api| ReleaseSource::custom(api).ok())
            .unwrap_or_else(ReleaseSource::official);
        let extra_folders = request.as_ref().and_then(|request| request.arguments.source_path.clone()).into_iter().collect();
        let mut app = Self {
            shared: Arc::new(Mutex::new(Shared::default())),
            page: if request.as_ref().is_some_and(|request| request.command == "manage") {
                Page::Maintenance
            } else {
                Page::Welcome
            },
            page_changed: Instant::now(),
            palette,
            settings,
            candidates: Vec::new(),
            candidates_generation: usize::MAX,
            selected_updates: BTreeSet::new(),
            selected_uninstall: BTreeSet::new(),
            close_clients: request.as_ref().is_some_and(|request| request.arguments.close_clients),
            restart: request.as_ref().is_some_and(|request| request.arguments.restart),
            confirm: None,
            request,
            extra_folders,
            release,
            notice: None,
        };
        app.refresh(ctx);
        app.fetch_latest(ctx);
        app
    }

    pub fn refresh(&mut self, ctx: &egui::Context) {
        let shared = self.shared.clone();
        let extra = self.extra_folders.clone();
        let ctx = ctx.clone();
        if let Ok(mut state) = shared.lock() {
            if state.detecting {
                return;
            }
            state.detecting = true;
        }
        std::thread::spawn(move || {
            let detection = engine::detect(&extra);
            if let Ok(mut state) = shared.lock() {
                state.detection = Some(detection);
                state.detecting = false;
                state.generation += 1;
            }
            ctx.request_repaint();
        });
    }

    pub fn fetch_latest(&mut self, ctx: &egui::Context) {
        let shared = self.shared.clone();
        let release = self.release.clone();
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let latest = release.latest();
            if let Ok(mut state) = shared.lock() {
                state.latest = Some(latest);
            }
            ctx.request_repaint();
        });
    }

    pub fn options(&self) -> Options {
        Options {
            close_clients: self.close_clients,
            restart: self.restart,
            allow_downgrade: false,
            force: false,
            release: self.release.clone(),
        }
    }

    pub fn start(&mut self, ctx: &egui::Context, title: String, action: Action) {
        let cancel = Arc::new(AtomicBool::new(false));
        if let Ok(mut state) = self.shared.lock() {
            state.job = Some(Job {
                title,
                running: true,
                events: Vec::new(),
                outcomes: Vec::new(),
                percent: 0.0,
                step: "Starting".into(),
                part: String::new(),
                cancel: cancel.clone(),
                show_details: false,
            });
        }
        let shared = self.shared.clone();
        let options = self.options();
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
                            job.step = event.text.clone();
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
                Action::Install(requests) => requests
                    .into_iter()
                    .map(|request| {
                        let options = options.clone();
                        let label = crate::detection::label_for(
                            &request.target,
                            request.app.as_deref(),
                            &crate::definitions::get().find_mod(&request.mod_id).map_or(String::new(), |item| item.label.clone()),
                            &[],
                        );
                        (label, Box::new(move |progress: &Progress| engine::install_new(&request, &options, progress)) as Work)
                    })
                    .collect(),
                Action::Run(operation, items) => items
                    .into_iter()
                    .map(|(id, label)| {
                        let options = options.clone();
                        (label, Box::new(move |progress: &Progress| engine::run(operation, &id, &options, progress)) as Work)
                    })
                    .collect(),
                Action::SelfUpdate => {
                    let options = options.clone();
                    vec![(
                        "Installation manager".to_string(),
                        Box::new(move |progress: &Progress| engine::finish(crate::update::self_update(&options, progress), None, progress)) as Work,
                    )]
                }
            };
            let total = parts.len();
            for (index, (label, work)) in parts.into_iter().enumerate() {
                if let Ok(mut state) = shared.lock()
                    && let Some(job) = state.job.as_mut()
                {
                    job.part = if total > 1 { format!("{} of {total} · {label}", index + 1) } else { label.clone() };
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
            if let Ok(mut state) = shared.lock() {
                if let Some(job) = state.job.as_mut() {
                    job.running = false;
                    job.percent = 1.0;
                }
                state.detection = Some(detection);
                state.generation += 1;
            }
            ctx.request_repaint();
        });
    }

    pub fn go(&mut self, page: Page) {
        if self.page != page {
            self.page = page;
            self.page_changed = Instant::now();
        }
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
            "uninstall" => Some(Operation::Uninstall),
            _ => None,
        };
        if let Some(operation) = operation {
            match id.and_then(|id| detection.find(&id).cloned()) {
                Some(installation) => self.confirm = Some(pages::confirm_for(operation, &[installation], self.close_clients, self.restart)),
                None => self.notice = Some(("The installation named on the command line was not found.".into(), false)),
            }
        } else if request.command == "self-update" {
            self.confirm = Some(Confirm {
                title: "Update the installation manager?".into(),
                lines: vec!["The newest MultiMessageCopy-Setup.exe is downloaded from GitHub and checked against its checksum.".into()],
                button: "Update".into(),
                danger: false,
                action: Action::SelfUpdate,
            });
        } else if request.command == "install" {
            self.go(Page::Installation);
        }
    }

    fn save_settings(&mut self) {
        let _ = save_settings(&self.settings);
    }
}

impl eframe::App for App {
    fn ui(&mut self, ui: &mut egui::Ui, _frame: &mut eframe::Frame) {
        let ctx = ui.ctx().clone();
        let palette = self.palette;
        let detection = self.shared.lock().ok().and_then(|state| state.detection.clone());
        let generation = self.shared.lock().map(|state| state.generation).unwrap_or(0);
        if let Some(detection) = &detection {
            if self.candidates_generation != generation {
                self.candidates = pages::candidates(detection, &self.candidates);
                self.candidates_generation = generation;
            }
            self.handle_request(detection);
        }
        let updates = self.update_count(detection.as_ref());
        egui::Panel::left("navigation")
            .exact_size(224.0)
            .resizable(false)
            .frame(
                egui::Frame::new()
                    .fill(palette.side)
                    .inner_margin(Margin::symmetric(14, 18))
                    .stroke(Stroke::new(1.0, palette.line)),
            )
            .show(ui, |ui| {
                ui.horizontal(|ui| {
                    theme::logo(ui, 36.0, &palette);
                    ui.vertical(|ui| {
                        ui.add_space(1.0);
                        ui.label(theme::bold("MultiMessageCopy", 15.0));
                        ui.label(RichText::new(format!("Setup {}", crate::VERSION)).size(11.5).color(palette.faint));
                    });
                });
                ui.add_space(18.0);
                let busy = self.shared.lock().map(|state| state.job.as_ref().is_some_and(|job| job.running)).unwrap_or(false);
                for page in Page::ALL {
                    let badge = if page == Page::Updates { Some(updates) } else { None };
                    let response = theme::nav_item(ui, &palette, page.label(), self.page == page, badge);
                    if response.clicked() && !busy {
                        if let Ok(mut state) = self.shared.lock()
                            && state.job.as_ref().is_some_and(|job| !job.running)
                        {
                            state.job = None;
                        }
                        self.go(page);
                    }
                }
                ui.with_layout(egui::Layout::bottom_up(egui::Align::Min), |ui| {
                    ui.label(RichText::new("Unofficial userplugin · Apache-2.0").size(11.0).color(palette.faint));
                    ui.label(RichText::new("Nexus Realm").size(11.0).color(palette.faint));
                });
            });
        egui::CentralPanel::default()
            .frame(egui::Frame::new().fill(palette.bg).inner_margin(Margin::ZERO))
            .show(ui, |ui| {
                let fade = if self.settings.reduce_motion {
                    1.0
                } else {
                    (self.page_changed.elapsed().as_secs_f32() / 0.15).min(1.0)
                };
                if fade < 1.0 {
                    ctx.request_repaint();
                }
                ui.set_opacity(0.35 + 0.65 * fade);
                let has_job = self.shared.lock().map(|state| state.job.is_some()).unwrap_or(false);
                if has_job {
                    pages::job_view(self, ui, &ctx);
                } else {
                    match &detection {
                        None => pages::loading(self, ui),
                        Some(detection) => match self.page {
                            Page::Welcome => pages::welcome(self, ui, &ctx, detection),
                            Page::Installation => pages::installation(self, ui, &ctx, detection),
                            Page::Updates => pages::updates(self, ui, &ctx, detection),
                            Page::Maintenance => pages::maintenance(self, ui, &ctx, detection),
                            Page::Uninstall => pages::uninstall(self, ui, &ctx, detection),
                            Page::Settings => pages::settings(self, ui, &ctx, detection),
                            Page::About => pages::about(self, ui),
                        },
                    }
                }
            });
        pages::confirm_dialog(self, &ctx);
    }
}

impl App {
    pub fn latest_version(&self) -> Option<String> {
        self.shared
            .lock()
            .ok()
            .and_then(|state| state.latest.as_ref().and_then(|latest| latest.as_ref().ok().map(|release| release.version.clone())))
    }

    pub fn update_count(&self, detection: Option<&Detection>) -> usize {
        let (Some(detection), Some(latest)) = (detection, self.latest_version()) else {
            return 0;
        };
        detection
            .installations
            .iter()
            .filter(|item| item.source.has_plugin && matches!(crate::update::compare(item.source.plugin_version.as_deref(), &latest), crate::update::Comparison::Newer))
            .count()
    }

    pub fn frame_header(&self, ui: &mut egui::Ui, title: &str, subtitle: &str) {
        egui::Frame::new()
            .inner_margin(Margin {
                left: 32,
                right: 32,
                top: 26,
                bottom: 8,
            })
            .show(ui, |ui| {
                ui.label(theme::bold(title, 22.0));
                ui.label(RichText::new(subtitle).size(13.5).color(self.palette.muted));
            });
    }
}

pub fn bar(palette: &Palette, ui: &mut egui::Ui, content: impl FnOnce(&mut egui::Ui)) {
    {
        egui::Frame::new()
            .fill(palette.surface)
            .stroke(Stroke::new(1.0, palette.line))
            .corner_radius(CornerRadius::ZERO)
            .inner_margin(Margin::symmetric(32, 12))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(content);
            });
    }
}
