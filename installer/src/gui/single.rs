// Nexus Realm
// File: gui/single.rs
// Purpose: Keeps one setup window per user and version. A second start hands its command over and brings the open window to the front.

use super::Request;
use eframe::egui;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

fn request_file() -> PathBuf {
    crate::configuration::local_folder().join("open-request.json")
}

pub fn take_request() -> Option<Request> {
    let file = request_file();
    let value = crate::configuration::read_json(&file);
    let _ = std::fs::remove_file(&file);
    let arguments: Vec<String> = serde_json::from_value(value?).ok()?;
    crate::cli::window_request(&arguments)
}

#[cfg(windows)]
pub struct Single {
    mutex: windows_sys::Win32::Foundation::HANDLE,
    event: windows_sys::Win32::Foundation::HANDLE,
}

#[cfg(windows)]
impl Drop for Single {
    fn drop(&mut self) {
        use windows_sys::Win32::Foundation::CloseHandle;
        unsafe {
            CloseHandle(self.mutex);
            CloseHandle(self.event);
        }
    }
}

#[cfg(windows)]
fn name(kind: &str) -> Vec<u16> {
    let user = crate::configuration::installation_id("window", crate::VERSION, &crate::configuration::local_folder());
    format!("Local\\MultiMessageCopy-Setup-{kind}-{user}").encode_utf16().chain([0]).collect()
}

#[cfg(windows)]
pub fn claim(arguments: &[String]) -> Option<Single> {
    use windows_sys::Win32::Foundation::{ERROR_ALREADY_EXISTS, GetLastError};
    use windows_sys::Win32::System::Threading::{CreateEventW, CreateMutexW, SetEvent};
    use windows_sys::Win32::UI::WindowsAndMessaging::{ASFW_ANY, AllowSetForegroundWindow};
    let (event, mutex, taken) = unsafe {
        let event = CreateEventW(std::ptr::null(), 0, 0, name("open").as_ptr());
        let mutex = CreateMutexW(std::ptr::null(), 0, name("window").as_ptr());
        (event, mutex, !mutex.is_null() && GetLastError() == ERROR_ALREADY_EXISTS)
    };
    let single = Single { mutex, event };
    if !taken || event.is_null() {
        let _ = std::fs::remove_file(request_file());
        return Some(single);
    }
    if !arguments.is_empty() {
        let _ = std::fs::create_dir_all(crate::configuration::local_folder());
        let _ = crate::configuration::write_json_atomic(&request_file(), &serde_json::json!(arguments));
    }
    let told = unsafe {
        AllowSetForegroundWindow(ASFW_ANY);
        SetEvent(event) != 0
    };
    if told { None } else { Some(single) }
}

#[cfg(windows)]
impl Single {
    pub fn listen(&self, ctx: &egui::Context) -> Arc<AtomicBool> {
        use windows_sys::Win32::Foundation::WAIT_OBJECT_0;
        use windows_sys::Win32::System::Threading::{INFINITE, WaitForSingleObject};
        let called = Arc::new(AtomicBool::new(false));
        let (event, flag, ctx) = (self.event as usize, called.clone(), ctx.clone());
        if event != 0 {
            std::thread::spawn(move || {
                while unsafe { WaitForSingleObject(event as _, INFINITE) } == WAIT_OBJECT_0 {
                    flag.store(true, Ordering::Relaxed);
                    ctx.request_repaint();
                }
            });
        }
        called
    }
}

#[cfg(not(windows))]
pub struct Single;

#[cfg(not(windows))]
pub fn claim(_: &[String]) -> Option<Single> {
    Some(Single)
}

#[cfg(not(windows))]
impl Single {
    pub fn listen(&self, _: &egui::Context) -> Arc<AtomicBool> {
        Arc::new(AtomicBool::new(false))
    }
}
