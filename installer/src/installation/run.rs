// Nexus Realm
// File: installation/run.rs
// Purpose: Runs Node.js, npm, pnpm and Git without a window, streams their output and picks a fitting pnpm.

use crate::detection::sources::SourceFolder;
use crate::detection::tools::{Tools, major, parse_version};
use crate::engine::{Failure, exit};
use crate::logging::Progress;
use crate::platform::{launcher, run_capture, which};
use std::ffi::OsString;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::mpsc;

#[derive(Debug, Clone)]
pub struct Runner {
    pub program: PathBuf,
    pub prefix: Vec<OsString>,
    pub version: String,
}

pub fn run_tool(folder: &Path, program: &Path, args: &[OsString], progress: &Progress) -> Result<i32, Failure> {
    run_child(folder, program, args, progress, true)
}

pub fn run_to_end(folder: &Path, program: &Path, args: &[OsString], progress: &Progress) -> Result<i32, Failure> {
    run_child(folder, program, args, progress, false)
}

fn run_child(folder: &Path, program: &Path, args: &[OsString], progress: &Progress, can_stop: bool) -> Result<i32, Failure> {
    let shown: Vec<String> = args.iter().map(|arg| arg.to_string_lossy().to_string()).collect();
    progress.command(format!(
        "{} {}",
        program.file_stem().map(|name| name.to_string_lossy().to_string()).unwrap_or_default(),
        shown.join(" ")
    ));
    let mut command = launcher(program);
    command
        .args(args)
        .current_dir(folder)
        .env("CI", "true")
        .env("FORCE_COLOR", "0")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = command
        .spawn()
        .map_err(|error| Failure::new(exit::FAILED, format!("{} could not be started: {error}", program.display())))?;
    let tree = crate::platform::processes::ProcessTree::of(&child);
    let (sender, receiver) = mpsc::channel::<String>();
    let mut readers = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        let sender = sender.clone();
        readers.push(std::thread::spawn(move || {
            BufReader::new(stdout).lines().map_while(Result::ok).for_each(|line| drop(sender.send(line)))
        }));
    }
    if let Some(stderr) = child.stderr.take() {
        let sender = sender.clone();
        readers.push(std::thread::spawn(move || {
            BufReader::new(stderr).lines().map_while(Result::ok).for_each(|line| drop(sender.send(line)))
        }));
    }
    drop(sender);
    loop {
        while let Ok(line) = receiver.try_recv() {
            if !line.trim().is_empty() {
                progress.output(line);
            }
        }
        if can_stop && progress.cancelled() {
            if let Some(tree) = &tree {
                tree.stop();
            }
            let _ = child.kill();
            let _ = child.wait();
            for reader in readers {
                let _ = reader.join();
            }
            return Err(Failure::new(exit::CANCELLED, "Stopped by you."));
        }
        if let Some(status) = child.try_wait()? {
            for reader in readers {
                let _ = reader.join();
            }
            while let Ok(line) = receiver.try_recv() {
                if !line.trim().is_empty() {
                    progress.output(line);
                }
            }
            return Ok(status.code().unwrap_or(1));
        }
        std::thread::sleep(std::time::Duration::from_millis(60));
    }
}

fn pnpm_version(program: &Path, prefix: &[OsString]) -> Option<String> {
    let mut args: Vec<&str> = prefix.iter().filter_map(|item| item.to_str()).collect();
    args.push("--version");
    let output = run_capture(program, &args, Some(&std::env::temp_dir())).ok()?;
    String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .rfind(|line| parse_version(line).is_some())
        .map(|line| line.split('-').next().unwrap_or(line).to_string())
}

