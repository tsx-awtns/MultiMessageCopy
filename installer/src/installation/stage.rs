// Nexus Realm
// File: installation/stage.rs
// Purpose: Builds Vencord or Equicord in a separate working folder and moves only checked files of known origin into the real build folder.

use super::restore::{Content, Written, part_of, write_over};
use super::run::{Runner, args, run_tool};
use crate::detection::sources::{SourceFolder, read_source};
use crate::engine::{Failure, exit};
use crate::logging::Progress;
use crate::platform::{is_link, link_folder, real_path};
use crate::update::client_mod;
use crate::verification::{assert_build, assert_build_without_plugin, sha256_file};
use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const PACKAGES: &str = "node_modules";
const NO_INSTALL: &str = "--config.verify-deps-before-run=false";

pub struct Stage {
    source: SourceFolder,
    pub written: Written,
}

fn copy_sources(from: &Path, to: &Path, linked: &[OsString]) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for entry in std::fs::read_dir(from)? {
        let entry = entry?;
        let (path, name) = (entry.path(), entry.file_name());
        let target = to.join(&name);
        if name == ".git" || (name == "dist" && linked.contains(&name)) {
            continue;
        }
        if is_link(&path) || name == PACKAGES || linked.contains(&name) {
            let real = real_path(&path);
            if real.is_dir() {
                link_folder(&target, &real)?;
            } else if real.is_file() {
                std::fs::copy(&real, &target)?;
            }
        } else if entry.file_type()?.is_dir() {
            copy_sources(&path, &target, &[])?;
        } else {
            std::fs::copy(&path, &target)?;
        }
    }
    Ok(())
}

fn unrelated(source: &SourceFolder) -> Vec<OsString> {
    let mut found = vec![OsString::from("dist")];
    let Ok(text) = client_mod::read(&source.root, &["ls-tree", "-z", "--name-only", "HEAD"]) else {
        return found;
    };
    let tracked = crate::update::local_changes::names(&text);
    let folders = std::fs::read_dir(&source.root).into_iter().flatten().flatten().filter(|entry| entry.path().is_dir());
    found.extend(
        folders
            .map(|entry| entry.file_name())
            .filter(|name| !tracked.iter().any(|item| name.to_str() == Some(item.as_str()))),
    );
    found
}

fn packages_state(root: &Path) -> Vec<Option<String>> {
    [".modules.yaml", ".pnpm-workspace-state-v1.json", ".pnpm-workspace-state.json", ".pnpm/lock.yaml"]
        .iter()
        .map(|name| sha256_file(&root.join(PACKAGES).join(name)).ok())
        .collect()
}

impl Stage {
    pub fn build(source: &SourceFolder, folder: PathBuf, runner: &Runner, target: &str, app: Option<&str>, version: Option<&str>, progress: &Progress) -> Result<Self, Failure> {
        let failed = |reason: String| Failure::new(exit::BUILD, reason);
        progress.info(format!("Building {} in a separate folder", source.label));
        copy_sources(&source.root, &folder, &unrelated(source)).map_err(|error| failed(format!("The separate build folder could not be prepared: {error}.")))?;
        if source.is_git {
            let git = client_mod::read(&source.root, &["rev-parse", "--absolute-git-dir"])?;
            std::fs::write(folder.join(".git"), format!("gitdir: {git}\n"))?;
        }
        let staged = read_source(&folder).ok_or_else(|| failed("The separate build folder could not be prepared: package.json.".into()))?;
        let since = SystemTime::now() - Duration::from_secs(2);
        let before = packages_state(&source.root);
        let mut command: Vec<OsString> = runner.prefix.clone();
        command.extend(args(&[NO_INSTALL, if target == "web" { "buildWeb" } else { "build" }]));
        let code = run_tool(&folder, &runner.program, &command, progress)?;
        if code != 0 {
            return Err(failed(format!("The build failed (exit {code}).")));
        }
        if packages_state(&source.root) != before {
            return Err(failed("The build changed the installed packages.".into()));
        }
        assert_build(&staged, target, app, since, version)
            .and_then(|()| match version {
                Some(_) => Ok(()),
                None => assert_build_without_plugin(&staged, target, app),
            })
            .map_err(failed)?;
        let built = Content::read(&staged.dist())?;
        let written = built.names().map(|name| (name.clone(), built.hash_of(name).unwrap_or_default().to_string())).collect();
        Ok(Self { source: staged, written })
    }

    fn unpacked(&self) -> Vec<PathBuf> {
        let mut found: Vec<PathBuf> = self
            .written
            .keys()
            .flat_map(|name| name.ancestors().skip(1))
            .filter(|folder| folder.file_name().is_some_and(|name| name.to_string_lossy().ends_with("-unpacked")))
            .map(Path::to_path_buf)
            .collect();
        found.sort();
        found.dedup();
        found
    }

