// Nexus Realm
// File: detection/tools.rs
// Purpose: Finds Node.js, npm, pnpm and Git and reads their versions without changing them.

use crate::platform::{run_capture, which};
use serde::Serialize;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize)]
pub struct Tool {
    pub path: PathBuf,
    pub version: String,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Tools {
    pub node: Option<Tool>,
    pub npm: Option<Tool>,
    pub pnpm: Option<Tool>,
    pub git: Option<Tool>,
}

fn probe(name: &str) -> Option<Tool> {
    let path = which(name)?;
    let output = run_capture(&path, &["--version"], Some(&std::env::temp_dir())).ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    let version = text.lines().map(str::trim).rev().find_map(|line| {
        let line = line.trim_start_matches('v').trim_start_matches("git version ");
        line.split(|c: char| !(c.is_ascii_digit() || c == '.'))
            .next()
            .map(|part| part.trim_end_matches('.'))
            .filter(|part| part.split('.').count() >= 2)
            .map(String::from)
    })?;
    Some(Tool { path, version })
}

pub fn detect() -> Tools {
    Tools {
        node: probe("node"),
        npm: probe("npm"),
        pnpm: probe("pnpm"),
        git: probe("git"),
    }
}

pub fn parse_version(text: &str) -> Option<(u64, u64, u64)> {
    let mut parts = text.trim().trim_start_matches('v').split(['.', '-', '+']).map(|part| part.parse::<u64>().ok());
    Some((parts.next()??, parts.next().flatten().unwrap_or(0), parts.next().flatten().unwrap_or(0)))
}

pub fn major(text: &str) -> u64 {
    parse_version(text).map_or(0, |version| version.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_compare_by_number() {
        assert!(parse_version("6.10.0") > parse_version("6.9.9"));
        assert_eq!(parse_version("v26.15.1"), Some((26, 15, 1)));
        assert_eq!(major("12.30.1"), 12);
        assert_eq!(parse_version("abc"), None);
    }
}
