// Nexus Realm
// File: diagnosis/report.rs
// Purpose: Turns findings into a text file without user names, personal folders, addresses or secrets. It is only saved, never sent.

use super::{Finding, Level, problems, reports_folder};
use crate::detection::Detection;
use crate::platform::{home, local, roaming, write_durable};
use std::path::{Path, PathBuf};

pub const PREFIX: &str = "MultiMessageCopy-report-";
const LONG_SECRET: usize = 24;

pub struct Cleaner {
    folders: Vec<(String, String)>,
    names: Vec<String>,
}

fn replace(text: &str, wanted: &str, by: &str) -> String {
    let (lower, wanted) = (text.to_ascii_lowercase(), wanted.to_ascii_lowercase());
    if wanted.is_empty() {
        return text.to_string();
    }
    let mut out = String::with_capacity(text.len());
    let mut last = 0;
    for (start, _) in lower.match_indices(&wanted) {
        out.push_str(&text[last..start]);
        out.push_str(by);
        last = start + wanted.len();
    }
    out.push_str(&text[last..]);
    out
}

fn is_word(c: char) -> bool {
    !(c.is_whitespace() || matches!(c, '"' | '\'' | '<' | '>' | '(' | ')' | ',' | ';'))
}

fn is_secret(word: &str) -> bool {
    let token = |part: &[u8]| part.starts_with(b"gh") && b"pousr".contains(&part[2]) && part[3] == b'_';
    let known = ["github_pat_", "npm_", "mfa."];
    let clean = word.trim_end_matches(['.', ':']);
    let hash = clean.len() == 40 || clean.len() == 64;
    let all_hex = clean.chars().all(|c| c.is_ascii_hexdigit());
    clean.as_bytes().windows(4).any(token)
        || known.iter().any(|start| clean.contains(start))
        || clean.len() >= LONG_SECRET
            && !(hash && all_hex)
            && clean.chars().all(|c| c.is_ascii_alphanumeric() || "_-.=+".contains(c))
            && clean.chars().any(|c| c.is_ascii_digit())
            && clean.chars().any(|c| c.is_ascii_uppercase())
            && clean.chars().any(|c| c.is_ascii_lowercase())
            && !clean.starts_with("MultiMessageCopy")
}

fn clean_word(word: &str) -> String {
    if let Some((scheme, rest)) = word.split_once("://") {
        let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
        let host = host.rsplit('@').next().unwrap_or(host);
        let path = path.split(['?', '#']).next().unwrap_or("");
        return if path.is_empty() {
            format!("{scheme}://{host}")
        } else {
            format!("{scheme}://{host}/{path}")
        };
    }
    if word
        .split_once('@')
        .is_some_and(|(name, host)| !name.is_empty() && !name.contains(['/', '\\']) && host.contains('.'))
    {
        return "<address>".into();
    }
    if is_secret(word) { "<hidden>".into() } else { word.to_string() }
}

fn hide_drives(text: &str) -> String {
    let characters: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut index = 0;
    while index < characters.len() {
        let starts = characters[index].is_ascii_alphabetic()
            && characters.get(index + 1) == Some(&':')
            && matches!(characters.get(index + 2), Some('\\' | '/'))
            && (index == 0 || !characters[index - 1].is_alphanumeric());
        let share = characters[index] == '\\' && characters.get(index + 1) == Some(&'\\');
        if !starts && !share {
            out.push(characters[index]);
            index += 1;
            continue;
        }
        out.push_str("<folder>");
        while index < characters.len() && !matches!(characters[index], '"' | '\'' | '\n' | '\r' | ',' | ';' | '(' | ')') {
            index += 1;
        }
    }
    out
}

impl Cleaner {
    pub fn new(detection: &Detection) -> Self {
        let mut folders: Vec<(String, String)> = detection
            .sources
            .iter()
            .enumerate()
            .map(|(index, source)| (source.root.display().to_string(), format!("<{} folder {}>", source.label, index + 1)))
            .collect();
        let known = [
            (local(), "%LOCALAPPDATA%"),
            (roaming(), "%APPDATA%"),
            (std::env::temp_dir(), "%TEMP%"),
            (home(), "%USERPROFILE%"),
        ];
        folders.extend(
            known
                .into_iter()
                .map(|(path, name)| (path.display().to_string().trim_end_matches('\\').to_string(), name.to_string())),
        );
        folders.sort_by_key(|(path, _)| std::cmp::Reverse(path.len()));
        let mut names: Vec<String> = ["USERNAME", "COMPUTERNAME", "USERDOMAIN"].iter().filter_map(|name| std::env::var(name).ok()).collect();
        names.extend(home().file_name().map(|name| name.to_string_lossy().to_string()));
        names.retain(|name| name.chars().count() >= 3);
        names.sort_by_key(|name| std::cmp::Reverse(name.len()));
        Self { folders, names }
    }

