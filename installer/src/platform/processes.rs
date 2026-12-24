// Nexus Realm
// File: platform/processes.rs
// Purpose: Lists running programs with their full path and closes only the ones that belong to a chosen client.

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

const TICKS_BEFORE_1970: u64 = 116_444_736_000_000_000;

#[derive(Debug, Clone)]
pub struct RunningProcess {
    pub id: u32,
    pub parent: u32,
    pub name: String,
    pub path: Option<PathBuf>,
    pub started: Option<SystemTime>,
}

#[cfg(windows)]
pub fn list() -> Vec<RunningProcess> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS};
    let mut found = Vec::new();
    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return found;
        }
        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut more = Process32FirstW(snapshot, &mut entry) != 0;
        while more {
            let length = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
            let name = String::from_utf16_lossy(&entry.szExeFile[..length]);
            let (path, started) = details(entry.th32ProcessID);
            found.push(RunningProcess {
                id: entry.th32ProcessID,
                parent: entry.th32ParentProcessID,
                name,
                path,
                started,
            });
            more = Process32NextW(snapshot, &mut entry) != 0;
        }
        CloseHandle(snapshot);
    }
    found
}

#[cfg(windows)]
fn details(id: u32) -> (Option<PathBuf>, Option<SystemTime>) {
    use windows_sys::Win32::Foundation::{CloseHandle, FILETIME};
    use windows_sys::Win32::System::Threading::{GetProcessTimes, OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, QueryFullProcessImageNameW};
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, id);
        if handle.is_null() {
            return (None, None);
        }
        let mut times: [FILETIME; 4] = std::mem::zeroed();
        let [created, exited, kernel, user] = &mut times;
        let timed = GetProcessTimes(handle, created, exited, kernel, user) != 0;
        let mut buffer = [0u16; 1024];
        let mut size = buffer.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, PROCESS_NAME_WIN32, buffer.as_mut_ptr(), &mut size) != 0;
        CloseHandle(handle);
        let path = ok.then(|| PathBuf::from(String::from_utf16_lossy(&buffer[..size as usize])));
        (path, if timed { time_of(times[0].dwHighDateTime, times[0].dwLowDateTime) } else { None })
    }
}

fn time_of(high: u32, low: u32) -> Option<SystemTime> {
    let ticks = ((u64::from(high) << 32) | u64::from(low)).checked_sub(TICKS_BEFORE_1970)?;
    Some(SystemTime::UNIX_EPOCH + Duration::from_nanos(ticks * 100))
}

#[cfg(windows)]
pub fn terminate(id: u32) -> bool {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_TERMINATE, TerminateProcess};
    unsafe {
        let handle = OpenProcess(PROCESS_TERMINATE, 0, id);
        if handle.is_null() {
            return false;
        }
        let ok = TerminateProcess(handle, 0) != 0;
        CloseHandle(handle);
        ok
    }
}

#[cfg(not(windows))]
pub fn list() -> Vec<RunningProcess> {
    Vec::new()
}

#[cfg(not(windows))]
pub fn terminate(_: u32) -> bool {
    false
}

pub fn in_folder(name: &str, folder: &Path) -> Vec<RunningProcess> {
    list()
        .into_iter()
        .filter(|process| process.name.eq_ignore_ascii_case(name) && process.path.as_deref().is_some_and(|path| super::is_inside(path, folder)))
        .collect()
}

pub fn stop_all(name: &str, folder: &Path) -> bool {
    for process in in_folder(name, folder) {
        terminate(process.id);
    }
    for _ in 0..40 {
        if in_folder(name, folder).is_empty() {
            return true;
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
    }
    false
}

#[cfg(windows)]
pub struct ProcessTree(windows_sys::Win32::Foundation::HANDLE);

#[cfg(windows)]
impl ProcessTree {
    pub fn of(child: &std::process::Child) -> Option<Self> {
        use std::os::windows::io::AsRawHandle;
        use windows_sys::Win32::System::JobObjects::{
            AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
            SetInformationJobObject,
        };
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return None;
            }
            let tree = Self(job);
            let mut limits: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                (&raw const limits).cast(),
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );
            (AssignProcessToJobObject(job, child.as_raw_handle() as _) != 0).then_some(tree)
        }
    }

    pub fn stop(&self) {
        unsafe {
            windows_sys::Win32::System::JobObjects::TerminateJobObject(self.0, 1);
        }
    }
}

#[cfg(windows)]
impl Drop for ProcessTree {
    fn drop(&mut self) {
        unsafe {
            windows_sys::Win32::Foundation::CloseHandle(self.0);
        }
    }
}

#[cfg(not(windows))]
pub struct ProcessTree;

#[cfg(not(windows))]
impl ProcessTree {
    pub fn of(_: &std::process::Child) -> Option<Self> {
        None
    }

    pub fn stop(&self) {}
}
