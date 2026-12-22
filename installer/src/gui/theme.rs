// Nexus Realm
// File: gui/theme.rs
// Purpose: The Windows look: system colors, accent and fonts, and the controls that follow them.

use eframe::egui::text::{LayoutJob, TextFormat, TextWrapping};
use eframe::egui::{
    self, Align2, Color32, CornerRadius, FontData, FontDefinitions, FontFamily, FontId, Margin, Pos2, Rect, Response, RichText, Role, Sense, Stroke, StrokeKind, Ui, Vec2,
    WidgetInfo, vec2,
};
use std::sync::Arc;

const RADIUS: CornerRadius = CornerRadius::same(4);
pub const BUTTON: Vec2 = vec2(104.0, 32.0);

#[derive(Clone, Copy, PartialEq)]
pub struct Palette {
    pub dark: bool,
    pub body: Color32,
    pub footer: Color32,
    pub field: Color32,
    pub control: Color32,
    pub control_hover: Color32,
    pub control_line: Color32,
    pub hover: Color32,
    pub line: Color32,
    pub text: Color32,
    pub secondary: Color32,
    pub disabled: Color32,
    pub mark_line: Color32,
    pub accent: Color32,
    pub on_accent: Color32,
    pub good: Color32,
    pub warn: Color32,
    pub bad: Color32,
}

pub fn palette(dark: bool) -> Palette {
    let shade = |index: usize, fallback: Color32| crate::platform::accent_shade(index).map_or(fallback, |[r, g, b]| Color32::from_rgb(r, g, b));
    if dark {
        let accent = shade(1, Color32::from_rgb(96, 205, 255));
        Palette {
            dark,
            body: Color32::from_rgb(43, 43, 43),
            footer: Color32::from_rgb(32, 32, 32),
            field: Color32::from_rgb(37, 37, 37),
            control: Color32::from_rgb(55, 55, 55),
            control_hover: Color32::from_rgb(61, 61, 61),
            control_line: Color32::from_rgb(70, 70, 70),
            hover: Color32::from_rgb(52, 52, 52),
            line: Color32::from_rgb(60, 60, 60),
            text: Color32::WHITE,
            secondary: Color32::from_rgb(200, 200, 200),
            disabled: Color32::from_rgb(125, 125, 125),
            mark_line: Color32::from_rgb(154, 154, 154),
            on_accent: readable_on(accent),
            accent,
            good: Color32::from_rgb(108, 203, 95),
            warn: Color32::from_rgb(252, 225, 0),
            bad: Color32::from_rgb(255, 153, 164),
        }
    } else {
        let accent = shade(4, Color32::from_rgb(0, 95, 184));
        Palette {
            dark,
            body: Color32::WHITE,
            footer: Color32::from_rgb(243, 243, 243),
            field: Color32::WHITE,
            control: Color32::from_rgb(253, 253, 253),
            control_hover: Color32::from_rgb(245, 245, 245),
            control_line: Color32::from_rgb(208, 208, 208),
            hover: Color32::from_rgb(243, 243, 243),
            line: Color32::from_rgb(225, 225, 225),
            text: Color32::from_rgb(27, 27, 27),
            secondary: Color32::from_rgb(93, 93, 93),
            disabled: Color32::from_rgb(154, 154, 154),
            mark_line: Color32::from_rgb(134, 134, 134),
            on_accent: readable_on(accent),
            accent,
            good: Color32::from_rgb(15, 123, 15),
            warn: Color32::from_rgb(157, 93, 0),
            bad: Color32::from_rgb(196, 43, 28),
        }
    }
}

