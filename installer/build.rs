// Nexus Realm
// File: build.rs
// Purpose: Gives the program its icon, version details and Windows manifest.

fn main() {
    println!("cargo:rerun-if-changed=assets/setup.ico");
    println!("cargo:rerun-if-changed=assets/setup.manifest");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        let mut resource = winresource::WindowsResource::new();
        resource
            .set_icon("assets/setup.ico")
            .set_manifest_file("assets/setup.manifest")
            .set("ProductName", "MultiMessageCopy")
            .set("FileDescription", "MultiMessageCopy Setup")
            .set("CompanyName", "Nexus Realm")
            .set("LegalCopyright", "Copyright 2026 Eiris. Apache License 2.0")
            .set("OriginalFilename", "MultiMessageCopy-Setup.exe");
        resource.compile().expect("the Windows resources can be compiled");
    }
}
