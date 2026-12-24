// Nexus Realm
// File: transaction/journal.rs
// Purpose: Writes and reads the transaction files that Setup and the PowerShell scripts share, and refuses damaged, foreign or unsafe content.

use super::{FORMAT_VERSION, FileRecord, Record};
use crate::definitions;
use crate::installation::lock::folder_keys;
use crate::platform::{move_patiently, write_durable};
use crate::verification::sha256_bytes;
use serde::{Deserialize, Serialize};
use std::path::{Component, Path};

pub const FILE: &str = "journal.json";
pub const PREVIOUS: &str = "journal.previous.json";
const NEXT: &str = "journal.next.json";
const FORMAT: &str = "mmc-transaction";
const OPERATIONS: [&str; 8] = ["install", "update", "repair", "rollback", "uninstall", "update-mod", "clone", "tools"];

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Damage {
    Unreadable,
    Newer,
    Unsafe(String),
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Envelope {
    format: String,
    format_version: u32,
    sha256: String,
    body: String,
}

pub fn key_of(name: &str) -> Option<String> {
    let parts: Vec<&str> = name.split('-').collect();
    let [stamp, key, random] = parts[..] else { return None };
    let hex = |text: &str, length: usize| text.len() == length && text.chars().all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c));
    let stamp_fits = stamp.len() == 15 && stamp.chars().enumerate().all(|(index, c)| if index == 8 { c == '_' } else { c.is_ascii_digit() });
    (stamp_fits && hex(key, 12) && hex(random, 8)).then(|| key.to_string())
}

pub fn write(folder: &Path, record: &Record) -> std::io::Result<()> {
    let body = serde_json::to_string(record)?;
    let envelope = Envelope {
        format: FORMAT.into(),
        format_version: FORMAT_VERSION,
        sha256: sha256_bytes(body.as_bytes()),
        body,
    };
    let next = folder.join(NEXT);
    write_durable(&next, &serde_json::to_vec_pretty(&envelope)?)?;
    let current = folder.join(FILE);
    if current.is_file() {
        move_patiently(&current, &folder.join(PREVIOUS))?;
    }
    move_patiently(&next, &current)
}

fn parse(path: &Path) -> Result<Record, Damage> {
    let text = std::fs::read_to_string(path).map_err(|_| Damage::Unreadable)?;
    let envelope: Envelope = serde_json::from_str(text.trim_start_matches('\u{feff}')).map_err(|_| Damage::Unreadable)?;
    if envelope.format != FORMAT {
        return Err(Damage::Unreadable);
    }
    if envelope.format_version > FORMAT_VERSION {
        return Err(Damage::Newer);
    }
    if sha256_bytes(envelope.body.as_bytes()) != envelope.sha256 {
        return Err(Damage::Unreadable);
    }
    serde_json::from_str(&envelope.body).map_err(|_| Damage::Unreadable)
}

pub fn read(folder: &Path, name: &str) -> Result<Record, Damage> {
    let versions = [FILE, NEXT, PREVIOUS].map(|file| parse(&folder.join(file)));
    if versions.iter().any(|version| matches!(version, Err(Damage::Newer))) {
        return Err(Damage::Newer);
    }
    let record = versions.into_iter().filter_map(Result::ok).max_by_key(|record| record.sequence).ok_or(Damage::Unreadable)?;
    check(&record, name).map_err(Damage::Unsafe)?;
    Ok(record)
}

pub fn is_inner_path(path: &str) -> bool {
    !path.is_empty()
        && !path.contains([':', '\\', '\0', '*', '?', '"', '<', '>', '|'])
        && !path.split('/').any(|part| part.is_empty() || part.ends_with(['.', ' ']))
        && Path::new(path).components().all(|part| matches!(part, Component::Normal(_)))
}

