// Nexus Realm
// File: language/mod.rs
// Purpose: Shows Setup in the display language of Windows, with English for languages that are not supported.

use crate::definitions;
use std::collections::HashMap;
use std::sync::OnceLock;

pub struct Language {
    pub code: &'static str,
    texts: &'static str,
    pub privacy: &'static str,
}

macro_rules! languages {
    ($($code:literal),+) => {
        &[$(Language {
            code: $code,
            texts: include_str!(concat!("../../languages/", $code, ".json")),
            privacy: include_str!(concat!("../../../privacy/", $code, ".json")),
        }),+]
    };
}

const ENTRIES: &str = include_str!("../../languages/en.json");
const FIRST_MESSAGE: &str = "Nothing was changed.";

pub const ENGLISH: &str = "en";

pub static LANGUAGES: &[Language] = languages!(
    "bg", "cs", "da", "de", "el", "en-GB", "es-419", "es-ES", "fi", "fr", "hi", "hr", "hu", "id", "it", "ja", "ko", "ku", "lt", "nl", "no", "pl", "pt-BR", "ro", "ru", "sv-SE",
    "th", "tr", "uk", "vi", "zh-CN", "zh-TW"
);

type Catalogue = HashMap<String, String>;

struct Template {
    parts: Vec<String>,
    source: &'static str,
}

impl Template {
    fn read(source: &'static str) -> Self {
        let mut parts = vec![String::new()];
        let mut rest = source;
        while let Some(start) = rest.find('{') {
            if let Some(part) = parts.last_mut() {
                part.push_str(&rest[..start]);
            }
            parts.push(String::new());
            rest = &rest[start + 3..];
        }
        if let Some(part) = parts.last_mut() {
            part.push_str(rest);
        }
        Self { parts, source }
    }

    fn weight(&self) -> usize {
        self.parts.iter().map(String::len).sum()
    }

    fn captures<'a>(&self, text: &'a str) -> Option<Vec<&'a str>> {
        let (first, others) = self.parts.split_first()?;
        let (last, middle) = others.split_last()?;
        let mut rest = text.strip_prefix(first.as_str())?.strip_suffix(last.as_str())?;
        let mut found = Vec::new();
        for part in middle {
            let (value, next) = rest.split_once(part.as_str())?;
            found.push(value);
            rest = next;
        }
        found.push(rest);
        found.iter().all(|value| !value.is_empty()).then_some(found)
    }
}

pub fn entries() -> &'static [String] {
    static LIST: OnceLock<Vec<String>> = OnceLock::new();
    LIST.get_or_init(|| serde_json::from_str(ENTRIES).expect("en.json is valid"))
}

fn templates() -> &'static [Template] {
    static LIST: OnceLock<Vec<Template>> = OnceLock::new();
    LIST.get_or_init(|| {
        let mut list: Vec<Template> = entries()
            .iter()
            .skip_while(|text| *text != FIRST_MESSAGE)
            .filter(|text| text.contains('{'))
            .map(|text| Template::read(text))
            .collect();
        list.sort_by_key(|template| std::cmp::Reverse(template.weight()));
        list
    })
}

pub fn choose(windows: &str) -> &'static str {
    let wanted = windows.to_ascii_lowercase().replace('_', "-");
    let parts: Vec<&str> = wanted.split('-').collect();
    let has = |part: &str| parts[1..].contains(&part);
    let code = match parts[0] {
        "en" if has("gb") => "en-GB",
        "es" if parts.len() == 1 || has("es") => "es-ES",
        "es" => "es-419",
        "pt" => "pt-BR",
        "sv" => "sv-SE",
        "nb" | "nn" | "no" => "no",
        "ku" | "kmr" if !has("arab") => "ku",
        "zh" if has("hant") || !has("hans") && (has("tw") || has("hk") || has("mo")) => "zh-TW",
        "zh" => "zh-CN",
        "ku" | "kmr" | "en" => ENGLISH,
        other => other,
    };
    LANGUAGES.iter().find(|language| language.code == code).map_or(ENGLISH, |language| language.code)
}

pub fn current() -> &'static str {
    static CURRENT: OnceLock<&str> = OnceLock::new();
    CURRENT.get_or_init(|| choose(&std::env::var("MMC_LANGUAGE").ok().or_else(crate::platform::display_language).unwrap_or_default()))
}

fn read(code: &str) -> Catalogue {
    LANGUAGES
        .iter()
        .find(|language| language.code == code)
        .map(|language| serde_json::from_str(language.texts).expect("the language file is valid"))
        .unwrap_or_default()
}

fn catalogue() -> &'static Catalogue {
    static CATALOGUE: OnceLock<Catalogue> = OnceLock::new();
    CATALOGUE.get_or_init(|| read(current()))
}

