// Nexus Realm
// File: platform/mod.rs
// Purpose: Windows details: known folders, hidden child processes, running processes and the registry.

pub mod processes;

use std::env;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::RwLock;

#[cfg(windows)]
use std::os::windows::{ffi::OsStrExt, process::CommandExt};

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
static TOOL_FOLDERS: RwLock<Vec<PathBuf>> = RwLock::new(Vec::new());

pub fn use_tool_folders(folders: Vec<PathBuf>) {
    if let Ok(mut current) = TOOL_FOLDERS.write() {
        *current = folders;
    }
}

fn tool_folders() -> Vec<PathBuf> {
    TOOL_FOLDERS.read().map(|folders| folders.clone()).unwrap_or_default()
}

fn search_path() -> Vec<PathBuf> {
    let mut folders = tool_folders();
    if let Some(path) = env::var_os("PATH") {
        folders.extend(env::split_paths(&path));
    }
    folders
}

pub fn env_path(name: &str) -> Option<PathBuf> {
    env::var_os(name).filter(|value| !value.is_empty()).map(PathBuf::from)
}

pub fn roaming() -> PathBuf {
    env_path("APPDATA").unwrap_or_else(|| home().join("AppData").join("Roaming"))
}

pub fn local() -> PathBuf {
    env_path("LOCALAPPDATA").unwrap_or_else(|| home().join("AppData").join("Local"))
}

pub fn home() -> PathBuf {
    env_path("USERPROFILE").unwrap_or_else(|| PathBuf::from("C:\\"))
}

pub fn remove_folder(folder: &Path) -> bool {
    for _ in 0..40 {
        if std::fs::remove_dir_all(folder).is_ok() || !folder.exists() {
            return true;
        }
        std::thread::sleep(std::time::Duration::from_millis(150));
    }
    false
}

pub fn temp_folder(prefix: &str) -> std::io::Result<PathBuf> {
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|time| time.as_nanos()).unwrap_or(0);
    let folder = env::temp_dir().join(format!("{prefix}{}-{stamp:x}", std::process::id()));
    std::fs::create_dir_all(&folder)?;
    Ok(folder)
}

pub fn hidden(program: impl AsRef<OsStr>) -> Command {
    let mut command = Command::new(program);
    command.stdin(Stdio::null());
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    command
}

pub fn run_capture(program: &Path, args: &[&str], folder: Option<&Path>) -> std::io::Result<Output> {
    let mut command = launcher(program);
    command.args(args).env("GIT_OPTIONAL_LOCKS", "0").stdout(Stdio::piped()).stderr(Stdio::piped());
    if let Some(folder) = folder {
        command.current_dir(folder);
    }
    command.output()
}

pub const TOOL_SETTINGS: [(&str, &str); 2] = [("pnpm_config_pm_on_fail", "ignore"), ("NODE_DISABLE_COMPILE_CACHE", "1")];

pub fn launcher(program: &Path) -> Command {
    let mut command = hidden(program);
    command.envs(TOOL_SETTINGS);
    if !tool_folders().is_empty()
        && let Ok(path) = env::join_paths(search_path())
    {
        command.env("PATH", path);
    }
    command
}