pub fn pnpm_runner(source: &SourceFolder, tools: &Tools, temp: &Path, progress: &Progress) -> Result<Runner, Failure> {
    let wanted = source.pnpm_version.clone();
    if let Some(pnpm) = &tools.pnpm {
        let fits = wanted
            .as_deref()
            .is_none_or(|wanted| major(&pnpm.version) == major(wanted) && parse_version(&pnpm.version) >= parse_version(wanted));
        if fits {
            progress.ok(format!("pnpm {}", pnpm.version));
            return Ok(Runner {
                program: pnpm.path.clone(),
                prefix: Vec::new(),
                version: pnpm.version.clone(),
            });
        }
    }
    let Some(wanted) = wanted else {
        return Err(Failure::refused(format!(
            "{} does not name a pnpm version, and pnpm is missing or does not fit. Install pnpm: https://pnpm.io/installation",
            source.label
        )));
    };
    let (Some(npm), Some(node)) = (&tools.npm, &tools.node) else {
        return Err(Failure::refused(format!("{} needs pnpm {wanted}, and npm is missing to load it.", source.label)));
    };
    progress.info(format!(
        "{} needs pnpm {wanted}. It is loaded into a temporary folder for this run only; your own pnpm stays as it is.",
        source.label
    ));
    let folder = temp.join("pnpm");
    std::fs::create_dir_all(&folder)?;
    let args: Vec<OsString> = ["install", "--prefix"]
        .iter()
        .map(OsString::from)
        .chain([folder.clone().into_os_string()])
        .chain(["--no-save", "--no-package-lock", "--ignore-scripts", "--no-audit", "--no-fund"].iter().map(OsString::from))
        .chain([OsString::from(format!("pnpm@{wanted}"))])
        .collect();
    let code = run_tool(&folder, &npm.path, &args, progress)?;
    if code != 0 {
        return Err(Failure::new(exit::DOWNLOAD, format!("pnpm {wanted} could not be loaded.")));
    }
    for name in ["pnpm.mjs", "pnpm.cjs"] {
        let entry = folder.join("node_modules").join("pnpm").join("bin").join(name);
        if entry.is_file() && pnpm_version(&node.path, &[entry.clone().into_os_string()]).as_deref() == Some(wanted.as_str()) {
            progress.ok(format!("pnpm {wanted}, for this run only"));
            return Ok(Runner {
                program: node.path.clone(),
                prefix: vec![entry.into_os_string()],
                version: wanted,
            });
        }
    }
    Err(Failure::new(exit::DOWNLOAD, format!("pnpm {wanted} could not be loaded.")))
}

pub fn git() -> Result<PathBuf, Failure> {
    which("git").ok_or_else(|| Failure::refused("Git is not installed. Download it from https://git-scm.com"))
}

pub fn node() -> Result<PathBuf, Failure> {
    which("node").ok_or_else(|| Failure::refused("Node.js is not installed. Download it from https://nodejs.org"))
}

pub fn args(items: &[&str]) -> Vec<OsString> {
    items.iter().map(OsString::from).collect()
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn every_tool_ignores_only_the_own_version_check_of_pnpm() {
        let found = std::sync::Arc::new(std::sync::Mutex::new(String::new()));
        let copy = found.clone();
        let progress = Progress::new(move |event| copy.lock().unwrap().push_str(&event.text));
        let folder = crate::platform::temp_folder("mmc-settings-").unwrap();
        std::fs::write(folder.join("show.cmd"), "@echo [%pnpm_config_pm_on_fail%] [%NODE_DISABLE_COMPILE_CACHE%]\r\n").unwrap();
        assert_eq!(run_tool(&folder, &folder.join("show.cmd"), &[], &progress).unwrap(), 0);
        let captured = run_capture(&folder.join("show.cmd"), &[], None).unwrap();
        assert!(found.lock().unwrap().contains("[ignore] [1]"));
        assert!(String::from_utf8_lossy(&captured.stdout).contains("[ignore] [1]"));
        assert!(std::env::var("pnpm_config_pm_on_fail").is_err());
        let _ = std::fs::remove_dir_all(folder);
    }
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::Duration;

    #[test]
    fn cancelling_stops_the_programs_started_by_a_program() {
        let folder = std::env::temp_dir().join(format!("mmc-tree-{}", std::process::id()));
        std::fs::create_dir_all(&folder).unwrap();
        let script = folder.join("outer.cmd");
        std::fs::write(&script, "@cmd /c \"echo started & ping -n 4 127.0.0.1 >nul & echo late > late.txt\"\r\n").unwrap();
        let cancel = Arc::new(AtomicBool::new(false));
        let flag = cancel.clone();
        let progress = Progress::with_cancel(
            move |event| {
                if event.text.starts_with("started") {
                    flag.store(true, Ordering::Relaxed);
                }
            },
            cancel,
        );
        let result = run_tool(&folder, &script, &[], &progress);
        assert_eq!(result.unwrap_err().code, exit::CANCELLED);
        std::thread::sleep(Duration::from_secs(5));
        assert!(!folder.join("late.txt").exists());
        let _ = std::fs::remove_dir_all(&folder);
    }
}