fn readable_on(color: Color32) -> Color32 {
    let light = 0.299 * f32::from(color.r()) + 0.587 * f32::from(color.g()) + 0.114 * f32::from(color.b());
    if light > 150.0 { Color32::BLACK } else { Color32::WHITE }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Icon {
    Install,
    Update,
    Repair,
    Uninstall,
    Next,
    Done,
    Info,
    Warning,
    Failed,
}

impl Icon {
    fn glyph(self) -> &'static str {
        match self {
            Self::Install => "\u{e896}",
            Self::Update => "\u{e895}",
            Self::Repair => "\u{e90f}",
            Self::Uninstall => "\u{e74d}",
            Self::Next => "\u{e76c}",
            Self::Done => "\u{e930}",
            Self::Info => "\u{e946}",
            Self::Warning => "\u{e7ba}",
            Self::Failed => "\u{ea39}",
        }
    }
}

fn icons() -> FontFamily {
    FontFamily::Name("icons".into())
}

fn semibold() -> FontFamily {
    FontFamily::Name("semibold".into())
}

type FontFiles = &'static [(&'static str, u32)];

fn script_fonts(language: &str) -> (FontFiles, FontFiles) {
    match language {
        "ja" => (&[("YuGothM.ttc", 1), ("meiryo.ttc", 2)], &[("YuGothB.ttc", 2), ("meiryob.ttc", 2)]),
        "ko" => (&[("malgun.ttf", 0)], &[("malgunbd.ttf", 0)]),
        "zh-CN" => (&[("msyh.ttc", 1)], &[("msyhbd.ttc", 1)]),
        "zh-TW" => (&[("msjh.ttc", 1)], &[("msjhbd.ttc", 1)]),
        "th" => (&[("LeelawUI.ttf", 0)], &[("LeelaUIb.ttf", 0)]),
        "hi" => (&[("Nirmala.ttc", 0), ("Nirmala.ttf", 0)], &[("Nirmala.ttc", 1), ("NirmalaB.ttf", 0)]),
        _ => (&[], &[]),
    }
}

pub fn install_fonts(ctx: &egui::Context) {
    let mut fonts = FontDefinitions::default();
    let windows = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
    let folder = std::path::Path::new(&windows).join("Fonts");
    let (script, script_bold) = script_fonts(crate::language::current());
    let mut fallback = fonts.families.get(&FontFamily::Proportional).cloned().unwrap_or_default();
    let mut load = |name: &str, files: &[(&str, u32)]| {
        let bytes = files.iter().find_map(|(file, index)| Some((std::fs::read(folder.join(file)).ok()?, *index)));
        let found = bytes.is_some();
        if let Some((bytes, index)) = bytes {
            fonts.font_data.insert(
                name.into(),
                Arc::new(FontData {
                    index,
                    ..FontData::from_owned(bytes)
                }),
            );
        }
        found
    };
    let has_text = load("text", &[("segoeui.ttf", 0)]);
    let has_semibold = load("semibold", &[("seguisb.ttf", 0), ("segoeuib.ttf", 0)]);
    let has_mono = load("mono", &[("consola.ttf", 0)]);
    let has_symbols = load("symbols", &[("seguisym.ttf", 0)]);
    let has_icons = load("icons", &[("SegoeIcons.ttf", 0), ("segmdl2.ttf", 0)]);
    let has_script = load("script", script);
    let has_script_bold = load("script-bold", script_bold);
    if has_symbols {
        fallback.insert(0, "symbols".into());
    }
    let bold_fallback = if has_script_bold { "script-bold" } else { "script" };
    let mut bold = fallback.clone();
    if has_script {
        fallback.insert(0, "script".into());
        bold.insert(0, bold_fallback.into());
    }
    let family = |found: bool, name: &str| {
        let mut list = if name == "semibold" { bold.clone() } else { fallback.clone() };
        if found {
            list.insert(0, name.into());
        }
        list
    };
    let text = family(has_text, "text");
    fonts.families.insert(semibold(), family(has_semibold, "semibold"));
    fonts.families.insert(icons(), family(has_icons, "icons"));
    fonts.families.insert(FontFamily::Monospace, family(has_mono, "mono"));
    fonts.families.insert(FontFamily::Proportional, text);
    ctx.set_fonts(fonts);
}

