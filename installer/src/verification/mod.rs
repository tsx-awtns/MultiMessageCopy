// Nexus Realm
// File: verification/mod.rs
// Purpose: Checksums, safe archive extraction, release completeness and build checks.

use crate::definitions;
use crate::detection::sources::{SourceFolder, plugin_version};
use crate::detection::{build_files, build_has_version};
use sha2::{Digest, Sha256};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

#[derive(Clone, Copy)]
pub struct Limits {
    pub bytes: u64,
    pub entries: usize,
}

const RELEASE_LIMITS: Limits = Limits {
    bytes: 64 * 1024 * 1024,
    entries: 4000,
};

pub fn sha256_bytes(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|byte| format!("{byte:02x}")).collect()
}

pub fn sha256_file(path: &Path) -> std::io::Result<String> {
    let mut file = std::fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; 1 << 16];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(hasher.finalize().iter().map(|byte| format!("{byte:02x}")).collect())
}

pub fn parse_checksums(text: &str) -> Vec<(String, String)> {
    text.lines()
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            let hash = parts.next()?.to_ascii_lowercase();
            let name = parts.next()?.trim_start_matches('*').to_string();
            (hash.len() == 64 && hash.chars().all(|c| c.is_ascii_hexdigit())).then_some((name, hash))
        })
        .collect()
}

pub fn extract_zip(bytes: &[u8], destination: &Path) -> Result<(), String> {
    extract_archive(std::io::Cursor::new(bytes), destination, RELEASE_LIMITS, || false)
}

pub fn extract_archive(source: impl Read + std::io::Seek, destination: &Path, limits: Limits, cancelled: impl Fn() -> bool) -> Result<(), String> {
    let mut archive = zip::ZipArchive::new(source).map_err(|error| format!("The archive cannot be read: {error}"))?;
    if archive.len() > limits.entries {
        return Err("The archive has too many files.".into());
    }
    let mut total = 0u64;
    for index in 0..archive.len() {
        if cancelled() {
            return Err("Stopped by you.".into());
        }
        let mut entry = archive.by_index(index).map_err(|error| format!("The archive is damaged: {error}"))?;
        let Some(relative) = entry.enclosed_name() else {
            return Err(format!(
                "The archive contains an unsafe path: {}",
                entry.name().map(|name| name.to_string()).unwrap_or_default()
            ));
        };
        if entry.is_symlink() {
            return Err(format!(
                "The archive contains a link, which is not allowed: {}",
                entry.name().map(|name| name.to_string()).unwrap_or_default()
            ));
        }
        let target = destination.join(relative);
        if entry.is_dir() {
            std::fs::create_dir_all(&target).map_err(|error| error.to_string())?;
            continue;
        }
        total += entry.size();
        if total > limits.bytes {
            return Err("The archive is larger than allowed.".into());
        }
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
        }
        let mut file = std::fs::File::create(&target).map_err(|error| error.to_string())?;
        std::io::copy(&mut entry.by_ref().take(limits.bytes), &mut file).map_err(|error| error.to_string())?;
    }
    Ok(())
}

pub fn release_folder(extracted: &Path, version: &str) -> Result<crate::package::Package, String> {
    let name = &definitions::get().plugin.name;
    let folder = if extracted.join("index.tsx").is_file() {
        extracted.to_path_buf()
    } else {
        extracted.join(name)
    };
    if plugin_version(&folder).as_deref() != Some(version) {
        return Err(format!("The files do not belong to version {version}."));
    }
    crate::package::from_release(&folder, version)
}

pub fn assert_build(source: &SourceFolder, target: &str, app: Option<&str>, since: SystemTime, version: Option<&str>) -> Result<(), String> {
    let files = build_files(source, target, app);
    let mut targets = vec![(target.to_string(), app.map(String::from), files)];
    if target != "web" {
        let script = std::fs::read_to_string(source.root.join("scripts").join("build").join("build.mjs")).unwrap_or_default();
        for definition in &definitions::get().apps {
            let already = target == "app" && app == Some(definition.id.as_str());
            if definition.mod_id == source.mod_id && script.contains(&definition.marker) && !already {
                targets.push(("app".into(), Some(definition.id.clone()), build_files(source, "app", Some(&definition.id))));
            }
        }
        if target == "app" {
            targets.push(("desktop".into(), None, build_files(source, "desktop", None)));
        }
    }
    for (kind, app_id, files) in targets {
        for file in &files {
            let name = file.strip_prefix(&source.root).unwrap_or(file).to_string_lossy().to_string();
            let meta = std::fs::metadata(file).map_err(|_| format!("The build did not create {name}."))?;
            if meta.modified().is_ok_and(|time| time < since) {
                return Err(format!("Nothing was built: {name} is older than this run."));
            }
            if meta.len() == 0 {
                return Err(format!("The build created an empty {name}."));
            }
        }
        let Some(version) = version else { continue };
        let checked: Vec<&PathBuf> = if kind == "web" { files.iter().collect() } else { files.get(2).into_iter().collect() };
        for file in checked {
            if !build_has_version(file, version) {
                return Err(format!(
                    "The {} build does not contain {} {version}.",
                    app_id.as_deref().unwrap_or(&kind),
                    definitions::get().plugin.name
                ));
            }
        }
    }
    Ok(())
}

pub fn assert_build_without_plugin(source: &SourceFolder, target: &str, app: Option<&str>) -> Result<(), String> {
    let name = &definitions::get().plugin.name;
    let file = crate::detection::renderer_file(source, target, app).ok_or("There is no build file to check.")?;
    let text = std::fs::read_to_string(&file).map_err(|_| format!("The build file {} is missing.", file.display()))?;
    if text.contains(name.as_str()) {
        return Err(format!("The new build still contains {name}."));
    }
    Ok(())
}

pub fn report(detection: &crate::detection::Detection, installation: &crate::detection::Installation) -> crate::engine::Outcome {
    let _ = detection;
    let mut outcome = crate::engine::Outcome::success(format!("{} is in order.", installation.label));
    outcome.installation_id = Some(installation.id.clone());
    outcome.version = installation.source.plugin_version.clone();
    outcome.notes = installation.issues.clone();
    if !installation.issues.is_empty() {
        outcome.ok = false;
        outcome.code = crate::engine::exit::FAILED;
        outcome.message = format!("{} needs attention: {}", installation.label, installation.issues.join(" "));
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checksum_lines_are_read() {
        let list = parse_checksums(&format!(
            "{}  MultiMessageCopy.zip\n{} *MultiMessageCopy-Setup.exe\nnot a line",
            "a".repeat(64),
            "B".repeat(64)
        ));
        assert_eq!(list.len(), 2);
        assert_eq!(list[1], ("MultiMessageCopy-Setup.exe".to_string(), "b".repeat(64)));
    }

    #[test]
    fn unsafe_archives_are_refused() {
        let mut buffer = std::io::Cursor::new(Vec::new());
        {
            let mut writer = zip::ZipWriter::new(&mut buffer);
            writer.start_file("../evil.txt", zip::write::SimpleFileOptions::default()).unwrap();
            std::io::Write::write_all(&mut writer, b"x").unwrap();
            writer.finish().unwrap();
        }
        let folder = std::env::temp_dir().join(format!("mmc-zip-{}", std::process::id()));
        let result = extract_zip(buffer.get_ref(), &folder);
        assert!(result.is_err());
        assert!(!folder.parent().unwrap().join("evil.txt").exists());
        let _ = std::fs::remove_dir_all(&folder);
    }
}
