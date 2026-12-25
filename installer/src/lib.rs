// Nexus Realm
// File: lib.rs
// Purpose: The MultiMessageCopy installer engine, shared by the window, the command line and the plugin.

pub mod browser;
pub mod cli;
pub mod configuration;
pub mod definitions;
pub mod detection;
pub mod diagnosis;
pub mod engine;
pub mod environment;
pub mod gui;
pub mod installation;
pub mod language;
pub mod logging;
pub mod package;
pub mod platform;
pub mod privacy;
pub mod recovery;
pub mod repair;
pub mod rollback;
pub mod transaction;
pub mod uninstall;
pub mod update;
pub mod verification;

pub const VERSION: &str = env!("CARGO_PKG_VERSION");