    pub fn activate(&self, dist: &Path, original: &[crate::transaction::FileRecord], planned: &Path) -> Result<(), Failure> {
        let original = super::restore::from_records(original);
        let changed = |name: &Path| {
            Failure::refused(format!(
                "Another program changed the build at the same time: dist/{}.",
                name.to_string_lossy().replace('\\', "/")
            ))
        };
        let as_before = |name: &Path| {
            let path = dist.join(name);
            match original.get(name) {
                Some(hash) => sha256_file(&path).is_ok_and(|now| now == *hash),
                None => std::fs::symlink_metadata(&path).is_err(),
            }
        };
        let folders = self.unpacked();
        let old: Vec<&PathBuf> = original
            .keys()
            .filter(|name| !self.written.contains_key(*name) && folders.iter().any(|folder| name.starts_with(folder)))
            .collect();
        for name in self.written.keys().chain(old.iter().copied()) {
            if !as_before(name) {
                return Err(changed(name));
            }
        }
        for (name, hash) in &self.written {
            let (from, to) = (self.source.dist().join(name), dist.join(name));
            if original.get(name) == Some(hash) && sha256_file(&to).is_ok_and(|now| now == *hash) {
                continue;
            }
            super::restore::repeat_io(|| {
                write_over(&from, &to, || {
                    let copy = planned.join(name);
                    if let Some(parent) = copy.parent() {
                        std::fs::create_dir_all(parent)?;
                    }
                    std::fs::copy(&from, &copy)?;
                    crate::platform::flush_file(&copy);
                    Ok(())
                })
            })
            .map_err(|error| Failure::new(exit::BUILD, format!("dist/{} could not be written: {error}.", name.to_string_lossy().replace('\\', "/"))))?;
            crate::transaction::point("activating");
        }
        for name in old {
            super::restore::repeat_io(|| std::fs::remove_file(dist.join(name)))?;
        }
        Ok(())
    }
}

pub fn assert_active(dist: &Path, written: &Written) -> Result<(), Failure> {
    for (name, hash) in written {
        let path = dist.join(name);
        if !sha256_file(&path).is_ok_and(|now| now == *hash) || part_of(&path).exists() {
            return Err(Failure::new(
                exit::BUILD,
                format!("The build is not as expected: dist/{}.", name.to_string_lossy().replace('\\', "/")),
            ));
        }
    }
    Ok(())
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use crate::transaction::FileRecord;
    use crate::verification::sha256_bytes;

    fn stage(base: &Path, files: &[(&str, &str)]) -> Stage {
        let root = base.join("stage");
        std::fs::create_dir_all(root.join("src")).unwrap();
        std::fs::write(root.join("package.json"), "{\"name\":\"vencord\"}").unwrap();
        for (name, text) in files {
            let path = root.join("dist").join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        Stage {
            source: read_source(&root).unwrap(),
            written: files.iter().map(|(name, text)| (PathBuf::from(name), sha256_bytes(text.as_bytes()))).collect(),
        }
    }

    fn old(dist: &Path, files: &[(&str, &str)]) -> Vec<FileRecord> {
        for (name, text) in files {
            let path = dist.join(name);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, text).unwrap();
        }
        Content::read(dist).unwrap().records()
    }

    #[test]
    fn only_built_files_are_replaced() {
        let base = crate::platform::temp_folder("mmc-stage-").unwrap();
        let dist = base.join("dist");
        let original = old(&dist, &[("a.js", "1"), ("other.js", "o"), ("x-unpacked/old.js", "1"), ("x-unpacked/a.js", "1")]);
        let stage = stage(&base, &[("a.js", "2"), ("x-unpacked/a.js", "2"), ("b/new.js", "2")]);
        stage
            .activate(&dist, &original, &base.join("planned"))
            .unwrap_or_else(|failure| panic!("{}", failure.message));
        assert_active(&dist, &stage.written).unwrap_or_else(|failure| panic!("{}", failure.message));
        assert_eq!(std::fs::read_to_string(dist.join("other.js")).unwrap(), "o");
        assert!(!dist.join("x-unpacked/old.js").exists() && dist.join("b/new.js").is_file());
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn nothing_is_replaced_if_somebody_else_changed_the_build() {
        let base = crate::platform::temp_folder("mmc-stage-other-").unwrap();
        let dist = base.join("dist");
        let original = old(&dist, &[("a.js", "1"), ("b.js", "1")]);
        let stage = stage(&base, &[("a.js", "2"), ("b.js", "2")]);
        std::fs::write(dist.join("b.js"), "mine").unwrap();
        assert!(stage.activate(&dist, &original, &base.join("planned")).is_err());
        assert_eq!(std::fs::read_to_string(dist.join("a.js")).unwrap(), "1");
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn links_and_packages_are_not_copied() {
        let base = crate::platform::temp_folder("mmc-stage-links-").unwrap();
        let root = base.join("root");
        for name in ["src/plugins", "node_modules/a", "dist", ".git", "packages/x/node_modules/b"] {
            std::fs::create_dir_all(root.join(name)).unwrap();
        }
        std::fs::create_dir_all(base.join("elsewhere")).unwrap();
        link_folder(&root.join("src/mine"), &base.join("elsewhere")).unwrap();
        copy_sources(&root, &base.join("copy"), &[OsString::from("dist")]).unwrap();
        let copy = base.join("copy");
        assert!(is_link(&copy.join("node_modules")) && is_link(&copy.join("packages/x/node_modules")) && is_link(&copy.join("src/mine")));
        assert!(!copy.join("dist").exists() && !copy.join(".git").exists() && !is_link(&copy.join("src/plugins")));
        assert!(crate::platform::remove_folder(&copy));
        assert!(root.join("node_modules/a").is_dir() && base.join("elsewhere").is_dir());
        let _ = std::fs::remove_dir_all(base);
    }
}