pub fn apply(ctx: &egui::Context, palette: &Palette) {
    ctx.set_theme(if palette.dark { egui::Theme::Dark } else { egui::Theme::Light });
    ctx.all_styles_mut(|style| {
        let visuals = &mut style.visuals;
        visuals.panel_fill = palette.body;
        visuals.window_fill = palette.body;
        visuals.extreme_bg_color = palette.field;
        visuals.override_text_color = Some(palette.text);
        visuals.hyperlink_color = palette.accent;
        visuals.selection.bg_fill = palette.accent.gamma_multiply(0.35);
        visuals.selection.stroke = Stroke::new(1.0, palette.text);
        visuals.window_corner_radius = CornerRadius::same(8);
        visuals.menu_corner_radius = CornerRadius::same(8);
        visuals.window_stroke = Stroke::new(1.0, palette.line);
        visuals.button_frame = true;
        for widget in [
            &mut visuals.widgets.inactive,
            &mut visuals.widgets.hovered,
            &mut visuals.widgets.active,
            &mut visuals.widgets.noninteractive,
            &mut visuals.widgets.open,
        ] {
            widget.corner_radius = RADIUS;
            widget.expansion = 0.0;
            widget.bg_stroke = Stroke::new(1.0, palette.control_line);
            widget.fg_stroke = Stroke::new(1.0, palette.text);
            widget.weak_bg_fill = palette.control;
            widget.bg_fill = palette.control;
        }
        visuals.widgets.hovered.weak_bg_fill = palette.control_hover;
        visuals.widgets.hovered.bg_fill = palette.control_hover;
        visuals.widgets.active.weak_bg_fill = palette.hover;
        visuals.widgets.active.fg_stroke.color = palette.secondary;
        visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0, palette.line);
        style.spacing.item_spacing = vec2(8.0, 6.0);
        style.spacing.button_padding = vec2(11.0, 5.0);
        style.spacing.interact_size.y = 32.0;
        style.spacing.scroll = egui::style::ScrollStyle::thin();
        for (kind, font) in [
            (egui::TextStyle::Body, FontId::proportional(14.0)),
            (egui::TextStyle::Button, FontId::proportional(14.0)),
            (egui::TextStyle::Small, FontId::proportional(12.0)),
            (egui::TextStyle::Monospace, FontId::monospace(12.0)),
            (egui::TextStyle::Heading, FontId::new(20.0, semibold())),
        ] {
            style.text_styles.insert(kind, font);
        }
    });
}

pub fn strong(text: impl Into<String>, size: f32) -> RichText {
    RichText::new(text).family(semibold()).size(size)
}

pub fn caption(palette: &Palette, text: impl Into<String>) -> RichText {
    RichText::new(text).size(12.0).color(palette.secondary)
}

fn focus_ring(ui: &Ui, response: &Response, palette: &Palette, rect: Rect) {
    if response.has_focus() {
        ui.painter().rect_stroke(rect, RADIUS, Stroke::new(2.0, palette.text), StrokeKind::Inside);
    }
}

fn paint_line(ui: &Ui, position: Pos2, width: f32, text: &str, font: FontId, color: Color32) -> bool {
    let mut job = LayoutJob::single_section(text.to_string(), TextFormat::simple(font, color));
    job.wrap = TextWrapping::truncate_at_width(width.max(0.0));
    let galley = ui.painter().layout_job(job);
    let elided = galley.elided;
    ui.painter().galley(position, galley, color);
    elided
}

pub fn button_width(ui: &Ui, label: &str) -> f32 {
    let text = ui.painter().layout_no_wrap(label.to_string(), egui::TextStyle::Button.resolve(ui.style()), Color32::WHITE);
    (text.size().x + 2.0 * ui.spacing().button_padding.x).max(BUTTON.x)
}

