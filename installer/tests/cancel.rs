// Nexus Realm
// File: tests/cancel.rs
// Purpose: Stops the setup of missing tools in the middle of a download and checks that nothing is left behind.

use mmc_installer::engine::{Options, exit};
use mmc_installer::environment;
use mmc_installer::logging::Progress;
use mmc_installer::update::release::ReleaseSource;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

#[test]
fn cancelling_a_download_leaves_nothing_behind() {
    let base = std::env::temp_dir().join(format!("mmc-cancel-{}", std::process::id()));
    for part in ["Roaming", "Local", "Temp"] {
        std::fs::create_dir_all(base.join(part)).unwrap();
    }
    for (name, part) in [("APPDATA", "Roaming"), ("LOCALAPPDATA", "Local"), ("TEMP", "Temp"), ("TMP", "Temp"), ("PATH", "Temp")] {
        unsafe { std::env::set_var(name, base.join(part)) };
    }
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = server.local_addr().unwrap();
    std::thread::spawn(move || {
        for stream in server.incoming() {
            let Ok(mut stream) = stream else { return };
            let _ = stream.read(&mut [0u8; 4096]);
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 37858374\r\n\r\n");
            while stream.write_all(&[7u8; 60_000]).is_ok() {
                std::thread::sleep(Duration::from_millis(20));
            }
        }
    });
    let cancel = Arc::new(AtomicBool::new(false));
    let flag = cancel.clone();
    let progress = Progress::with_cancel(
        move |event| {
            if event.text.contains("5 percent") {
                flag.store(true, Ordering::Relaxed);
            }
        },
        cancel,
    );
    let options = Options {
        setup_tools: true,
        release: ReleaseSource::custom(&format!("http://{address}/api")).unwrap(),
        ..Default::default()
    };
    let started = Instant::now();
    let failure = environment::prepare(&mmc_installer::detection::tools::Need::general(), &options, &progress)
        .err()
        .expect("the download was stopped");
    assert_eq!(failure.code, exit::CANCELLED);
    assert!(started.elapsed() < Duration::from_secs(60));
    assert_eq!(std::fs::read_dir(base.join("Temp")).unwrap().count(), 0);
    assert!(!environment::has_private_tools());
    let _ = std::fs::remove_dir_all(base);
}
