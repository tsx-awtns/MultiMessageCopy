// Nexus Realm
// File: gui/theme.rs
// Purpose: The MultiMessageCopy look: colors for dark and light mode, system fonts, the logo and the custom controls.

use eframe::egui::{self, Color32, CornerRadius, FontData, FontDefinitions, FontFamily, Margin, Pos2, Rect, Response, RichText, Sense, Stroke, StrokeKind, Ui, Vec2, WidgetInfo};
use std::sync::Arc;

#[derive(Clone, Copy)]
pub struct Palette {
    pub bg: Color32,
    pub side: Color32,
    pub surface: Color32,
    pub card: Color32,
    pub card_hover: Color32,
    pub line: Color32,
    pub text: Color32,
    pub muted: Color32,
    pub faint: Color32,
    pub accent: Color32,
    pub accent_soft: Color32,
    pub accent_text: Color32,
    pub on_accent: Color32,
    pub good: Color32,
    pub warn: Color32,
    pub bad: Color32,
    pub log: Color32,
}

pub const DARK: Palette = Palette {
    bg: Color32::from_rgb(14, 12, 20),
    side: Color32::from_rgb(19, 16, 27),
    surface: Color32::from_rgb(26, 22, 36),
    card: Color32::from_rgb(33, 28, 46),
    card_hover: Color32::from_rgb(41, 35, 58),
    line: Color32::from_rgb(47, 40, 66),
    text: Color32::from_rgb(236, 233, 245),
    muted: Color32::from_rgb(156, 150, 173),
    faint: Color32::from_rgb(109, 103, 128),
    accent: Color32::from_rgb(139, 92, 246),
    accent_soft: Color32::from_rgba_premultiplied(22, 15, 39, 41),
    accent_text: Color32::from_rgb(196, 181, 253),
    on_accent: Color32::WHITE,
    good: Color32::from_rgb(52, 211, 153),
    warn: Color32::from_rgb(251, 191, 36),
    bad: Color32::from_rgb(248, 113, 113),
    log: Color32::from_rgb(11, 10, 16),
};

pub const LIGHT: Palette = Palette {
    bg: Color32::from_rgb(248, 246, 252),
    side: Color32::from_rgb(240, 236, 249),
    surface: Color32::from_rgb(244, 241, 251),
    card: Color32::WHITE,
    card_hover: Color32::from_rgb(246, 242, 255),
    line: Color32::from_rgb(222, 215, 238),
    text: Color32::from_rgb(28, 24, 40),
    muted: Color32::from_rgb(96, 89, 116),
    faint: Color32::from_rgb(138, 131, 158),
    accent: Color32::from_rgb(124, 58, 237),
    accent_soft: Color32::from_rgba_premultiplied(19, 9, 36, 30),
    accent_text: Color32::from_rgb(109, 40, 217),
    on_accent: Color32::WHITE,
    good: Color32::from_rgb(5, 150, 105),
    warn: Color32::from_rgb(180, 120, 0),
    bad: Color32::from_rgb(220, 38, 38),
    log: Color32::from_rgb(250, 249, 253),
};