pub fn button(ui: &mut Ui, palette: &Palette, label: &str, primary: bool, enabled: bool) -> Response {
    ui.scope(|ui| {
        if primary && enabled {
            let widgets = &mut ui.visuals_mut().widgets;
            for (widget, strength) in [(&mut widgets.inactive, 1.0), (&mut widgets.hovered, 0.9), (&mut widgets.active, 0.8)] {
                widget.weak_bg_fill = blend(palette.body, palette.accent, strength);
                widget.bg_stroke = Stroke::NONE;
            }
        }
        let text = RichText::new(label).color(match (primary, enabled) {
            (_, false) => palette.disabled,
            (true, true) => palette.on_accent,
            _ => palette.text,
        });
        let response = ui.add_enabled(enabled, egui::Button::new(text).min_size(BUTTON));
        focus_ring(ui, &response, palette, response.rect);
        response
    })
    .inner
}

pub fn blend(base: Color32, top: Color32, amount: f32) -> Color32 {
    let mix = |a: u8, b: u8| (f32::from(a) * (1.0 - amount) + f32::from(b) * amount) as u8;
    Color32::from_rgb(mix(base.r(), top.r()), mix(base.g(), top.g()), mix(base.b(), top.b()))
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Mark {
    Check(bool),
    Radio(bool),
}

fn paint_mark(ui: &Ui, palette: &Palette, center: Pos2, mark: Mark, enabled: bool) {
    let painter = ui.painter();
    let on = matches!(mark, Mark::Check(true) | Mark::Radio(true));
    let fill = if enabled { palette.accent } else { palette.disabled };
    let line = Stroke::new(1.0, if enabled { palette.mark_line } else { palette.line });
    match mark {
        Mark::Check(_) => {
            let shape = Rect::from_center_size(center, Vec2::splat(18.0));
            if on {
                painter.rect_filled(shape, RADIUS, fill);
                let points = [center + vec2(-4.5, 0.0), center + vec2(-1.5, 3.2), center + vec2(4.6, -3.4)];
                painter.line(points.to_vec(), Stroke::new(1.6, palette.on_accent));
            } else {
                painter.rect(shape, RADIUS, palette.field, line, StrokeKind::Inside);
            }
        }
        Mark::Radio(_) => {
            if on {
                painter.circle_filled(center, 9.0, fill);
                painter.circle_filled(center, 4.0, palette.on_accent);
            } else {
                painter.circle(center, 8.5, palette.field, line);
            }
        }
    }
}

pub fn option(ui: &mut Ui, palette: &Palette, mark: Mark, enabled: bool, label: &str) -> bool {
    let galley = ui
        .painter()
        .layout(label.to_string(), FontId::proportional(14.0), palette.text, ui.available_width() - 32.0);
    let (rect, response) = ui.allocate_exact_size(
        vec2(galley.size().x + 32.0, (galley.size().y + 6.0).max(28.0)),
        if enabled { Sense::click() } else { Sense::hover() },
    );
    describe(&response, mark, enabled, label);
    paint_mark(ui, palette, Pos2::new(rect.left() + 10.0, rect.center().y + 1.0), mark, enabled);
    ui.painter().galley(
        Pos2::new(rect.left() + 28.0, rect.center().y - galley.size().y / 2.0),
        galley,
        if enabled { palette.text } else { palette.disabled },
    );
    focus_ring(ui, &response, palette, rect);
    toggled(ui, response)
}

fn default_key() -> egui::Id {
    egui::Id::unique("enter-starts-default")
}

fn toggled(ui: &Ui, response: Response) -> bool {
    let focused = ui.memory(|memory| memory.focused() == Some(response.id));
    if focused {
        ui.data_mut(|data| data.insert_temp(default_key(), true));
    }
    response.clicked() && !(focused && ui.input(|input| input.key_pressed(egui::Key::Enter)))
}

pub fn enter_starts_default(ui: &Ui) -> bool {
    ui.data_mut(|data| data.remove_temp::<bool>(default_key())).unwrap_or(false)
}

fn describe(response: &Response, mark: Mark, enabled: bool, label: &str) {
    response.widget_info(|| match mark {
        Mark::Check(on) => WidgetInfo::selected(Role::CheckBox, enabled, on, label),
        Mark::Radio(on) => WidgetInfo::selected(Role::RadioButton, enabled, on, label),
    });
}

pub struct Row<'a> {
    pub mark: Mark,
    pub enabled: bool,
    pub title: &'a str,
    pub detail: &'a str,
    pub right: &'a str,
}

