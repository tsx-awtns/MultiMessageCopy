# MultiMessageCopy Setup

`MultiMessageCopy-Setup.exe` installs, updates, repairs, rolls back and removes MultiMessageCopy for every supported target from one window:

- Discord desktop (Stable, PTB, Canary) with Vencord or Equicord
- Vesktop and Equibop, portable ones included
- Vencord Web and Equicord Web

It is a native Windows program written in Rust. It needs no Electron, no WebView2 and no Node.js for itself. Node.js, npm or pnpm and Git are only used to build Vencord or Equicord, the same as by hand. If they are missing, Setup can get private copies.

## The window

Start the program without arguments. It works like any Windows setup: choose **Install**, **Update**, **Repair or go back** or **Uninstall**, go through the steps with **Back** and **Next**, and check the summary. Nothing is changed before you select the last button. If an app is still running with the old build at the end, **Restart now** restarts it.

The window uses the language of Windows, in all 33 languages of the plugin. If yours is not supported, it is in English. The command line and the log files are always in English.

It follows the Windows light or dark mode, your Windows accent color, the Windows fonts and icons and the display scale. It works with the keyboard: Tab and Shift+Tab move, Space ticks a box, Enter selects the highlighted button, Escape goes back. **Settings** can fix the light or dark mode and turn animations off.

If Node.js, Git or a source folder is missing, the page **Set up what is missing** appears between the targets and the summary. There you choose Vencord or Equicord and the place of the new folder, and see every download with its size. With a complete installation this page never appears.

The first page names every update it found. **Update** lists MultiMessageCopy, Vencord or Equicord, the build tools, Vesktop and Equibop with the installed and the newest version, and you select each update on its own. Before an installation in an existing folder and before a repair, the same list appears if something can be updated. Your own Node.js, Git, Vesktop and Equibop are only compared, never changed.

**Privacy & data** on the first page explains what Setup downloads, changes and keeps, and deletes logs, backups, temporary files and private tools after your yes.

## Command line

```text
MultiMessageCopy-Setup [command] [options]
```

| Command | What it does |
| --- | --- |
| `--detect` | Lists clients, source folders, tools and installations with their IDs |
| `--verify` | Checks one installation |
| `--diagnose` | Looks for problems and changes nothing. `--json` prints them as JSON, `--report FILE` saves a report without private data. |
| `--recover` | Puts an interrupted change back. `--transaction ID` picks one if there are several, `--keep-current` keeps the files as they are now and only closes it. |
| `--check-updates` | Compares MultiMessageCopy, Vencord, Equicord, the build tools, Vesktop and Equibop with their newest versions. Changes nothing. With `--json`, a line `{"updates":[...]}` comes before the result. |
| `--install` | Installs for a new target |
| `--update` | Updates one installation |
| `--repair` | Downloads the installed version again, builds and reconnects |
| `--rollback` | Puts back the newest backup that has another version |
| `--update-mod` | Gets the newest Vencord or Equicord of one installation and builds it again. Refused if the folder has changes of its own. |
| `--update-tools` | Updates the private copies of Node.js and Git |
| `--uninstall` | Removes MultiMessageCopy from one installation |
| `--self-update` | Updates the installation manager itself |
| `--manage` | Opens the window on **Repair or go back** |
| `--help`, `--version` | Shows help or the version |

| Option | What it does |
| --- | --- |
| `--installation-id ID` | The installation to work on, as `--detect` shows it |
| `--source-path PATH` and `--target desktop\|web\|app` | Another way to name an installation |
| `--app vesktop\|equibop` | The app for `--target app` |
| `--mod vencord\|equicord` | The client mod for desktop and web |
| `--new-source-in PATH` | With `--install`: download a new Vencord or Equicord folder into PATH |
| `--with-mod-update` | With `--install`, `--update` or `--repair`: gets the newest Vencord or Equicord first and builds only once |
| `--with-tool-updates` | Also updates the private copies of Node.js and Git |
| `--setup-tools` | Allows private copies of Node.js and Git if they are missing or do not fit |
| `--replace-mod` | Allows replacing Vencord with Equicord in Discord, or the other way round |
| `--client KEY` | With `--install`: the client to connect, as `--detect` shows it |
| `--silent` | Runs without the window. Use it only for changes you already confirmed. |
| `--json` | Prints events and the result as JSON lines |
| `--close-clients` | Allows closing a client to connect it |
| `--restart` | Restarts the clients of the installation at the end |
| `--allow-downgrade` | Allows an older release |
| `--force` | Installs the same version again |
| `--release-api URL` | Another release server: GitHub or this computer only |
| `--job ID` | Writes progress to a job file, used by the plugin |

A change without `--silent` opens the window with that change ready for your yes. It never runs on its own.

Example:

```powershell
.\MultiMessageCopy-Setup.exe --detect
```

```powershell
.\MultiMessageCopy-Setup.exe --update --installation-id 0123456789ab --silent --json
```

### Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Done |
| 1 | Failed |
| 2 | Wrong arguments |
| 3 | Installation or client not found |
| 4 | Refused for safety: Git plugin folder, link, Discord Phoenix, wrong target, downgrade, missing tools, another client mod |
| 5 | Download or checksum failed, nothing changed |
| 6 | Build failed and was rolled back |
| 7 | The rollback needs your help |
| 8 | Cancelled |
| 9 | An earlier change in this folder was interrupted. Use `--recover` or the window first. Nothing was changed. |
| 10 | Already up to date |

## What it installs

Only the plugin package: the files listed in `package-manifest.json` of the release, checked one by one against their SHA-256. A release that contains any other file is refused. The installer itself, its source and its build files never go into a plugin folder.

## Files

| What | Where |
| --- | --- |
| Saved installations, shared with the PowerShell scripts | `%APPDATA%\MultiMessageCopy\mmc-config.json` |
| Backups | `%APPDATA%\MultiMessageCopy\backups` |
| Logs, deleted after 30 days | `%APPDATA%\MultiMessageCopy\logs` |
| Installer settings | `%APPDATA%\MultiMessageCopy\installer-settings.json` |
| Private copies of Node.js and Git | `%LOCALAPPDATA%\MultiMessageCopy\Tools` |
| Copy used by the plugin | `%LOCALAPPDATA%\MultiMessageCopy\Setup\MultiMessageCopy-Setup.exe` |

Nothing is added to autostart, nothing keeps running in the background, and there is no telemetry. Setup only connects to GitHub (releases, source code, Git, newest versions), nodejs.org (Node.js and its newest version) and the npm registry (pnpm and packages for the build). See [PRIVACY.md](../PRIVACY.md).

## Building

You need Windows, Rust 1.88 or newer with the MSVC target and the Visual Studio C++ build tools.

```powershell
cargo build --release --locked
```

The program is `target\release\MultiMessageCopy-Setup.exe`. Your build works the same as the released one, but its checksum usually differs, because the Windows linker writes the build time and local paths into the program. `cargo test` runs the tests. The release files are made with `node scripts/build-release.mjs` in the plugin folder. See [ARCHITECTURE.md](ARCHITECTURE.md).