pub fn install_fonts(ctx: &egui::Context) {
    let mut fonts = FontDefinitions::default();
    let windows = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
    let folder = std::path::Path::new(&windows).join("Fonts");
    let pick = |names: &[&str]| names.iter().find_map(|name| std::fs::read(folder.join(name)).ok());
    if let Some(bytes) = pick(&["SegUIVar.ttf", "segoeui.ttf"]) {
        fonts.font_data.insert("ui".into(), Arc::new(FontData::from_owned(bytes)));
        fonts.families.entry(FontFamily::Proportional).or_default().insert(0, "ui".into());
    }
    if let Some(bytes) = pick(&["seguisb.ttf", "segoeuib.ttf"]) {
        fonts.font_data.insert("ui-bold".into(), Arc::new(FontData::from_owned(bytes)));
        fonts.families.insert(FontFamily::Name("bold".into()), vec!["ui-bold".into(), "ui".into()]);
    } else {
        fonts
            .families
            .insert(FontFamily::Name("bold".into()), fonts.families.get(&FontFamily::Proportional).cloned().unwrap_or_default());
    }
    if let Some(bytes) = pick(&["CascadiaMono.ttf", "consola.ttf"]) {
        fonts.font_data.insert("mono".into(), Arc::new(FontData::from_owned(bytes)));
        fonts.families.entry(FontFamily::Monospace).or_default().insert(0, "mono".into());
    }
    if let Some(bytes) = pick(&["seguisym.ttf", "seguiemj.ttf"]) {
        fonts.font_data.insert("symbols".into(), Arc::new(FontData::from_owned(bytes)));
        for family in [FontFamily::Proportional, FontFamily::Monospace] {
            fonts.families.entry(family).or_default().push("symbols".into());
        }
    }
    ctx.set_fonts(fonts);
}

pub fn apply(ctx: &egui::Context, palette: &Palette, dark: bool) {
    ctx.set_theme(if dark { egui::Theme::Dark } else { egui::Theme::Light });
    ctx.all_styles_mut(|style| {
        let visuals = &mut style.visuals;
        visuals.panel_fill = palette.bg;
        visuals.window_fill = palette.surface;
        visuals.extreme_bg_color = palette.log;
        visuals.faint_bg_color = palette.card;
        visuals.override_text_color = Some(palette.text);
        visuals.hyperlink_color = palette.accent_text;
        visuals.selection.bg_fill = palette.accent;
        visuals.selection.stroke = Stroke::new(1.0, palette.on_accent);
        visuals.window_corner_radius = CornerRadius::same(14);
        visuals.window_stroke = Stroke::new(1.0, palette.line);
        for widget in [
            &mut visuals.widgets.inactive,
            &mut visuals.widgets.hovered,
            &mut visuals.widgets.active,
            &mut visuals.widgets.noninteractive,
            &mut visuals.widgets.open,
        ] {
            widget.corner_radius = CornerRadius::same(8);
            widget.bg_stroke = Stroke::new(1.0, palette.line);
            widget.fg_stroke.color = palette.text;
        }
        visuals.widgets.inactive.weak_bg_fill = palette.card;
        visuals.widgets.inactive.bg_fill = palette.card;
        visuals.widgets.hovered.weak_bg_fill = palette.card_hover;
        visuals.widgets.hovered.bg_fill = palette.card_hover;
        visuals.widgets.hovered.bg_stroke = Stroke::new(1.0, palette.accent);
        visuals.widgets.active.weak_bg_fill = palette.accent;
        visuals.widgets.active.bg_fill = palette.accent;
        visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0, palette.line);
        visuals.widgets.noninteractive.fg_stroke.color = palette.muted;
        style.spacing.item_spacing = Vec2::new(10.0, 8.0);
        style.spacing.button_padding = Vec2::new(14.0, 7.0);
        style.spacing.interact_size.y = 30.0;
        style.text_styles.insert(egui::TextStyle::Body, egui::FontId::proportional(14.0));
        style.text_styles.insert(egui::TextStyle::Button, egui::FontId::proportional(14.0));
        style.text_styles.insert(egui::TextStyle::Small, egui::FontId::proportional(12.0));
        style.text_styles.insert(egui::TextStyle::Monospace, egui::FontId::monospace(12.0));
        style.text_styles.insert(egui::TextStyle::Heading, egui::FontId::new(22.0, FontFamily::Name("bold".into())));
    });
}

pub fn bold(text: impl Into<String>, size: f32) -> RichText {
    RichText::new(text).family(FontFamily::Name("bold".into())).size(size)
}