pub fn which(name: &str) -> Option<PathBuf> {
    let extensions: Vec<String> = env::var("PATHEXT")
        .unwrap_or_else(|_| ".COM;.EXE;.BAT;.CMD".into())
        .split(';')
        .filter(|item| !item.is_empty())
        .map(|item| item.to_ascii_lowercase())
        .collect();
    let preferred = [".exe", ".cmd", ".bat", ".com"];
    for folder in search_path() {
        for extension in preferred.iter().filter(|item| extensions.iter().any(|known| known == *item)) {
            let candidate = folder.join(format!("{name}{extension}"));
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn normalize(path: &Path) -> PathBuf {
    let absolute = if path.is_absolute() {
        path.to_path_buf()
    } else {
        env::current_dir().map(|folder| folder.join(path)).unwrap_or_else(|_| path.to_path_buf())
    };
    let mut parts: Vec<std::path::Component> = Vec::new();
    for component in absolute.components() {
        match component {
            std::path::Component::CurDir => {}
            std::path::Component::ParentDir => {
                if matches!(parts.last(), Some(std::path::Component::Normal(_))) {
                    parts.pop();
                }
            }
            other => parts.push(other),
        }
    }
    let text = parts.iter().collect::<PathBuf>().to_string_lossy().replace('/', "\\");
    if text.len() > 3 {
        PathBuf::from(text.trim_end_matches('\\'))
    } else {
        PathBuf::from(text)
    }
}

pub fn same_path(left: &Path, right: &Path) -> bool {
    if let (Ok(left), Ok(right)) = (std::fs::canonicalize(left), std::fs::canonicalize(right)) {
        return left.to_string_lossy().eq_ignore_ascii_case(&right.to_string_lossy());
    }
    normalize(left).to_string_lossy().eq_ignore_ascii_case(&normalize(right).to_string_lossy())
}

pub fn is_inside(child: &Path, parent: &Path) -> bool {
    let child = normalize(child).to_string_lossy().to_ascii_lowercase();
    let parent = normalize(parent).to_string_lossy().to_ascii_lowercase();
    child == parent || child.starts_with(&(parent.trim_end_matches('\\').to_string() + "\\"))
}

pub fn is_link(path: &Path) -> bool {
    std::fs::symlink_metadata(path)
        .map(|meta| meta.file_type().is_symlink() || is_reparse_point(&meta))
        .unwrap_or(false)
}

#[cfg(windows)]
fn is_reparse_point(meta: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    meta.file_attributes() & 0x400 != 0
}

#[cfg(not(windows))]
fn is_reparse_point(_: &std::fs::Metadata) -> bool {
    false
}

pub fn write_durable(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let temporary = path.with_extension("mmc-new");
    let mut file = std::fs::File::create(&temporary)?;
    std::io::Write::write_all(&mut file, bytes)?;
    file.sync_all()?;
    drop(file);
    move_patiently(&temporary, path)
}

pub fn move_patiently(from: &Path, to: &Path) -> std::io::Result<()> {
    for _ in 0..60 {
        match move_over(from, to) {
            Err(_) if from.is_file() => std::thread::sleep(std::time::Duration::from_millis(50)),
            result => return result,
        }
    }
    move_over(from, to)
}

pub fn flush_file(path: &Path) {
    if let Ok(file) = std::fs::OpenOptions::new().write(true).open(path) {
        let _ = file.sync_all();
    }
}

#[cfg(windows)]
pub fn move_over(from: &Path, to: &Path) -> std::io::Result<()> {
    use windows_sys::Win32::Storage::FileSystem::{MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH, MoveFileExW};
    let [from, to] = [from, to].map(|path| path.as_os_str().encode_wide().chain([0]).collect::<Vec<u16>>());
    if unsafe { MoveFileExW(from.as_ptr(), to.as_ptr(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH) } == 0 {
        return Err(std::io::Error::last_os_error());
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn move_over(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::rename(from, to)
}

pub fn real_path(path: &Path) -> PathBuf {
    let Ok(real) = std::fs::canonicalize(path) else {
        let path = normalize(path);
        return match (path.parent(), path.file_name()) {
            (Some(parent), Some(name)) => real_path(parent).join(name),
            _ => path,
        };
    };
    let text = real.to_string_lossy();
    match text.strip_prefix(r"\\?\UNC\") {
        Some(rest) => PathBuf::from(format!(r"\\{rest}")),
        None => PathBuf::from(text.strip_prefix(r"\\?\").unwrap_or(&text)),
    }
}

#[cfg(windows)]
pub fn link_folder(link: &Path, target: &Path) -> std::io::Result<()> {
    use std::os::windows::fs::OpenOptionsExt;
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Storage::FileSystem::{FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT};
    use windows_sys::Win32::System::IO::DeviceIoControl;
    use windows_sys::Win32::System::Ioctl::FSCTL_SET_REPARSE_POINT;
    const MOUNT_POINT: u32 = 0xA000_0003;
    let shown: Vec<u16> = real_path(target).as_os_str().encode_wide().collect();
    let real: Vec<u16> = r"\??\".encode_utf16().chain(shown.iter().copied()).collect();
    let (real_bytes, shown_bytes) = (real.len() * 2, shown.len() * 2);
    let mut data: Vec<u8> = Vec::new();
    data.extend(MOUNT_POINT.to_le_bytes());
    data.extend(((8 + real_bytes + 2 + shown_bytes + 2) as u16).to_le_bytes());
    data.extend(0u16.to_le_bytes());
    for number in [0, real_bytes, real_bytes + 2, shown_bytes] {
        data.extend((number as u16).to_le_bytes());
    }
    for unit in real.into_iter().chain([0]).chain(shown).chain([0]) {
        data.extend(unit.to_le_bytes());
    }
    std::fs::create_dir(link)?;
    let folder = std::fs::OpenOptions::new()
        .write(true)
        .custom_flags(FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT)
        .open(link)?;
    let mut returned = 0;
    let done = unsafe {
        DeviceIoControl(
            folder.as_raw_handle() as _,
            FSCTL_SET_REPARSE_POINT,
            data.as_ptr().cast(),
            data.len() as u32,
            std::ptr::null_mut(),
            0,
            &mut returned,
            std::ptr::null_mut(),
        )
    };
    if done == 0 {
        let error = std::io::Error::last_os_error();
        drop(folder);
        let _ = std::fs::remove_dir(link);
        return Err(error);
    }
    Ok(())
}

#[cfg(all(unix, not(windows)))]
pub fn link_folder(link: &Path, target: &Path) -> std::io::Result<()> {
    std::os::unix::fs::symlink(target, link)
}

#[cfg(windows)]
pub fn registry_uninstall_folders(label: &str) -> Vec<PathBuf> {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};
    let mut folders = Vec::new();
    for hive in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
        let Ok(key) = RegKey::predef(hive).open_subkey_with_flags("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", KEY_READ) else {
            continue;
        };
        for name in key.enum_keys().flatten() {
            let Ok(entry) = key.open_subkey_with_flags(&name, KEY_READ) else { continue };
            let display: String = entry.get_value("DisplayName").unwrap_or_default();
            let uninstall: String = entry.get_value("UninstallString").unwrap_or_default();
            let matches = display == label
                || display
                    .strip_prefix(label)
                    .is_some_and(|rest| rest.starts_with(' ') && rest[1..].starts_with(|c: char| c.is_ascii_digit()));
            if !matches || uninstall.is_empty() {
                continue;
            }
            let trimmed = uninstall.trim_matches('"');
            if let Some(index) = trimmed.to_ascii_lowercase().find("\\uninstall ") {
                folders.push(PathBuf::from(&trimmed[..index]));
            }
        }
    }
    folders
}

#[cfg(not(windows))]
pub fn registry_uninstall_folders(_: &str) -> Vec<PathBuf> {
    Vec::new()
}

#[cfg(windows)]
pub fn file_version(path: &Path) -> Option<String> {
    use windows_sys::Win32::Storage::FileSystem::{GetFileVersionInfoSizeW, GetFileVersionInfoW, VS_FIXEDFILEINFO, VerQueryValueW};
    let name: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
    let root: [u16; 2] = [u16::from(b'\\'), 0];
    unsafe {
        let size = GetFileVersionInfoSizeW(name.as_ptr(), std::ptr::null_mut());
        if size == 0 {
            return None;
        }
        let mut data = vec![0u8; size as usize];
        let mut found = std::ptr::null_mut();
        let mut length = 0;
        if GetFileVersionInfoW(name.as_ptr(), 0, size, data.as_mut_ptr().cast()) == 0
            || VerQueryValueW(data.as_ptr().cast(), root.as_ptr(), &mut found, &mut length) == 0
            || (length as usize) < std::mem::size_of::<VS_FIXEDFILEINFO>()
        {
            return None;
        }
        let info = found.cast::<VS_FIXEDFILEINFO>().read_unaligned();
        Some(format!("{}.{}.{}", info.dwFileVersionMS >> 16, info.dwFileVersionMS & 0xffff, info.dwFileVersionLS >> 16))
    }
}

#[cfg(not(windows))]
pub fn file_version(_: &Path) -> Option<String> {
    None
}

#[cfg(windows)]
pub fn browser_paths() -> Vec<(String, PathBuf)> {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};
    let names = [
        ("Microsoft Edge", "msedge.exe"),
        ("Google Chrome", "chrome.exe"),
        ("Brave", "brave.exe"),
        ("Opera", "opera.exe"),
        ("Vivaldi", "vivaldi.exe"),
        ("Firefox", "firefox.exe"),
    ];
    let mut found = Vec::new();
    for (label, exe) in names {
        for hive in [HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE] {
            let path = format!("Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\{exe}");
            let Ok(key) = RegKey::predef(hive).open_subkey_with_flags(path, KEY_READ) else {
                continue;
            };
            let value: String = key.get_value("").unwrap_or_default();
            let program = PathBuf::from(value.trim_matches('"'));
            if program.is_file() {
                found.push((label.to_string(), program));
                break;
            }
        }
    }
    found
}

#[cfg(not(windows))]
pub fn browser_paths() -> Vec<(String, PathBuf)> {
    Vec::new()
}

#[cfg(windows)]
pub fn attach_parent_console() -> bool {
    use windows_sys::Win32::System::Console::{ATTACH_PARENT_PROCESS, AttachConsole};
    unsafe { AttachConsole(ATTACH_PARENT_PROCESS) != 0 }
}

#[cfg(not(windows))]
pub fn attach_parent_console() -> bool {
    true
}

#[cfg(windows)]
pub fn free_space(path: &Path) -> Option<u64> {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    let existing = path.ancestors().find(|folder| folder.is_dir())?;
    let wide: Vec<u16> = existing.as_os_str().encode_wide().chain([0]).collect();
    let mut free = 0u64;
    let done = unsafe { GetDiskFreeSpaceExW(wide.as_ptr(), &mut free, std::ptr::null_mut(), std::ptr::null_mut()) };
    (done != 0).then_some(free)
}

#[cfg(not(windows))]
pub fn free_space(_: &Path) -> Option<u64> {
    None
}

#[cfg(windows)]
pub fn display_language() -> Option<String> {
    use windows_sys::Win32::Globalization::{GetUserPreferredUILanguages, MUI_LANGUAGE_NAME};
    let mut count = 0u32;
    let mut length = 0u32;
    let known = unsafe { GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut count, std::ptr::null_mut(), &mut length) };
    if known == 0 || length == 0 {
        return None;
    }
    let mut buffer = vec![0u16; length as usize];
    let read = unsafe { GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut count, buffer.as_mut_ptr(), &mut length) };
    let first: Vec<u16> = buffer.into_iter().take_while(|unit| *unit != 0).collect();
    (read != 0 && !first.is_empty()).then(|| String::from_utf16_lossy(&first))
}

#[cfg(not(windows))]
pub fn display_language() -> Option<String> {
    None
}

pub fn open_in_explorer(path: &Path) {
    let _ = hidden("explorer.exe").arg(path).spawn();
}

pub fn open_url(url: &str) {
    if url.starts_with("https://") {
        let _ = hidden("rundll32.exe").arg("url.dll,FileProtocolHandler").arg(url).spawn();
    }
}

#[cfg(windows)]
pub fn apps_use_dark_theme() -> bool {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize")
        .and_then(|key| key.get_value::<u32, _>("AppsUseLightTheme"))
        .is_ok_and(|light| light == 0)
}

#[cfg(not(windows))]
pub fn apps_use_dark_theme() -> bool {
    false
}

#[cfg(windows)]
pub fn accent_shade(index: usize) -> Option<[u8; 3]> {
    use winreg::RegKey;
    use winreg::enums::HKEY_CURRENT_USER;
    let key = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey("Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Accent")
        .ok()?;
    let palette = key.get_raw_value("AccentPalette").ok()?.bytes;
    let color = palette.get(index * 4..index * 4 + 3)?;
    Some([color[0], color[1], color[2]])
}

#[cfg(not(windows))]
pub fn accent_shade(_: usize) -> Option<[u8; 3]> {
    None
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn removing_a_folder_with_a_link_keeps_what_it_points_to() {
        let base = temp_folder("mmc-link-").unwrap();
        std::fs::create_dir_all(base.join("real").join("inner")).unwrap();
        std::fs::write(base.join("real").join("inner").join("file.txt"), "kept").unwrap();
        std::fs::create_dir_all(base.join("work")).unwrap();
        link_folder(&base.join("work").join("link"), &base.join("real")).unwrap();
        assert!(is_link(&base.join("work").join("link")));
        assert_eq!(std::fs::read_to_string(base.join("work/link/inner/file.txt")).unwrap(), "kept");
        assert!(same_path(&real_path(&base.join("work").join("link")), &base.join("real")));
        assert!(remove_folder(&base.join("work")));
        assert!(base.join("real").join("inner").join("file.txt").is_file());
        assert!(remove_folder(&base));
    }

    #[test]
    fn a_durable_write_replaces_the_file() {
        let base = temp_folder("mmc-durable-").unwrap();
        let file = base.join("a.json");
        write_durable(&file, b"1").unwrap();
        write_durable(&file, b"2").unwrap();
        assert_eq!(std::fs::read(&file).unwrap(), b"2");
        assert_eq!(std::fs::read_dir(&base).unwrap().count(), 1);
        assert!(remove_folder(&base));
    }
}