pub fn list_row(ui: &mut Ui, palette: &Palette, row: &Row) -> bool {
    let (rect, response) = ui.allocate_exact_size(vec2(ui.available_width(), 48.0), if row.enabled { Sense::click() } else { Sense::hover() });
    describe(&response, row.mark, row.enabled, &format!("{}, {}, {}", row.title, row.right, row.detail));
    if row.enabled && response.hovered() {
        ui.painter().rect_filled(rect.shrink2(vec2(4.0, 2.0)), RADIUS, palette.hover);
    }
    paint_mark(ui, palette, Pos2::new(rect.left() + 22.0, rect.center().y), row.mark, row.enabled);
    let (main, side) = if row.enabled {
        (palette.text, palette.secondary)
    } else {
        (palette.disabled, palette.disabled)
    };
    let right = ui.painter().layout_no_wrap(row.right.to_string(), FontId::proportional(12.0), side);
    let left = rect.left() + 44.0;
    let width = rect.right() - 16.0 - right.size().x - 16.0 - left;
    ui.painter()
        .galley(Pos2::new(rect.right() - 16.0 - right.size().x, rect.center().y - right.size().y / 2.0), right, side);
    paint_line(ui, Pos2::new(left, rect.top() + 6.0), width, row.title, FontId::proportional(14.0), main);
    let elided = paint_line(ui, Pos2::new(left, rect.top() + 26.0), width, row.detail, FontId::proportional(12.0), side);
    focus_ring(ui, &response, palette, rect.shrink(1.0));
    let response = if elided { response.on_hover_text(row.detail) } else { response };
    toggled(ui, response)
}

pub fn status_row(ui: &mut Ui, palette: &Palette, icon: Icon, title: &str, detail: &str, right: &str) {
    let (rect, response) = ui.allocate_exact_size(vec2(ui.available_width(), 48.0), Sense::hover());
    response.widget_info(|| WidgetInfo::labeled(Role::Label, true, format!("{title}, {right}, {detail}")));
    let tint = if icon == Icon::Done { palette.good } else { palette.accent };
    ui.painter().text(
        Pos2::new(rect.left() + 22.0, rect.center().y),
        Align2::CENTER_CENTER,
        icon.glyph(),
        FontId::new(16.0, icons()),
        tint,
    );
    let right = ui.painter().layout_no_wrap(right.to_string(), FontId::proportional(12.0), palette.secondary);
    let left = rect.left() + 44.0;
    let width = rect.right() - 32.0 - right.size().x - left;
    ui.painter().galley(
        Pos2::new(rect.right() - 16.0 - right.size().x, rect.center().y - right.size().y / 2.0),
        right,
        palette.secondary,
    );
    paint_line(ui, Pos2::new(left, rect.top() + 6.0), width, title, FontId::proportional(14.0), palette.text);
    if paint_line(ui, Pos2::new(left, rect.top() + 26.0), width, detail, FontId::proportional(12.0), palette.secondary) {
        response.on_hover_text(detail);
    }
}

pub fn list_group(ui: &mut Ui, palette: &Palette, label: &str) {
    let (rect, _) = ui.allocate_exact_size(vec2(ui.available_width(), 28.0), Sense::hover());
    ui.painter().text(
        Pos2::new(rect.left() + 13.0, rect.bottom() - 4.0),
        Align2::LEFT_BOTTOM,
        label,
        FontId::new(12.0, semibold()),
        palette.secondary,
    );
}

pub fn list_box(ui: &mut Ui, palette: &Palette, height: f32, content: impl FnOnce(&mut Ui)) {
    list_frame(ui, palette, |ui| {
        egui::ScrollArea::vertical().max_height(height).auto_shrink([false, true]).show(ui, content);
    });
}

