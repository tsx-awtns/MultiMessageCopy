// Nexus Realm
// File: main.rs
// Purpose: Starts the installation manager window, or runs one documented command without a window.

#![cfg_attr(windows, windows_subsystem = "windows")]

use mmc_installer::cli::{self, Next};

fn main() {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    let code = match cli::run(&arguments) {
        Next::Exit(code) => code,
        Next::Window(request) => mmc_installer::gui::run(request.map(|request| *request), &arguments),
    };
    std::process::exit(code);
}
