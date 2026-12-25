# Installer architecture

## Goals

One program manages every MultiMessageCopy installation: Discord desktop with Vencord or Equicord, Vesktop, Equibop, Vencord Web and Equicord Web. The window, the command line and the plugin all use the same engine. The PowerShell scripts stay as an alternative and read the same install rules.

## GUI framework

| | egui / eframe | Slint | Iced |
| --- | --- | --- | --- |
| Design freedom | Full control over painting and widgets in Rust | Very high, own markup language | High, Elm-style widgets |
| Animations | Simple value animations, enough for fades and progress | Built in, declarative | Possible, more manual |
| Performance | Repaints only on input or while animating | Very good | Good |
| File size | Small with the glow renderer | Small | Larger with the default wgpu renderer |
| Accessibility | AccessKit built in (Windows UI Automation) | AccessKit | Limited |
| License | MIT or Apache-2.0 | GPLv3, royalty-free with attribution, or commercial | MIT |
| Windows | Native window through winit | Native window | Native window through winit |
| DPI scaling | Per monitor, automatic | Automatic | Automatic |
| Maintenance | Pure Rust, no second language, widely used | Extra `.slint` files and tooling | API still changes often |

**Chosen: egui with eframe and the glow renderer.** Its license matches the Apache-2.0 license of the project without extra conditions, screen readers work through AccessKit, the whole interface is plain Rust next to the engine, and the program stays small. egui does not use the Windows controls, so `src/gui/theme.rs` follows them: the Windows light and dark colors, the accent color and mode from the registry, Segoe UI, the Segoe Fluent Icons (Segoe MDL2 Assets on Windows 10), and flat lists, check boxes, option buttons, command links and progress bars in Windows sizes. Nothing of that is shipped, it is read from Windows. `build.rs` adds the icon, the version details and the manifest (`assets/`).

The window is a setup wizard, not a dashboard: a start page, the steps of one task, a summary, progress and the result, with the buttons at the bottom right. The summary is the confirmation: every change starts there. Closing the window during a change cancels it first, so the rollback can finish.

## Size

The release build is about 6.6 MB (`opt-level = "s"`, LTO, stripped). It has no runtime dependencies besides Windows itself.

## Modules

| Folder | What it does |
| --- | --- |
| `definitions.rs` | Loads `scripts/definitions.json`, the install rules shared with PowerShell |
| `detection/` | Smart detection: clients, source folders, tools, browsers, installations |
| `environment/` | Dependency and environment manager: what a build needs, private tools, new source folders and their cleanup |
| `installation/` | Download, backup, file replacement, the separate build (`stage.rs`), putting files back (`restore.rs`), locks, connect, restart |
| `update/` | GitHub releases, version comparison, downgrade protection, self-update, the update check for everything (`check.rs`), newest version of the client mod with its rollback (`client_mod.rs`) |
| `privacy/` | The privacy documents and the data Setup stored |
| `repair/` | Installs the same version again and rebuilds |
| `rollback/` | Puts back the newest backup with another version |
| `uninstall/` | The uninstall helper |
| `transaction/` | The record of every change (`mod.rs`), its file on disk (`journal.rs`) and the one way a source folder is changed (`change.rs`) |
| `recovery/` | Finds interrupted changes, checks their backups, puts them back or closes them |
| `diagnosis/` | Looks for problems without changing anything, and writes the cleaned report |
| `verification/` | SHA-256, safe archive extraction, release and build checks |
| `configuration/` | `mmc-config.json`, installation IDs, installer settings |
| `language/` | The language of Windows, the texts from `languages/*.json`, and the engine messages in that language |
| `platform/` | Hidden child processes, process list, registry, folders |
| `logging/` | Progress events and the log file |
| `engine.rs` | The operations, their options, results and exit codes |
| `browser/` | Supported browsers, the check of the built extension and what the user confirmed |
| `cli/` | The command line |
| `gui/` | The window |

## Smart detection