pub fn logo(ui: &mut Ui, size: f32, palette: &Palette) {
    let (rect, _) = ui.allocate_exact_size(Vec2::splat(size), Sense::hover());
    let painter = ui.painter();
    painter.rect_filled(rect, CornerRadius::same((size * 0.3) as u8), palette.accent);
    let bar = Vec2::new(size * 0.48, size * 0.12);
    for (index, alpha) in [(-1.0, 170u8), (0.0, 255u8), (1.0, 110u8)] {
        let center = rect.center() + Vec2::new(0.0, index * size * 0.19);
        painter.rect_filled(
            Rect::from_center_size(center, bar),
            CornerRadius::same((bar.y / 2.0) as u8),
            Color32::from_white_alpha(alpha),
        );
    }
}

pub fn icon_rgba(size: u32) -> Vec<u8> {
    let mut pixels = vec![0u8; (size * size * 4) as usize];
    let radius = size as f32 * 0.28;
    let inside = |x: f32, y: f32| {
        let edge = size as f32;
        let dx = (radius - x).max(0.0).max(x - (edge - radius));
        let dy = (radius - y).max(0.0).max(y - (edge - radius));
        dx * dx + dy * dy <= radius * radius
    };
    for y in 0..size {
        for x in 0..size {
            let (fx, fy) = (x as f32 + 0.5, y as f32 + 0.5);
            if !inside(fx, fy) {
                continue;
            }
            let index = ((y * size + x) * 4) as usize;
            let mut color = [139u8, 92, 246, 255];
            for (row, alpha) in [(-1.0f32, 0.67f32), (0.0, 1.0), (1.0, 0.43)] {
                let center = size as f32 / 2.0 + row * size as f32 * 0.19;
                if (fy - center).abs() <= size as f32 * 0.06 && (fx - size as f32 / 2.0).abs() <= size as f32 * 0.24 {
                    for channel in color.iter_mut().take(3) {
                        *channel = (*channel as f32 * (1.0 - alpha) + 255.0 * alpha) as u8;
                    }
                }
            }
            pixels[index..index + 4].copy_from_slice(&color);
        }
    }
    pixels
}

pub fn nav_item(ui: &mut Ui, palette: &Palette, label: &str, selected: bool, badge: Option<usize>) -> Response {
    let width = ui.available_width();
    let (rect, response) = ui.allocate_exact_size(Vec2::new(width, 36.0), Sense::click());
    response.widget_info(|| WidgetInfo::selected(egui::Role::Tab, true, selected, label));
    let painter = ui.painter();
    let hovered = response.hovered() || response.has_focus();
    if selected {
        painter.rect_filled(rect, CornerRadius::same(8), palette.accent_soft);
        painter.rect_filled(Rect::from_min_size(rect.min, Vec2::new(3.0, rect.height())), CornerRadius::same(2), palette.accent);
    } else if hovered {
        painter.rect_filled(rect, CornerRadius::same(8), palette.card);
    }
    if response.has_focus() {
        painter.rect_stroke(rect, CornerRadius::same(8), Stroke::new(1.5, palette.accent), StrokeKind::Inside);
    }
    let color = if selected { palette.text } else { palette.muted };
    painter.rect_filled(
        Rect::from_center_size(Pos2::new(rect.left() + 18.0, rect.center().y), Vec2::splat(7.0)),
        CornerRadius::same(2),
        color.gamma_multiply(0.7),
    );
    painter.text(
        Pos2::new(rect.left() + 32.0, rect.center().y),
        egui::Align2::LEFT_CENTER,
        label,
        egui::FontId::proportional(14.0),
        color,
    );
    if let Some(count) = badge.filter(|count| *count > 0) {
        let text = count.to_string();
        let badge_rect = Rect::from_center_size(Pos2::new(rect.right() - 20.0, rect.center().y), Vec2::new(22.0 + 6.0 * (text.len() as f32 - 1.0), 18.0));
        painter.rect_filled(badge_rect, CornerRadius::same(9), palette.accent);
        painter.text(badge_rect.center(), egui::Align2::CENTER_CENTER, text, egui::FontId::proportional(11.5), palette.on_accent);
    }
    response
}

