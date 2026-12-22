// Nexus Realm
// File: detection/tools.rs
// Purpose: Finds Node.js, npm, pnpm and Git, on this computer or as private copies of Setup, and reads their versions without changing them.

use crate::definitions::{self, ManagedTool};
use crate::platform::{run_capture, use_tool_folders, which};
use serde::Serialize;
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize)]
pub struct Tool {
    pub path: PathBuf,
    pub version: String,
    pub managed: bool,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Tools {
    pub node: Option<Tool>,
    pub npm: Option<Tool>,
    pub pnpm: Option<Tool>,
    pub git: Option<Tool>,
    pub damaged: Vec<String>,
}

#[derive(Debug, Clone, Default)]
pub struct Need {
    pub node: u64,
    pub pnpm: Option<String>,
}

impl Need {
    pub fn general() -> Self {
        Self {
            node: definitions::get().find_tool("node").minimum,
            pnpm: None,
        }
    }

    pub fn of(source: &super::sources::SourceFolder) -> Self {
        Self {
            node: u64::from(source.node_major),
            pnpm: source.pnpm_version.clone(),
        }
    }

    pub fn accepts_pnpm(&self, pnpm: &Tool) -> bool {
        self.pnpm
            .as_deref()
            .is_none_or(|wanted| major(&pnpm.version) == major(wanted) && parse_version(&pnpm.version) >= parse_version(wanted))
    }

    pub fn accepts_node(&self, tools: &Tools) -> bool {
        tools.node.as_ref().is_some_and(|node| major(&node.version) >= self.node) && (tools.npm.is_some() || tools.pnpm.as_ref().is_some_and(|pnpm| self.accepts_pnpm(pnpm)))
    }
}

fn read_version(path: &std::path::Path) -> Option<String> {
    let output = run_capture(path, &["--version"], Some(&std::env::temp_dir())).ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines().map(str::trim).rev().find_map(|line| {
        let line = line.trim_start_matches('v').trim_start_matches("git version ");
        line.split(|c: char| !(c.is_ascii_digit() || c == '.'))
            .next()
            .map(|part| part.trim_end_matches('.'))
            .filter(|part| part.split('.').count() >= 2)
            .map(String::from)
    })
}

fn probe(name: &str, managed: bool, damaged: &mut Vec<String>) -> Option<Tool> {
    let path = which(name)?;
    let version = read_version(&path);
    if version.is_none() {
        damaged.push(name.to_string());
    }
    Some(Tool { path, version: version?, managed })
}

pub fn managed_folder() -> PathBuf {
    crate::configuration::local_folder().join(&definitions::get().tools.folder)
}

pub fn managed_programs(tool: &ManagedTool) -> Option<PathBuf> {
    let prefix = format!("{}-", tool.id);
    let mut found: Vec<_> = std::fs::read_dir(managed_folder())
        .ok()?
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            let version = name.strip_prefix(&prefix)?;
            let programs = entry.path().join(&tool.programs);
            let clean = version.chars().all(|c| c.is_ascii_digit() || c == '.');
            (clean && programs.join(format!("{}.exe", tool.id)).is_file()).then(|| (parse_version(version), programs))
        })
        .collect();
    found.sort();
    found.pop().map(|(_, programs)| programs)
}

pub fn detect_for(need: &Need) -> Tools {
    use_tool_folders(Vec::new());
    let mut tools = Tools::default();
    tools.node = probe("node", false, &mut tools.damaged);
    tools.npm = probe("npm", false, &mut tools.damaged);
    tools.pnpm = probe("pnpm", false, &mut tools.damaged);
    tools.git = probe("git", false, &mut tools.damaged);
    let mut folders = Vec::new();
    if !need.accepts_node(&tools)
        && let Some(folder) = managed_programs(definitions::get().find_tool("node"))
    {
        use_tool_folders(vec![folder.clone()]);
        let mut unused = Vec::new();
        let node = probe("node", true, &mut unused);
        let npm = probe("npm", true, &mut unused);
        if node.as_ref().is_some_and(|node| major(&node.version) >= need.node) && npm.is_some() {
            folders.push(folder);
            tools.node = node;
            tools.npm = npm;
            tools.pnpm = probe("pnpm", false, &mut unused);
        }
    }
    if tools.git.is_none()
        && let Some(folder) = managed_programs(definitions::get().find_tool("git"))
    {
        use_tool_folders(vec![folder.clone()]);
        let git = probe("git", true, &mut Vec::new());
        if git.is_some() {
            folders.push(folder);
            tools.git = git;
        }
    }
    use_tool_folders(folders);
    tools
}

pub fn detect() -> Tools {
    detect_for(&Need::general())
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

    fn tool(version: &str) -> Option<Tool> {
        Some(Tool {
            path: PathBuf::new(),
            version: version.into(),
            managed: false,
        })
    }

    #[test]
    fn versions_compare_by_number() {
        assert!(parse_version("6.10.0") > parse_version("6.9.9"));
        assert_eq!(parse_version("v26.15.1"), Some((26, 15, 1)));
        assert_eq!(major("12.30.1"), 12);
        assert_eq!(parse_version("abc"), None);
    }

    #[test]
    fn fitting_tools_are_kept() {
        let need = Need {
            node: 22,
            pnpm: Some("12.15.0".into()),
        };
        let mut tools = Tools {
            node: tool("22.4.0"),
            npm: tool("10.0.0"),
            ..Default::default()
        };
        assert!(need.accepts_node(&tools));
        tools.npm = None;
        assert!(!need.accepts_node(&tools));
        tools.pnpm = tool("12.16.0");
        assert!(need.accepts_node(&tools));
        tools.node = tool("20.1.0");
        assert!(!need.accepts_node(&tools));
    }
}