pub fn tr(text: &'static str) -> &'static str {
    catalogue().get(text).map_or(text, String::as_str)
}

fn fill(template: &str, values: &[&str]) -> String {
    let mut text = String::with_capacity(template.len());
    let mut rest = template;
    while let Some(start) = rest.find('{') {
        text.push_str(&rest[..start]);
        let index = rest[start + 1..].chars().next().and_then(|digit| digit.to_digit(10)).unwrap_or(0) as usize;
        text.push_str(values.get(index).copied().unwrap_or(""));
        rest = &rest[start + 3..];
    }
    text.push_str(rest);
    text
}

pub fn tf(template: &'static str, values: &[&str]) -> String {
    fill(tr(template), values)
}

fn label_in(catalogue: &Catalogue, text: &str) -> Option<String> {
    let (app, name) = text.split_once(" with ")?;
    definitions::get().mods.iter().any(|item| item.label == name).then_some(())?;
    let app = catalogue.get(app).map_or(app, String::as_str);
    Some(fill(catalogue.get("{0} with {1}")?, &[app, name]))
}

pub fn label(text: &str) -> String {
    label_in(catalogue(), text).unwrap_or_else(|| text.to_string())
}

fn whole(catalogue: &Catalogue, text: &str) -> Option<String> {
    if let Some(found) = catalogue.get(text) {
        return Some(found.clone());
    }
    if let Some(found) = label_in(catalogue, text) {
        return Some(found);
    }
    templates().iter().find_map(|template| {
        let values: Vec<String> = template.captures(text)?.into_iter().map(|value| message_in(catalogue, value)).collect();
        Some(fill(catalogue.get(template.source)?, &values.iter().map(String::as_str).collect::<Vec<_>>()))
    })
}

fn message_in(catalogue: &Catalogue, text: &str) -> String {
    let mut ends: Vec<usize> = text.match_indices(". ").map(|(index, _)| index + 1).collect();
    ends.push(text.len());
    let mut sentences: Vec<String> = Vec::new();
    let mut start = 0;
    while start < text.len() {
        let open: Vec<usize> = ends.iter().copied().filter(|end| *end > start).collect();
        let (end, sentence) = open
            .iter()
            .rev()
            .find_map(|end| whole(catalogue, &text[start..*end]).map(|found| (*end, found)))
            .unwrap_or_else(|| (open[0], text[start..open[0]].to_string()));
        sentences.push(sentence);
        start = (end + 1).min(text.len()).max(end);
    }
    sentences.join(" ")
}

pub fn message(text: &str) -> String {
    if catalogue().is_empty() || text.contains('\n') {
        return text.to_string();
    }
    message_in(catalogue(), text)
}

pub fn decimal(value: f64) -> String {
    let text = format!("{value:.1}");
    let point = ["en", "es-419", "zh", "ja", "ko", "th", "hi"].iter().any(|code| current().starts_with(code));
    if point { text } else { text.replace('.', ",") }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NAMES: [&str; 26] = [
        "MultiMessageCopy",
        "Setup",
        "Discord",
        "Vencord",
        "Equicord",
        "Vesktop",
        "Equibop",
        "GitHub",
        "Phoenix",
        "Node.js",
        "npmjs.org",
        "nodejs.org",
        "pnpm",
        "npm",
        "Git",
        "egui",
        "Eiris",
        "Nexus Realm",
        "SHA256SUMS.txt",
        "about:debugging",
        "manifest.json",
        "Chrome",
        "Firefox",
        "MB",
        "git pull",
        "pnpm build",
    ];

    fn holes(text: &str) -> Vec<&str> {
        let mut found: Vec<&str> = text.match_indices('{').map(|(index, _)| &text[index..index + 3]).collect();
        found.sort_unstable();
        found
    }

    #[test]
    fn every_language_has_every_text() {
        assert_eq!(LANGUAGES.len(), 32);
        for language in LANGUAGES {
            let texts = read(language.code);
            assert_eq!(texts.len(), entries().len(), "{}", language.code);
            for entry in entries() {
                let text = texts.get(entry).unwrap_or_else(|| panic!("{}: {entry}", language.code));
                assert!(!text.trim().is_empty() && holes(text) == holes(entry), "{}: {entry}", language.code);
                for name in NAMES.iter().filter(|name| entry.contains(**name)) {
                    assert!(text.contains(name), "{}: {name} is missing in: {text}", language.code);
                }
            }
        }
    }

    #[test]
    fn windows_languages_are_matched() {
        for (windows, code) in [
            ("de-AT", "de"),
            ("en-US", "en"),
            ("en-GB", "en-GB"),
            ("en-AU", "en"),
            ("es-ES", "es-ES"),
            ("es-MX", "es-419"),
            ("pt-PT", "pt-BR"),
            ("nb-NO", "no"),
            ("sv-FI", "sv-SE"),
            ("zh-CN", "zh-CN"),
            ("zh-Hant-HK", "zh-TW"),
            ("zh-TW", "zh-TW"),
            ("ku-TR", "ku"),
            ("kmr-Latn-TR", "ku"),
            ("ku-Arab-IQ", "en"),
            ("ar-SA", "en"),
            ("", "en"),
            ("xx", "en"),
        ] {
            assert_eq!(choose(windows), code, "{windows}");
        }
    }

    #[test]
    fn messages_of_the_engine_are_translated_in_every_language() {
        for language in LANGUAGES {
            let texts = read(language.code);
            for entry in entries().iter().skip_while(|text| *text != FIRST_MESSAGE) {
                let values = ["Q1", "Q2", "Q3"];
                let shown = message_in(&texts, &fill(entry, &values));
                assert_eq!(shown, fill(&texts[entry], &values), "{}: {entry}", language.code);
            }
        }
    }

    #[test]
    fn combined_messages_are_translated_part_by_part() {
        let texts = read("de");
        let text = "The download failed: timeout. Nothing was installed. Everything is as it was before. Everything Setup had added was removed again. Downloaded packages can stay in the caches of npm and pnpm.";
        let shown = message_in(&texts, text);
        assert!(
            shown.contains("timeout.") && !shown.contains("Nothing") && !shown.contains("Everything") && !shown.contains("caches"),
            "{shown}"
        );
        let shown = message_in(&texts, "MultiMessageCopy was removed from Browser with Vencord.");
        assert!(shown.contains("Vencord") && !shown.contains(" with ") && !shown.contains("removed"), "{shown}");
        assert_eq!(message_in(&texts, "error TS2304. Cannot find C:\\a b\\c"), "error TS2304. Cannot find C:\\a b\\c");
    }
}
