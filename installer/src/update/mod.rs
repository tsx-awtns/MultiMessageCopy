// Nexus Realm
// File: update/mod.rs
// Purpose: Updates one installation to the newest release, refuses silent downgrades, and updates the installer itself.

pub mod check;
pub mod client_mod;
pub mod going_back;
pub mod local_changes;
pub mod release;

use crate::detection::tools::parse_version;
use crate::detection::{Detection, Installation};
use crate::engine::{Failure, Options, Outcome, exit};
use crate::installation::install_release;
use crate::logging::Progress;
use release::{Release, fetch_verified};

pub enum Comparison {
    Newer,
    Same,
    Older,
    Unknown,
}

pub fn compare(installed: Option<&str>, available: &str) -> Comparison {
    match (installed.and_then(parse_version), parse_version(available)) {
        (Some(installed), Some(available)) if available > installed => Comparison::Newer,
        (Some(installed), Some(available)) if available == installed => Comparison::Same,
        (Some(_), Some(_)) => Comparison::Older,
        _ => Comparison::Unknown,
    }
}

pub fn update(detection: &Detection, installation: &Installation, options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    progress.step("Comparing versions", 2.0);
    let release = options.release.latest().map_err(|message| Failure::new(exit::DOWNLOAD, message))?;
    let installed = installation.source.plugin_version.as_deref();
    progress.info(format!("Installed: {}  Available: {}", installed.unwrap_or("(none)"), release.version));
    let built = crate::detection::renderer_file(&installation.source, &installation.target, installation.app.as_deref())
        .is_some_and(|file| crate::detection::build_has_version(&file, &release.version));
    match compare(installed, &release.version) {
        Comparison::Same if !options.force && built && options.update_mod => {
            return client_mod::update(detection, installation, options, progress);
        }
        Comparison::Same if !options.force && built => {
            let mut outcome = Outcome::success(format!("{} already has the newest version {}.", installation.label, release.version));
            outcome.code = if options.update_tools.is_empty() {
                exit::UP_TO_DATE
            } else {
                crate::environment::update_tools(options, progress)?.code
            };
            outcome.version = Some(release.version);
            return Ok(outcome);
        }
        Comparison::Older if !options.allow_downgrade => {
            return Err(Failure::refused(format!(
                "{} has {}, which is newer than the release {}. Nothing was changed.",
                installation.label,
                installed.unwrap_or(""),
                release.version
            )));
        }
        _ => {}
    }
    if !release.notes.is_empty() {
        for line in release.notes.lines().take(30) {
            progress.info(format!("    {line}"));
        }
    }
    install_release(
        "update",
        detection,
        &installation.source,
        &installation.target,
        installation.app.as_deref(),
        &release,
        None,
        options,
        progress,
    )
}

pub fn newest(options: &Options) -> Result<Release, Failure> {
    options.release.latest().map_err(|message| Failure::new(exit::DOWNLOAD, message))
}

pub fn self_update(options: &Options, progress: &Progress) -> Result<Outcome, Failure> {
    let release = newest(options)?;
    if !matches!(compare(Some(crate::VERSION), &release.version), Comparison::Newer) {
        let mut outcome = Outcome::success(format!("The installation manager {} is up to date.", crate::VERSION));
        outcome.code = exit::UP_TO_DATE;
        return Ok(outcome);
    }
    let (Some(url), Some(sha256)) = (&release.setup_url, &release.setup_sha256) else {
        return Err(Failure::new(exit::DOWNLOAD, format!("Release {} has no installer with a checksum.", release.version)));
    };
    progress.info(format!("Downloading {url}"));
    let bytes = fetch_verified(url, sha256, 64 * 1024 * 1024).map_err(|message| Failure::new(exit::DOWNLOAD, message))?;
    progress.ok("Checksum verified.");
    let target = crate::configuration::installed_setup();
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let temporary = target.with_extension("exe.new");
    std::fs::write(&temporary, &bytes)?;
    let old = target.with_extension("exe.old");
    let _ = std::fs::remove_file(&old);
    if target.exists() {
        std::fs::rename(&target, &old)?;
    }
    std::fs::rename(&temporary, &target)?;
    let mut outcome = Outcome::success(format!(
        "The installation manager was updated to {}. Start it again to use the new version.",
        release.version
    ));
    outcome.version = Some(release.version);
    Ok(outcome)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_are_compared_safely() {
        assert!(matches!(compare(Some("6.2.0"), "6.3.0"), Comparison::Newer));
        assert!(matches!(compare(Some("6.3.0"), "6.3.0"), Comparison::Same));
        assert!(matches!(compare(Some("6.10.0"), "6.9.0"), Comparison::Older));
        assert!(matches!(compare(None, "6.3.0"), Comparison::Unknown));
    }
}