    pub fn clean(&self, text: &str) -> String {
        let mut text = text.to_string();
        for (path, name) in &self.folders {
            text = replace(&text, path, name);
            text = replace(&text, &path.replace('\\', "/"), name);
        }
        text = hide_drives(&text);
        let mut out = String::with_capacity(text.len());
        let mut word = String::new();
        for c in text.chars() {
            if is_word(c) {
                word.push(c);
            } else {
                out.push_str(&clean_word(&word));
                word.clear();
                out.push(c);
            }
        }
        out.push_str(&clean_word(&word));
        self.names.iter().fold(out, |text, name| replace(&text, name, "<user>"))
    }

    pub fn findings(&self, findings: &[Finding]) -> Vec<Finding> {
        findings
            .iter()
            .map(|finding| Finding {
                title: self.clean(&finding.title),
                text: self.clean(&without_file_names(&finding.text)),
                ..finding.clone()
            })
            .collect()
    }
}

fn without_file_names(text: &str) -> String {
    match text.strip_prefix("Files you changed: ") {
        Some(rest) => format!("Files you changed: {}", rest.split(". They are kept").next().unwrap_or("").split(", ").count()),
        None => text.to_string(),
    }
}

pub fn text(findings: &[Finding], cleaner: &Cleaner) -> String {
    let mut lines = vec![
        "MultiMessageCopy diagnosis".to_string(),
        format!("Setup {}, {}", crate::VERSION, crate::logging::timestamp()),
        format!("{} problems or warnings", problems(findings)),
        "Personal folders, names, addresses and file names of your own changes were left out. This file was not sent anywhere.".to_string(),
    ];
    let mut area = None;
    for finding in cleaner.findings(findings) {
        if area != Some(finding.area) {
            area = Some(finding.area);
            lines.push(String::new());
            lines.push(format!("{:?}", finding.area));
        }
        let mark = match finding.level {
            Level::Good => "ok",
            Level::Info => "info",
            Level::Warning => "warning",
            Level::Problem => "problem",
        };
        lines.push(format!("  {mark:<8} {}: {}", finding.title, finding.text));
        lines.extend(finding.solution.map(|solution| format!("           {solution}")));
    }
    lines.join("\r\n") + "\r\n"
}

pub fn new_file() -> PathBuf {
    reports_folder().join(format!("{PREFIX}{}.txt", crate::logging::compact_stamp()))
}

pub fn save(file: &Path, findings: &[Finding], detection: &Detection) -> std::io::Result<()> {
    if file.exists() {
        return Err(std::io::Error::other("this file already exists"));
    }
    write_durable(file, text(findings, &Cleaner::new(detection)).as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cleaner() -> Cleaner {
        Cleaner {
            folders: vec![
                ("S:\\Private Work\\Vencord".into(), "<Vencord folder 1>".into()),
                ("P:\\People\\Jana\\AppData\\Local".into(), "%LOCALAPPDATA%".into()),
                ("P:\\People\\Jana".into(), "%USERPROFILE%".into()),
            ],
            names: vec!["Jana".into()],
        }
    }

    #[test]
    fn private_details_are_removed() {
        let token = format!("{}.{}.{}", "MTIzNDU2Nzg5MDEyMzQ1Njc4", "GabcdE", "a1B2c3D4e5F6g7H8i9J0k1L2m3N");
        for (text, wanted) in [
            ("s:\\private work\\vencord\\dist\\a.js", "<Vencord folder 1>\\dist\\a.js"),
            ("P:/People/Jana/AppData/Local/x", "%LOCALAPPDATA%/x"),
            ("D:\\Secret Project\\file.txt", "<folder>"),
            ("\\\\server\\jana\\share", "<folder>"),
            ("by jana.", "by <user>."),
            ("mail jana@example.org now", "mail <address> now"),
            ("https://name:pass@host.example/a/b.git?token=1", "https://host.example/a/b.git"),
            ("ghp_abcdefghijklmnop", "<hidden>"),
            (token.as_str(), "<hidden>"),
            ("Git: main, 76ce95f", "Git: main, 76ce95f"),
            ("@vencord/types, @types/node", "@vencord/types, @types/node"),
        ] {
            assert_eq!(cleaner().clean(text), wanted, "{text}");
        }
    }

    #[test]
    fn own_file_names_are_only_counted() {
        assert_eq!(without_file_names("Files you changed: src/a b.ts, src/c.ts. They are kept."), "Files you changed: 2");
    }
}