- **Discord:** `%LOCALAPPDATA%\Discord`, `DiscordPTB` and `DiscordCanary`. The newest `app-*` folder with `resources\app.asar` is the classic app. `launcher_settings.toml` and `phoenix-*` folders show Discord Phoenix, which is refused. The small loader `app.asar` (or `resources\app\index.js`) tells which build it loads.
- **Vesktop and Equibop:** running processes, `VENCORD_USER_DATA_DIR` and `EQUICORD_USER_DATA_DIR`, uninstall entries in the registry, the usual install folders and folders the user picks. A folder without `Uninstall <App>.exe` is portable and keeps its data in `Data`. `state.json` tells which build it loads.
- **Source folders:** saved folders, the folders that clients load, the usual places (`%USERPROFILE%`, Documents, Desktop, `%LOCALAPPDATA%`, the system drive) and folders the user picks. No whole-disk search.
- **Checks per folder:** client mod and version from `package.json`, required Node.js and pnpm, missing mod files, Phoenix sources, plugin version, Git plugin folders, links, and whether the build contains the installed plugin version.
- **Client mod in Discord:** the path in the loader tells whether Discord uses Vencord, Equicord or something else, also for a normal installation without a source folder.
- **Tools:** Node.js, npm, pnpm and Git with their versions. A program that does not answer counts as damaged.
- **Browsers:** Edge, Chrome, Brave, Opera, Vivaldi and Firefox from `App Paths` in the registry, with their version. Profiles are not read.

## Dependency and environment manager

`environment/` is the only place that adds something a build needs. Installing, updating, repairing, rolling back and uninstalling all call `prepare_for`, and `scripts/src/common.ps1` follows the same rules (`Initialize-Tools`).

1. **What is needed:** Node.js from `engines.node` and pnpm from `packageManager` of the source folder, else the minimum in `scripts/definitions.json`, and Git.
2. **What is there:** programs in PATH come first. A private copy is only used if they are missing, too old or damaged. It is put in front of PATH for the child processes of this run, never in the registry.
3. **What is missing:** without `setup_tools` (the summary in the window or `--setup-tools`) nothing is downloaded, and the operation is refused.
4. **Adding a tool:** free space, lock, download over HTTPS from the pinned address, SHA-256 against the value in `scripts/definitions.json`, safe extraction into `new-<tool>-<pid>`, then one rename to `<tool>-<version>`. A half-finished folder never has the final name.
5. **A new source folder** is a normal `git clone` of the official repository, as both projects describe it for development. An existing folder is never used as the target.
6. **Newer private tools:** only if chosen (`update_tools` in `Options`). The new version is added next to the old one, and the old folder is deleted in `keep()`, after everything worked. The versions are pinned with their checksums in `scripts/definitions.json`, so a Setup never loads a version it was not tested with.
7. **Cleanup:** `Created` holds everything the run added. If it is dropped before `keep()`, for an error or Cancel, the folders are removed. If a client already loads the new folder, it is kept.

A normal Vencord or Equicord installation contains only the finished build, so userplugins cannot be added to it. That is why a source folder is needed even if Discord already has a client mod. The normal installation is not deleted.

Platform code is behind `platform/`. A later Linux or macOS version needs its own tool entries, folders and connect step there; the manager itself does not depend on Windows.

## Privacy documents

`privacy/document.json` and one JSON file per language are the only source. `scripts/build-privacy.mjs` writes `src/privacy/documents.ts` for the plugin, `PRIVACY.md` and `docs/privacy/*.md`. The installer embeds the JSON files. The plugin package needs no new file type for this, so older installers can install it, and the documents are updated, restored and removed together with the plugin. Nothing is loaded from the internet, and the text is never handled as HTML.

## Languages

The window uses the first preferred language of Windows that the plugin supports, else English. `languages/en.json` lists all English texts in the order of the window and the engine, and every other file maps them to one language. The code contains the English text and looks up the translation when it is shown (`tr`, `tf`). The engine always writes English, for the log files and the command line; the window translates its messages when it shows them. A test checks that every language has every text with the same placeholders. Japanese, Korean, Chinese, Thai and Hindi use the Windows fonts for these scripts. For tests, `MMC_LANGUAGE` sets a language, for example `MMC_LANGUAGE=ja`.