pub fn is_backup_name(name: &str) -> bool {
    name.strip_prefix(&format!("{}-", definitions::get().plugin.name))
        .is_some_and(|rest| !rest.is_empty() && rest.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'))
}

fn is_hash(text: &str, lengths: &[usize]) -> bool {
    lengths.contains(&text.len()) && text.chars().all(|c| c.is_ascii_hexdigit())
}

pub fn is_tool_name(name: &str, prefix: &str) -> bool {
    let Some(rest) = name.strip_prefix(prefix) else { return false };
    definitions::get().tools.items.iter().any(|tool| {
        rest.strip_prefix(&format!("{}-", tool.id))
            .is_some_and(|rest| !rest.is_empty() && !rest.contains("..") && rest.chars().all(|c| c.is_ascii_alphanumeric() || c == '.'))
    })
}

fn check(record: &Record, name: &str) -> Result<(), String> {
    let fail = |what: &str| Err(what.to_string());
    if record.id != name || key_of(name).as_deref() != Some(record.key.as_str()) {
        return fail("id");
    }
    let root = Path::new(&record.root);
    if !root.is_absolute() || root.components().any(|part| matches!(part, Component::ParentDir)) || !folder_keys(root).contains(&record.key) {
        return fail("root");
    }
    if !OPERATIONS.contains(&record.operation.as_str()) {
        return fail("operation");
    }
    if record.backups().iter().any(|backup| !is_backup_name(backup)) {
        return fail("backup");
    }
    for folder in [&record.plugin, &record.build].into_iter().flatten() {
        let fits = |file: &FileRecord| is_inner_path(&file.path) && is_hash(&file.sha256, &[64]);
        if !folder.files.iter().chain(&folder.written).all(fits) {
            return fail("files");
        }
        if folder.existed && folder.backup.is_none() && record.state != super::State::Preparing {
            return fail("backup");
        }
    }
    if let Some(source) = &record.source {
        let trees = [&source.saved, &source.combined].into_iter().flatten().all(|tree| is_hash(tree, &[40, 64]));
        if !is_hash(&source.before, &[40, 64]) || !is_hash(&source.after, &[40, 64]) || !trees {
            return fail("commit");
        }
        if !source.files.iter().chain(&source.shared).all(|path| is_inner_path(path)) {
            return fail("files");
        }
    }
    let own_name = root.file_name().map(|name| name.to_string_lossy().to_string()).unwrap_or_default();
    if record.partial.as_ref().is_some_and(|partial| *partial != partial_name(&own_name, name)) {
        return fail("partial");
    }
    if record.operation == "tools" && !crate::platform::same_path(root, &crate::detection::tools::managed_folder()) {
        return fail("root");
    }
    let tools = |tool: &super::ToolRecord| is_tool_name(&tool.target, "") && is_tool_name(&tool.working, "new-") && is_tool_name(&tool.aside, "old-");
    if !record.tools.iter().all(tools) {
        return fail("tools");
    }
    Ok(())
}

pub fn partial_name(folder: &str, id: &str) -> String {
    format!("{folder}.mmc-{}", id.rsplit('-').next().unwrap_or(id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::transaction::{FolderRecord, PackagesRecord, State};

    fn sample(root: &Path) -> Record {
        let key = crate::installation::lock::folder_key(root);
        Record {
            id: format!("20261223_101010-{key}-0a1b2c3d"),
            key,
            sequence: 1,
            program: "setup".into(),
            program_version: "6.5.0".into(),
            process: 1,
            operation: "update".into(),
            state: State::Applying,
            step: "plugin".into(),
            started: String::new(),
            started_at: 1,
            updated: String::new(),
            root: root.to_string_lossy().to_string(),
            mod_id: "vencord".into(),
            target: "desktop".into(),
            app: None,
            version_before: None,
            version_after: None,
            plugin: Some(FolderRecord {
                existed: true,
                backup: Some("MultiMessageCopy-a976390742ad-20261223_101010".into()),
                files: vec![FileRecord {
                    path: "src/a.ts".into(),
                    size: 1,
                    sha256: "a".repeat(64),
                }],
                ..Default::default()
            }),
            build: None,
            source: None,
            packages: PackagesRecord::default(),
            installs: None,
            partial: None,
            tools: Vec::new(),
            problems: Vec::new(),
            history: Vec::new(),
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_short_reader_does_not_stop_the_record() {
        use std::os::windows::fs::OpenOptionsExt;
        let base = crate::platform::temp_folder("mmc-journal-reader-").unwrap();
        let mut record = sample(&base);
        let folder = base.join(&record.id);
        write(&folder, &record).unwrap();
        let reader = std::fs::OpenOptions::new().read(true).share_mode(1).open(folder.join(FILE)).unwrap();
        let waiting = std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_millis(400));
            drop(reader);
        });
        record.sequence = 2;
        write(&folder, &record).unwrap();
        waiting.join().unwrap();
        assert_eq!(read(&folder, &record.id).unwrap().sequence, 2);
        assert!(!folder.join(NEXT).exists());
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn an_older_copy_is_used_if_the_newest_file_is_damaged() {
        let base = crate::platform::temp_folder("mmc-journal-").unwrap();
        let mut record = sample(&base);
        let folder = base.join(&record.id);
        write(&folder, &record).unwrap();
        record.sequence = 2;
        record.step = "dependencies".into();
        write(&folder, &record).unwrap();
        assert_eq!(read(&folder, &record.id).unwrap(), record);
        let text = std::fs::read_to_string(folder.join(FILE)).unwrap();
        std::fs::write(folder.join(FILE), text.replace("dependencies", "somethingelse")).unwrap();
        assert_eq!(read(&folder, &record.id).unwrap().sequence, 1);
        std::fs::write(folder.join(PREVIOUS), "{").unwrap();
        assert_eq!(read(&folder, &record.id), Err(Damage::Unreadable));
        std::fs::write(folder.join(FILE), text.replace("\"formatVersion\": 1", "\"formatVersion\": 9")).unwrap();
        assert_eq!(read(&folder, &record.id), Err(Damage::Newer));
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn unsafe_content_is_refused() {
        let base = crate::platform::temp_folder("mmc-unsafe-").unwrap();
        let good = sample(&base);
        let name = good.id.clone();
        assert_eq!(check(&good, &name), Ok(()));
        let broken = |change: &dyn Fn(&mut Record)| {
            let mut record = good.clone();
            change(&mut record);
            assert!(check(&record, &name).is_err());
        };
        broken(&|record| record.root = "C:\\Windows".into());
        broken(&|record| record.id = "20261223_101010-000000000000-0a1b2c3d".into());
        broken(&|record| record.operation = "format".into());
        broken(&|record| record.partial = Some("other".into()));
        for backup in ["..", "..\\x", "MultiMessageCopy-..\\..\\x", "C:\\x", "MultiMessageCopy-"] {
            broken(&|record| record.plugin.as_mut().unwrap().backup = Some(backup.into()));
        }
        for path in ["../x", "a/../../x", "C:/x", "/x", "a\\b", "a//b", "a:stream", "a."] {
            broken(&|record| record.plugin.as_mut().unwrap().files[0].path = path.into());
        }
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn names_of_transactions_are_checked() {
        assert_eq!(key_of("20261223_101010-a976390742ad-0a1b2c3d").as_deref(), Some("a976390742ad"));
        for name in [
            "",
            "20261223_101010-a976390742ad",
            "20261223-101010-a976390742ad",
            "20261223_101010-A976390742AD-0a1b2c3d",
            "../x",
        ] {
            assert_eq!(key_of(name), None);
        }
        assert!(is_tool_name("node-24.24.0", "") && is_tool_name("new-git-123", "new-") && !is_tool_name("python-3", "") && !is_tool_name("node-..", ""));
    }
}
