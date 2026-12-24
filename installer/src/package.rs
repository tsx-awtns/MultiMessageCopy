// Nexus Realm
// File: package.rs
// Purpose: The plugin package: which files belong to it, its manifest, and copying exactly those files and nothing else.

use crate::definitions;
use crate::installation::restore::{Written, part_of};
use crate::verification::{sha256_bytes, sha256_file};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PackageFile {
    pub path: String,
    pub size: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub name: String,
    pub version: String,
    pub manifest_version: u32,
    pub files: Vec<PackageFile>,
}

#[derive(Debug, Clone)]
pub struct Package {
    pub folder: PathBuf,
    pub manifest: Manifest,
}

impl Package {
    fn manifest_text(&self) -> String {
        serde_json::to_string_pretty(&self.manifest).unwrap_or_default()
    }

    pub fn written(&self) -> Written {
        let manifest = (PathBuf::from(&definitions::get().package.manifest_file), sha256_bytes(self.manifest_text().as_bytes()));
        self.manifest
            .files
            .iter()
            .map(|file| (file.path.split('/').collect(), file.sha256.clone()))
            .chain([manifest])
            .collect()
    }
}

pub fn is_package_file(path: &str) -> bool {
    let rules = &definitions::get().package;
    let name = path.replace('\\', "/");
    if name.split('/').any(|part| part.is_empty() || part == "." || part == ".." || part.starts_with('.')) {
        return false;
    }
    if rules.exclude.iter().any(|part| name.contains(part.as_str())) {
        return false;
    }
    if rules.files.iter().any(|file| file == &name) {
        return true;
    }
    rules
        .folders
        .iter()
        .any(|folder| name.starts_with(&format!("{}/", folder.path)) && folder.extensions.iter().any(|extension| name.ends_with(extension.as_str())))
}

fn walk(root: &Path, prefix: &str, found: &mut Vec<String>) -> std::io::Result<()> {
    let folder = if prefix.is_empty() { root.to_path_buf() } else { root.join(prefix) };
    let mut entries: Vec<_> = std::fs::read_dir(folder)?.flatten().collect();
    entries.sort_by_key(|entry| entry.file_name());
    for entry in entries {
        let name = entry.file_name().to_string_lossy().to_string();
        let path = if prefix.is_empty() { name } else { format!("{prefix}/{name}") };
        let kind = entry.file_type()?;
        if kind.is_symlink() {
            found.push(path);
        } else if kind.is_dir() {
            walk(root, &path, found)?;
        } else {
            found.push(path);
        }
    }
    Ok(())
}

pub fn all_files(folder: &Path) -> std::io::Result<Vec<String>> {
    let mut found = Vec::new();
    walk(folder, "", &mut found)?;
    Ok(found)
}

pub fn manifest_of(folder: &Path, version: &str) -> Result<Manifest, String> {
    let rules = &definitions::get().package;
    let missing: Vec<&str> = rules.files.iter().filter(|file| !folder.join(file).is_file()).map(String::as_str).collect();
    if !missing.is_empty() {
        return Err(format!("The plugin package is incomplete: {}.", missing.join(", ")));
    }
    let mut files = Vec::new();
    for path in all_files(folder).map_err(|error| error.to_string())?.into_iter().filter(|path| is_package_file(path)) {
        let full = folder.join(&path);
        if crate::platform::is_link(&full) {
            continue;
        }
        let size = std::fs::metadata(&full).map_err(|error| error.to_string())?.len();
        files.push(PackageFile {
            sha256: sha256_file(&full).map_err(|error| error.to_string())?,
            path,
            size,
        });
    }
    Ok(Manifest {
        name: definitions::get().plugin.name.clone(),
        version: version.to_string(),
        manifest_version: rules.manifest_version,
        files,
    })
}

pub fn from_release(folder: &Path, version: &str) -> Result<Package, String> {
    let rules = &definitions::get().package;
    let manifest_path = folder.join(&rules.manifest_file);
    if !manifest_path.is_file() {
        return Ok(Package {
            folder: folder.to_path_buf(),
            manifest: manifest_of(folder, version)?,
        });
    }
    let text = std::fs::read_to_string(&manifest_path).map_err(|error| error.to_string())?;
    let manifest: Manifest = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|_| "The package manifest cannot be read.".to_string())?;
    if manifest.name != definitions::get().plugin.name || manifest.version != version {
        return Err(format!("The package manifest does not belong to {} {version}.", definitions::get().plugin.name));
    }
    if manifest.manifest_version > rules.manifest_version {
        return Err("The package is newer than this installer. Update the installer first.".into());
    }
    for file in &manifest.files {
        if !is_package_file(&file.path) {
            return Err(format!("The release lists a file that is not part of the plugin: {}", file.path));
        }
        let full = folder.join(&file.path);
        if crate::platform::is_link(&full) || sha256_file(&full).ok().as_deref() != Some(file.sha256.as_str()) {
            return Err(format!("The file {} does not match the package manifest.", file.path));
        }
    }
    for path in all_files(folder).map_err(|error| error.to_string())? {
        if path != rules.manifest_file && !manifest.files.iter().any(|file| file.path == path) {
            return Err(format!("The release contains a file that is not part of the plugin: {path}"));
        }
    }
    if rules.files.iter().any(|required| !manifest.files.iter().any(|file| &file.path == required)) {
        return Err("The package manifest is incomplete.".into());
    }
    Ok(Package {
        folder: folder.to_path_buf(),
        manifest,
    })
}