## Installations and IDs

An installation is one target in one source folder: `desktop`, `web`, or `app` with `vesktop` or `equibop`. Its ID is the first 12 hex characters of SHA-256 over `target|app|root` with the root in lower case. PowerShell computes the same ID (`Get-InstallationId`), and `scripts/definitions.json` holds test vectors that both sides check. A client is a concrete Discord channel or app data folder. Several clients can load one installation, and several installations can share one source folder. That is shown before a change.

## Operations

Every change follows the same steps:

1. Safety checks: plugin folder path, no Git repository, no link, no Phoenix, matching client mod.
2. Tools through the environment manager, and the right pnpm (yours if it fits, else a temporary one for this run).
3. Download the release and compare its SHA-256 with GitHub (asset digest or `SHA256SUMS.txt`). Extract it safely: no paths outside the folder, no links, size limits.
4. Begin a transaction (see below): check the free space, back up the plugin folder and the build, and check the copies.
5. If chosen, move Vencord or Equicord forward (see below). Replace the plugin files, `pnpm install --frozen-lockfile`, build in a separate folder, check that every build file is new and contains the version, and then replace the build.
6. On any failure: put the plugin and the build back, the client mod to its commit and packages before, and remove tools and folders this run had added. Exit code 6, or 7 if that fails too.
7. Save the installation, connect the client (Discord: the official `scripts/runInstaller.mjs`; Vesktop and Equibop: `state.json` with a backup), and restart only with permission.

The temporary folder is removed at the end. If the program is killed, it stays, and **Privacy & data** can delete it.

## Transactions

A transaction is the record of one change of one source folder, or of the private tools. The window, the command line and the plugin use `transaction/change.rs`; `scripts/src/transaction.ps1` implements the same format and rules for the scripts.

### The record