pub fn button(ui: &mut Ui, palette: &Palette, label: &str, primary: bool, enabled: bool) -> Response {
    let text = RichText::new(label).size(14.0).color(if primary { palette.on_accent } else { palette.text });
    let mut widget = egui::Button::new(if primary { text.family(FontFamily::Name("bold".into())) } else { text })
        .corner_radius(CornerRadius::same(9))
        .min_size(Vec2::new(0.0, 34.0));
    if primary {
        widget = widget.fill(if enabled { palette.accent } else { palette.accent.gamma_multiply(0.4) }).stroke(Stroke::NONE);
    } else {
        widget = widget.fill(palette.card).stroke(Stroke::new(1.0, palette.line));
    }
    ui.add_enabled(enabled, widget)
}

pub fn chip(ui: &mut Ui, text: &str, color: Color32) {
    egui::Frame::new()
        .fill(color.gamma_multiply(0.16))
        .corner_radius(CornerRadius::same(99))
        .inner_margin(Margin::symmetric(8, 2))
        .show(ui, |ui| {
            ui.label(RichText::new(text).size(11.5).color(color));
        });
}

pub fn card(palette: &Palette, selected: bool) -> egui::Frame {
    egui::Frame::new()
        .fill(if selected { blend(palette.card, palette.accent, 0.14) } else { palette.card })
        .stroke(Stroke::new(1.0, if selected { palette.accent } else { palette.line }))
        .corner_radius(CornerRadius::same(12))
        .inner_margin(Margin::symmetric(16, 12))
}

pub fn blend(base: Color32, top: Color32, amount: f32) -> Color32 {
    let mix = |a: u8, b: u8| (a as f32 * (1.0 - amount) + b as f32 * amount) as u8;
    Color32::from_rgb(mix(base.r(), top.r()), mix(base.g(), top.g()), mix(base.b(), top.b()))
}

pub fn progress_bar(ui: &mut Ui, palette: &Palette, value: f32) {
    let width = ui.available_width();
    let (rect, _) = ui.allocate_exact_size(Vec2::new(width, 8.0), Sense::hover());
    let painter = ui.painter();
    painter.rect_filled(rect, CornerRadius::same(4), blend(palette.surface, palette.line, 0.6));
    let filled = Rect::from_min_size(rect.min, Vec2::new(rect.width() * value.clamp(0.0, 1.0), rect.height()));
    painter.rect_filled(filled, CornerRadius::same(4), palette.accent);
}

pub fn group_title(ui: &mut Ui, palette: &Palette, text: &str) {
    ui.add_space(6.0);
    ui.label(RichText::new(text.to_uppercase()).size(11.0).color(palette.faint).family(FontFamily::Name("bold".into())));
}

pub fn checkbox_mark(ui: &mut Ui, palette: &Palette, checked: &mut bool, label: &str) -> Response {
    let (rect, mut response) = ui.allocate_exact_size(Vec2::splat(22.0), Sense::click());
    response.widget_info(|| WidgetInfo::selected(egui::Role::CheckBox, true, *checked, label));
    if response.clicked() {
        *checked = !*checked;
        response.mark_changed();
    }
    let painter = ui.painter();
    let shape = Rect::from_center_size(rect.center(), Vec2::splat(20.0));
    if *checked {
        painter.rect_filled(shape, CornerRadius::same(6), palette.accent);
        let points = [
            shape.left_center() + Vec2::new(5.0, 0.0),
            shape.center_bottom() + Vec2::new(-1.5, -5.5),
            shape.right_top() + Vec2::new(-4.5, 5.5),
        ];
        painter.line(points.to_vec(), Stroke::new(2.2, palette.on_accent));
    } else {
        painter.rect_stroke(shape, CornerRadius::same(6), Stroke::new(2.0, palette.faint), StrokeKind::Inside);
    }
    if response.has_focus() {
        painter.rect_stroke(shape.expand(3.0), CornerRadius::same(8), Stroke::new(1.5, palette.accent), StrokeKind::Outside);
    }
    response
}