pub fn install(package: &Package, target: &Path, others: &[(String, String)]) -> std::io::Result<()> {
    std::fs::create_dir_all(target)?;
    for file in &package.manifest.files {
        put_new(&target.join(&file.path), &std::fs::read(package.folder.join(&file.path))?)?;
    }
    for (name, text) in others {
        put_new(&target.join(name), text.as_bytes())?;
    }
    put_new(&target.join(&definitions::get().package.manifest_file), package.manifest_text().as_bytes())
}

fn put_new(to: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = to.parent() {
        std::fs::create_dir_all(parent)?;
    }
    if std::fs::symlink_metadata(to).is_ok() {
        return Err(std::io::Error::new(std::io::ErrorKind::AlreadyExists, format!("{} already exists", to.display())));
    }
    let part = part_of(to);
    let mut file = std::fs::File::create(&part)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    crate::platform::move_over(&part, to)
}

pub fn verify_installed(folder: &Path) -> Vec<String> {
    let rules = &definitions::get().package;
    let Ok(text) = std::fs::read_to_string(folder.join(&rules.manifest_file)) else {
        return vec![format!("{} is missing.", rules.manifest_file)];
    };
    let Ok(manifest) = serde_json::from_str::<Manifest>(text.trim_start_matches('\u{feff}')) else {
        return vec!["The package manifest cannot be read.".into()];
    };
    let mut problems = Vec::new();
    for file in &manifest.files {
        if sha256_file(&folder.join(&file.path)).ok().as_deref() != Some(file.sha256.as_str()) {
            problems.push(format!("{} is missing or changed.", file.path));
        }
    }
    for path in all_files(folder).unwrap_or_default() {
        if path != rules.manifest_file && path != "installed-version.json" && !manifest.files.iter().any(|file| file.path == path) {
            problems.push(format!("{path} does not belong to the plugin."));
        }
    }
    problems
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plugin_files_belong_to_the_package() {
        for allowed in [
            "index.tsx",
            "native.ts",
            "LICENSE",
            "src/client.ts",
            "src/ui/dialog.ts",
            "src/i18n/locales/de.ts",
            "styles.css",
        ] {
            assert!(is_package_file(allowed), "{allowed}");
        }
        for refused in [
            "installer/Cargo.toml",
            "installer/src/main.rs",
            "Cargo.lock",
            "MultiMessageCopy-Setup.exe",
            "tests/plugin.test.mjs",
            "scripts/build-release.mjs",
            ".git/config",
            "src/.hidden.ts",
            "src/notes.txt",
            "src/core/copy.test.ts",
            "src/types.d.ts",
            "src/../native.ts",
            "docs/images/installer.png",
            "UNKNOWN.txt",
            "setup.ps1",
        ] {
            assert!(!is_package_file(refused), "{refused}");
        }
    }

    #[test]
    fn a_release_with_an_extra_file_is_refused() {
        let folder = std::env::temp_dir().join(format!("mmc-package-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        for file in &definitions::get().package.files {
            std::fs::create_dir_all(folder.join(file).parent().unwrap()).unwrap();
            std::fs::write(folder.join(file), "x").unwrap();
        }
        std::fs::create_dir_all(folder.join("src")).unwrap();
        std::fs::write(folder.join("src").join("constants.ts"), "export const PLUGIN_VERSION = \"6.3.0\";").unwrap();
        let manifest = manifest_of(&folder, "6.3.0").unwrap();
        std::fs::write(folder.join("package-manifest.json"), serde_json::to_string(&manifest).unwrap()).unwrap();
        assert!(from_release(&folder, "6.3.0").is_ok());
        std::fs::create_dir_all(folder.join("installer")).unwrap();
        std::fs::write(folder.join("installer").join("Cargo.toml"), "[package]").unwrap();
        assert!(from_release(&folder, "6.3.0").unwrap_err().contains("installer/Cargo.toml"));
        std::fs::remove_dir_all(folder.join("installer")).unwrap();
        std::fs::write(folder.join("index.tsx"), "changed").unwrap();
        assert!(from_release(&folder, "6.3.0").unwrap_err().contains("index.tsx"));
        let _ = std::fs::remove_dir_all(&folder);
    }
}