`%APPDATA%\MultiMessageCopy\transactions\<time>-<folder key>-<random>\` holds `journal.json` and `journal.previous.json`:

```json
{ "format": "mmc-transaction", "formatVersion": 1, "sha256": "…", "body": "{…}" }
```

`body` is the record as text, and `sha256` is its checksum. A record is written to `journal.next.json`, flushed, and moved over the old one with write-through. When it is read, the valid copy with the highest sequence number counts. So there is always one complete record, whenever the program stops.

It holds the source folder, the operation, the versions, the state with its history, the backups by name, every file with its checksum before and after, the Git commits, the state of the packages, the private tools and the saved installation. It holds no messages, settings or keys.

A record is not trusted: names of files and backups must be relative and stay inside their folders, links are refused, the folder must be a Vencord or Equicord source folder, and every backup is checked against its checksums before it is used. The checksum finds damage. It is no signature, so it does not protect against somebody who can already change your files. A record with an unknown `formatVersion` is never interpreted, only reported.

### States

| State | Meaning | After a crash |
| --- | --- | --- |
| `PREPARING` | Backups are being made. Nothing was changed. | The unfinished copies are removed with the next change |
| `PREPARED` | All backups are complete, checked and flushed | Can be put back |
| `APPLYING` | Source files, plugin files or packages are being changed | Can be put back |
| `BUILDING` | The separate build runs | Can be put back |
| `VERIFYING` | The build is being put in place and everything is checked | Can be put back |
| `COMMITTED` | Everything was checked | Done |
| `ROLLING_BACK` | Files are being put back | Can be started again |
| `ROLLED_BACK` | Everything was put back and checked | Done |
| `RECOVERY_REQUIRED` | Something could not be put back, for example a locked file | Can be started again |
| `FAILED` | You chose to keep the files as they are | Closed, the backups stay |

`PREPARING` exists so that a crash during the backup is told apart from a crash during the change. `COMMITTED` can only follow `VERIFYING`.

### Recovery

1. Every start looks for open records. The window shows them; the command line and the scripts refuse other changes to that folder with exit code 9.
2. Nothing is put back without a choice.
3. If Git, Node.js or pnpm of the interrupted change still run, recovery waits and then refuses.
4. The order is source files, packages, plugin, build, saved installation. Each step first compares the file with the record: a file as before is left alone, a file this change wrote is put back, and any other file is not touched and named.
5. Each step can be repeated, so an interrupted recovery is started again from the beginning.
6. Only if everything is as before, the record becomes `ROLLED_BACK`.

`unfinished-rollback.json` of 6.4.4 is still understood. It is shown as an own case and never read as a transaction.

### What is restored

| Part | How |
| --- | --- |
| Plugin folder | The same bytes, checked against SHA-256 |
| Build (`dist`) | The same bytes, checked against SHA-256, unless another program changed a file. Then that file stays and is named. |
| Source files of Vencord or Equicord | The commit before with Git, and your changed files from the backup |
| `node_modules` | Rebuilt by `pnpm install --frozen-lockfile` from the old lockfile. Works the same, not a copy. Without a network and without the packages in the pnpm store it fails, and the record stays open. |
| Private tools | The old folder is only renamed until the new one is in place, and is renamed back if it is missing. A new tool that was complete and checked stays. |

File dates are not restored.

### The separate build

Both client mods write to `dist` next to their `package.json`. So `stage.rs` copies the source files into a temporary folder, links `node_modules` and builds there. `dist` is only touched afterwards: each file must still be as it was at the backup, and is replaced by a rename. That is one rename per file, not one for the whole folder, so an interruption in between leaves a mixed build. The record knows which files were replaced, and recovery puts them back.

### Backups

| Backup | Kept |
| --- | --- |
| Plugin folder | The newest ones of each installation, as set in Setup (10 by default) |
| Build | Until the change is done or completely put back |
| Your changed source files | As before 6.5.0: until you delete them |
| Closed records | The newest 20, or more if you keep more backups |

Backups of an open or unreadable record are never deleted. Backups of earlier versions are not touched.

### Locks

One lock file per source folder in `%APPDATA%\MultiMessageCopy\locks`, opened without sharing. Windows frees it when the program ends, also after a crash, so there are no stale locks and no process IDs to trust. Links to a folder lead to the same lock. A lock says that somebody works right now; the record says that something is unfinished. Removing a lock file never loses a record. The locks only apply to Setup, the scripts and the plugin, not to other programs.

### Tests of interruptions

`MMC_TEST_STOP_AT=<point>` ends the program at a named point as if it had been killed. It only works together with a release server on this computer (`--release-api`), so a normal run cannot be stopped this way.

## Diagnosis

`diagnosis/mod.rs` uses the detection, the update check and the recovery and only reads. Each finding has a level (fine, information, problem), a text and what helps. `report.rs` writes the report and cleans it: the profile folder and the names of the user and the computer, addresses with sign-in data, e-mail addresses and strings that look like keys. It never writes environment variables, settings or logs.

## Update check

`update/check.rs` returns one list of items for the window, `--check-updates` and its JSON. It only reads. Each item has a state:

| State | Meaning |
| --- | --- |
| `available` | Setup can update it, if chosen |
| `newest` | Nothing to do |
| `manual` | There is a newer version, but Setup does not change it: your own Node.js and Git, Vesktop, Equibop |
| `blocked` | Left alone, with the reason: own changes or commits, another repository, no Git |
| `unknown` | The server did not answer. This never counts as an update and never as up to date. |

- **Client mod:** `git ls-remote` for the branch the folder follows. Nothing is fetched or written for the check. Only the official address in `scripts/definitions.json` is compared.
- **Apps:** the file version of the program and the newest GitHub release.
- The servers are asked in parallel. Answers are kept while the window is open, errors are asked again.

`update/client_mod.rs` changes the folder: `git fetch`, then `git merge --ff-only`. The way back is `git reset --keep` to the commit before, which Git refuses if it would touch changed files, and the old packages from the old lockfile. There is no `--hard`, no stash and no clean. After the merge, `package.json` is read again, because the new version can ask for another pnpm or Node.js.

`scripts/src/common.ps1` follows the same rules (`Get-Updates`, `Select-Updates`, `Get-ModMove`, `Undo-Move`).

## Plugin package

The repository is not a plugin. `scripts/definitions.json` holds versioned package rules: six files in the main folder and `src` with `.ts`, `.tsx` and `.css` files, without tests, type declarations and hidden files. `scripts/package.mjs` (release build, development copies, tests), `src/package.rs` (this program) and `scripts/src/common.ps1` (the scripts) apply the same rules.

- The release build writes `MultiMessageCopy.zip` from these rules with a `package-manifest.json` that lists every file with its size and SHA-256. It then reads the zip back and stops if any entry is not allowed or not in the manifest. The zip is reproducible.
- Installing checks every listed file against its SHA-256, refuses a release with any extra file, copies exactly the listed files into an empty plugin folder and checks the result again.
- Old releases without a manifest (6.2.0) are filtered by the same rules, so only plugin files are copied from them.
- The GitHub **Source code** archives are never used: only the `MultiMessageCopy.zip` asset of an official release is accepted.

## Uninstall helper

There is no second program. The uninstall helper is the installer itself in silent mode: `--uninstall --installation-id ID --silent`. It removes only `src\userplugins\MultiMessageCopy` of that installation, after a backup, builds again, checks that the build no longer contains the plugin, and restores everything if that fails. Plugin settings live in the settings of the client mod and are not touched, so they come back after a new install.

## Plugin integration

The plugin settings have **Check for updates**, **Update now**, **Repair**, **Open installation manager** and **Uninstall**. The desktop helper in `native.ts` accepts exactly four actions: `update`, `repair`, `uninstall`, `manage`. It finds its own source folder and target itself, so the page cannot pass paths or arguments. Before it starts the installer it compares the file with `SHA256SUMS.txt` of the newest release and of its own version. If the file is missing or different, it downloads `MultiMessageCopy-Setup.exe` from that release and checks it. The program is started directly with an argument list, never through a shell, hidden and detached. Progress comes back through a job file named by a random UUID, which the plugin reads and deletes.

If a release has no installer, **Update now** falls back to the PowerShell updater, so version 6.2.0 and 6.3.0 always have an update path. Every version of the plugin puts the script into a temporary folder named `mmc-update-…`. If `update.ps1` runs from such a folder, it updates only the plugin and does not look for other updates.

## Browsers

Browsers may not start programs on the computer, and the installer does not try to get around that. In the browser the installer buttons are hidden. Users update with the installer or the script, then reload the extension or the userscript.

A build is not an integration. `browser/` keeps these states apart:

| State | How it is known |
| --- | --- |
| Source code and plugin installed | Files in the source folder |
| Extension built | `manifest.json` can be read, every file it names is there, and the script contains the installed plugin version |
| Still to be loaded or reloaded | Nothing was confirmed, or the build is not the confirmed one (SHA-256 of the script) |
| Confirmed | The user said so in **Browser setup**. Saved in `installer-settings.json` |
| Loaded in the browser | Unknown. Finding out would mean reading the browser profile, which Setup does not do |

- The folder stays the same over updates, repairs and going back. For an unpacked extension without a key, Chromium derives the ID from this path, so another place would be another extension.
- An open browser keeps the old scripts until the extension itself is reloaded. Reloading the page is not enough. This was tried with Edge and Chrome 159.
- Edge and Chrome ignore their own extensions page on the command line and open a new tab, so Setup offers to copy the address.

## One window

`gui/single.rs` holds a named mutex per user and version. A second start writes its arguments to `open-request.json` in the local folder, signals the first process and ends. The first window comes to the front and handles the command, unless a change is running. Every page, also recovery, diagnosis and the browser setup, is a `Page` of the same window. Programs for a build run without a console window.

A possible later addition is a native messaging host, which the browser extension could talk to. It would need an extra registry entry per browser and its own consent screen, so it is not part of 6.3.0. No custom URL protocol is registered either.

## Shared with PowerShell

| Shared | Where |
| --- | --- |
| Runtime files, mod files, build files, mods, targets, apps, channels, private tools | `scripts/definitions.json`, built into the scripts by `scripts/build-scripts.mjs` and into the program by `include_str!` |
| Installation IDs | Same formula, same test vectors |
| Saved installations | `%APPDATA%\MultiMessageCopy\mmc-config.json`, same fields plus `id` |
| Backups | `%APPDATA%\MultiMessageCopy\backups` |
| Release files and checksums | The same release: `MultiMessageCopy.zip` with its SHA-256 |

What stays separate: the prompts and the window, process handling, and how each side runs Node.js and pnpm.

## Security

- Changes only after a yes in the window, or with `--silent` for changes that were already confirmed. Silent changes need a concrete installation.
- Only official GitHub releases, or a release server on this computer for tests. Every download is checked against its SHA-256. Node.js and Git have a fixed address and checksum in the program.
- Vencord and Equicord are never swapped in Discord without `replace_mod`, which the summary names.
- No shell. Programs run with argument lists and without a window.
- No tokens, cookies or passwords are read. No telemetry. No autostart entries. No administrator rights. No background process.
- Discord Phoenix is detected and refused, and its files are compared before and after an injection.
- Git plugin folders and links are never replaced.
- The program is not code-signed yet. Windows SmartScreen can warn. Users can compare the file with `SHA256SUMS.txt`.

## Self-update

`--self-update` and **Settings** download the newest `MultiMessageCopy-Setup.exe`, check its SHA-256 and replace the copy in `%LOCALAPPDATA%\MultiMessageCopy\Setup`. The old file is kept as `.old` until the next update.

## Tests

- `.github/workflows/checks.yml` runs `cargo fmt`, `clippy`, `cargo test`, the plugin and script tests, the package check, the type check and the desktop and web builds with Vencord and Equicord. It has read access only, no secrets, and publishes nothing.
- `cargo test`: IDs against the shared vectors, version comparison, release sources, checksum lists, unsafe archives, loader paths, arguments.
- `tests/repository.test.mjs`: PowerShell computes the same IDs, and the scripts use the shared definitions.
- `tests/native.test.mjs`: allowed actions, the checksum check before the start, the fallback without an installer, and job files.
- `tests/cancel.rs`: Cancel during a download leaves nothing behind.
- `tests/updater.test.mjs`: the same first setup in PowerShell, with declined, broken and changed downloads and a failed build.
- Interruptions in a sandbox: the program is ended at every named point of an update and of a rollback, for Setup and the scripts, and put back by both.
- End-to-end in a sandbox with separate source folders and a local release server: install, update from 6.2.0, same version, downgrade protection, wrong checksum, damaged archive, failed build with rollback, rollback, repair, Git protection, wrong target, Phoenix refusal, uninstall, reinstall, first setup without any tools, old and damaged tools, broken downloads, updates chosen one by one, client mod and plugin with one build, rollback of a client mod that does not build, updates of private tools, own changes and foreign repositories, all of that also with `update.ps1` and `setup.ps1`, a normal client mod without source, Vesktop and Equibop, PowerShell reading an installation of the program, untouched plugin settings, no temporary files left. Running clients are only closed with `--close-clients`.

## Settings for the tools

Setup and the scripts give two variables to every program they start, and only to them. The computer's own settings stay as they are.

| Variable | Why |
| --- | --- |
| `pnpm_config_pm_on_fail=ignore` | Setup picks the pnpm version from `packageManager` in `package.json` itself. Without this, pnpm also compares its own version with `packageManagerDependencies` in the lockfile. It does so only if it runs in exactly the wanted version, and stops with `--frozen-lockfile` if the project forgot to update that part. When lockfiles are combined, it would rewrite that part. All packages of the project are still checked against the lockfile. |
| `NODE_DISABLE_COMPILE_CACHE=1` | npm and pnpm leave no `node-compile-cache` in the Temp folder. |