pub fn list_frame(ui: &mut Ui, palette: &Palette, content: impl FnOnce(&mut Ui)) {
    egui::Frame::new()
        .fill(palette.field)
        .stroke(Stroke::new(1.0, palette.line))
        .corner_radius(RADIUS)
        .inner_margin(Margin::symmetric(0, 4))
        .show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.spacing_mut().item_spacing = Vec2::ZERO;
            content(ui);
        });
}

pub fn command(ui: &mut Ui, palette: &Palette, icon: Icon, title: &str, detail: &str, enabled: bool) -> Response {
    let (rect, response) = ui.allocate_exact_size(vec2(ui.available_width(), 58.0), if enabled { Sense::click() } else { Sense::hover() });
    response.widget_info(|| WidgetInfo::labeled(Role::Button, enabled, format!("{title}. {detail}")));
    let painter = ui.painter();
    if enabled && response.hovered() {
        painter.rect_filled(rect, RADIUS, palette.hover);
    }
    let (main, side, tint) = if enabled {
        (palette.text, palette.secondary, palette.accent)
    } else {
        (palette.disabled, palette.disabled, palette.disabled)
    };
    painter.text(
        Pos2::new(rect.left() + 24.0, rect.center().y),
        Align2::CENTER_CENTER,
        icon.glyph(),
        FontId::new(20.0, icons()),
        tint,
    );
    painter.text(
        Pos2::new(rect.right() - 18.0, rect.center().y),
        Align2::CENTER_CENTER,
        Icon::Next.glyph(),
        FontId::new(12.0, icons()),
        side,
    );
    let width = rect.width() - 52.0 - 40.0;
    paint_line(ui, Pos2::new(rect.left() + 52.0, rect.top() + 10.0), width, title, FontId::proportional(15.0), main);
    paint_line(ui, Pos2::new(rect.left() + 52.0, rect.top() + 32.0), width, detail, FontId::proportional(12.0), side);
    focus_ring(ui, &response, palette, rect);
    response
}

pub fn message(ui: &mut Ui, palette: &Palette, icon: Icon, text: &str) {
    let color = match icon {
        Icon::Done => palette.good,
        Icon::Warning => palette.warn,
        Icon::Failed => palette.bad,
        _ => palette.accent,
    };
    ui.horizontal_top(|ui| {
        let (rect, _) = ui.allocate_exact_size(vec2(18.0, 20.0), Sense::hover());
        ui.painter()
            .text(rect.center() + vec2(0.0, 1.0), Align2::CENTER_CENTER, icon.glyph(), FontId::new(16.0, icons()), color);
        ui.add(egui::Label::new(text).wrap());
    });
}

pub fn progress_bar(ui: &mut Ui, palette: &Palette, value: Option<f32>) {
    let (rect, response) = ui.allocate_exact_size(vec2(ui.available_width(), 4.0), Sense::hover());
    response.widget_info(|| WidgetInfo::labeled(Role::ProgressIndicator, true, value.map_or(String::new(), |value| format!("{:.0} %", value * 100.0))));
    let round = CornerRadius::same(2);
    ui.painter().rect_filled(rect, round, blend(palette.body, palette.mark_line, 0.45));
    let part = match value {
        Some(value) => Rect::from_min_size(rect.min, vec2(rect.width() * value.clamp(0.0, 1.0), rect.height())),
        None => {
            ui.ctx().request_repaint();
            let width = rect.width() * 0.3;
            let phase = (ui.input(|input| input.time) / 1.6).fract() as f32;
            Rect::from_min_size(Pos2::new(rect.left() - width + phase * (rect.width() + width), rect.top()), vec2(width, rect.height())).intersect(rect)
        }
    };
    ui.painter().rect_filled(part, round, palette.accent);
}

pub fn combo_icon(ui: &Ui, rect: Rect, _: &egui::style::WidgetVisuals, _: bool) {
    ui.painter()
        .text(rect.center(), Align2::CENTER_CENTER, "\u{e70d}", FontId::new(10.0, icons()), ui.visuals().text_color());
}
