# Changelog

## 6.6.0: Export Performance Update (2026-12-25)

Large exports need less memory, can really be cancelled, and only count as saved when they are saved. Formats and their content stay the same.

### Changed

- **Exports are written step by step.** In Discord, Vesktop and Equibop, messages, pictures and files go to the disk in blocks of up to 1 MB, and the ZIP is built from there. Before, everything was kept in memory until the end. In browsers the export is kept in Blobs and has a limit of 1536 MB. A browser may still keep all of it in memory.
- **You choose where to save.** Desktop apps ask with a normal save dialog when the export is ready. Existing files are only replaced after you confirm it. The file is complete before it gets its name.
- **"Saved" now means saved.** If you close the dialog, the export is still there and can be saved again. **New since** only moves on after the file was saved. Browsers do not tell whether a download worked, so you confirm that yourself.
- **Cancelling stops everything**, also PDF and images, and removes the temporary files. Reloading or closing the app does the same. After a crash, the next export removes what was left.
- Hiding names, long exports and the progress keep Discord responsive.

### Fixed

- **Images of messages** ignored the media limit and loaded their pictures directly. They now use the same limited downloads as PDF, and the drawing window has no network access.
- Very large or damaged pictures could need a lot of memory when they were drawn. In images, PDF and Word they are now left out above 25 megapixels, with a note. The downloaded original stays in the ZIP.

### Privacy

- Privacy Policy 1.7: exports on the desktop are kept in a temporary folder until you close them.

## 6.5.1: Unified Setup Experience (2026-12-25)

Setup now guides you until MultiMessageCopy really runs in your browser, and there is only one Setup window.

### New: browser setup

- **After a build for the browser, Setup shows what is left to do**, in the same window: open the extensions page, turn on developer mode, load the folder, open Discord. Addresses and paths can be copied, the folder and Discord can be opened.
- **A finished build is no longer called an installation in the browser.** Setup shows separately that the source code and the plugin are installed, that the extension is built and checked, and that you still have to load it. You confirm the last step yourself.
- **After an update, a repair or going back**, Setup asks you to reload the extension. Reloading only the Discord page is not enough.
- Edge, Chrome, Brave, Opera, Vivaldi and Firefox are supported. Firefox removes an extension that was loaded this way when it closes, so Setup also shows the userscript.
- Setup does not read or change browser profiles, settings or policies.

### Changed

- **Only one Setup window.** Starting Setup again brings the open window to the front. A command, for example **Open installation manager** in the plugin, is handed over to it.
- **The extension is checked**: the folder, `manifest.json` and every file it names. Checking and **Diagnosis** report a missing or damaged extension, and **Repair** builds it again.
- **Diagnosis** names the extension folder and says that it is unknown whether the browser has loaded the extension.
- Setup fits on small and scaled screens, and every page starts at the top.
- The scripts show the same steps and no longer say "installed" for a browser build.

### Fixed

- A backup that was created in the same moment was missing in **Privacy & Data** of the plugin and was not deleted. This also made the checks on GitHub fail now and then.

### Privacy

- Privacy Policy 1.6: Setup remembers which browser you confirmed, with a checksum of that build.

## 6.5.0: Installer Reliability Update (2026-12-24)

Setup and the scripts now survive being interrupted. The plugin itself has no new functions.

### New: interrupted changes can be put back

- **Every change is recorded before it begins**, with a checksum for every file it saves. The record and the backups are on your computer until the change is done and checked.
- **If Setup, a script or Windows stops in the middle**, the next start shows what was interrupted, in which folder, and whether the backups are complete. You choose: put everything back, or keep the files as they are. Nothing is changed before that, and other changes to this folder wait.
- **Keeping the files is not called a recovery.** Setup says that the recovery is not complete, the backups stay, and checking or diagnosing the installation still names what does not fit. **Repair** puts it in order.
- **Putting back can itself be interrupted** and simply be started again.
- **Setup and the scripts understand each other.** Setup can finish what a script began, and the other way round. In the scripts it is `-Recover`, on the command line of Setup `--recover`.
- "Done" is only said after the plugin, the build, the version of Vencord or Equicord and the saved installation were checked.

### New: diagnosis

- **Diagnosis** in Setup looks at your apps, source folders, tools, packages, builds, free space, backups and interrupted changes, and says what helps. It changes nothing.
- You can save a report as a file. Names of Windows users, folders in your profile, addresses with sign-in data, e-mail addresses and keys are removed. Nothing is sent anywhere.
- Command line: `--diagnose`, with `--json` or `--report FILE`.

### Changed

- **Vencord and Equicord are built in a separate folder.** Your working build is only touched after the new one was built and checked. A failed build no longer changes it.
- **The backup of the previous build is no longer temporary.** It is kept in the backup folder until the update is done.
- **Files that another program changed during an update are not overwritten**, also files that were there before. Setup stops or names them.
- Setup and the scripts check the free space for the backups first. If a backup fails, nothing is changed.
- Setup, the scripts and **Delete backups** in the plugin never delete backups that an open change still needs.
- A program that Setup started ends together with it, for example Git or pnpm.

### Fixed: first setup of Equicord on a new computer

- **Setup and the scripts can install Equicord again if pnpm is not on the computer.** Since 22 December 2026, Equicord's `package.json` asks for pnpm 12.29.0, but its lockfile still records pnpm 12.28.0. pnpm 12.29.0, which Setup loads for the build, then stopped with `ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE`. Setup chooses the pnpm version itself, so pnpm now skips the check of its own version. The packages of Vencord and Equicord are still only installed exactly as the lockfile says (`--frozen-lockfile`).
- After a failed first setup, nothing of Node.js stays in the Temp folder, and the message says that downloaded packages can stay in the caches of npm and pnpm. Other projects can use these caches, so Setup does not delete them.

### Fixed: folders named through another path

- If an app loads the folder of Vencord or Equicord through a link or a short Windows name such as `RUNNER~1`, the scripts now recognize it, and Setup does so for Discord as well. Before, the warning that another app uses the same folder could be missing. The first run of the checks on GitHub found this.

### Fixed: updates offered too early

- **A new version is only offered once its release is published and complete.** Before, the browser version read the version from the source code on GitHub, which could be ahead of the release. Drafts, pre-releases and releases with missing files or checksums are not offered.
- If GitHub does not answer, the plugin says so and does not call your version up to date.

### Privacy

- Privacy Policy 1.5 names the change records, the diagnostic reports and `api.github.com`, which the browser version now asks for the newest release.

## 6.4.4: Critical Stability Patch (2026-12-23)

Fixes for failed updates and for large media exports. There are no new functions.

### Fixed: rollback in Setup and in the scripts

- **One locked file no longer stops the rest.** Every file is tried on its own and for a moment longer if a program still holds it. All problems are collected and named.
- **Your previous build is put back file by file.** Every file it had is as before.
- **Files of others are never deleted.** Setup and the scripts only remove files that they verifiably wrote themselves. A new file in `dist` could be from the failed build or from another program, so it stays, is named, and the rollback is reported as partly complete. The same holds for plugin files that somebody edited during the update. In a new source folder, this can mean that the folder stays after a failed first installation.
- **The plugin folder is checked right before it is replaced or removed.** If a file was added or changed since the backup, the update stops. Before, such a file was deleted with the folder.
- **Every restored file is checked** against the checksum from before the change.
- **No false success.** If anything is still open, Setup and the scripts say whether the rollback is partly complete or failed, list the files and keep all backups, now also the backup of the build. Before, a Git update that broke off halfway could be reported as undone although files were left over.
- **Finished later.** If files were locked, the next run in this folder finishes the rollback first. Files you changed since then are never overwritten.
- An update stops before anything is changed if a new file of Vencord or Equicord already exists in the folder.
- `uninstall.ps1` puts the plugin and the build back if the new build fails, as Setup already did.

### Fixed: media in exports

- **The media limit now holds in the browser too.** Before, whole files were loaded without looking at it.
- **All downloads share one limit**, on desktop and in the browser. Received bytes are counted, so a missing or wrong size from the server does not help to get past it. A download over the limit is stopped at once.
- **Cancelling stops running downloads** and frees their memory.
- A file is no longer copied several times in memory while it is loaded.
- **PDF exports follow the limit too.** Before, the print window loaded all pictures itself, without a limit. Now the plugin downloads them first, within the same limit, and the print window has no network access. Pictures above the limit are missing in the PDF, and you are told how many.

### Changed

- Privacy Policy 1.4 names the build backup and the note that are kept only after an incomplete rollback. There is no new network access.

## 6.4.3: Safe Local Changes Update (2026-12-23)

Setup and the scripts no longer refuse to update a Vencord or Equicord folder only because you changed files in it. The plugin itself works as in 6.4.2.

### Changed

- **Your changed files are kept.** Before an update, Setup compares the files you changed with the files the new version changes. Files that only you changed stay as they are.
- **The same file changed on both sides.** Git first combines both versions without touching your folder. Only a clear result is used. Otherwise the update stops before anything is changed, and the files are named.
- **The lock file of pnpm.** `pnpm-lock.yaml` is generated, so pnpm itself combines it if Git cannot. The normal strict installation then checks it.
- **Saved first, put back exactly.** Your changed files are copied to the backup folder before the update. If anything fails, the commit, your files and Git's staging area are as before. After a successful update, staged changes are kept but may no longer be staged.
- Commits of your own, other repositories and folders without Git are still left alone. Nothing is ever reset by force.
- Combining changes needs Git 2.40 or newer. The private copy of Setup is new enough.
- Privacy Policy 1.3 names the copies of your changed files. There is no new network access.

### Added

- Installations that an app uses come first, in Setup and in the scripts. Setup marks the others with "Not used by any app".
- Unused installations can be hidden on the pages **Update**, **Repair or go back** and **Uninstall**. They are not deleted. `update.ps1` and `uninstall.ps1` follow this choice, and `-Path` still reaches every folder.

## 6.4.2: Update Detection Fix (2026-12-22)

Setup could update one Equicord folder and leave another one alone, the one that Discord loads, and then still say that everything is up to date. Equicord itself then rightly reported an update. The plugin itself works as in 6.4.1.

### Fixed

- If a Vencord or Equicord folder is behind but is left alone because of changes of your own, the first page of Setup now names it. Before, it said "You have the newest version".
- Setup and the scripts now also read the commit from the build. If the source code is current but the build is older, they say so, and the update only builds it again.
- Setup asks the servers again for every check, also after an update. Before, it kept the first answer until it was closed.
- Setup and the scripts ask GitHub and nodejs.org for answers that do not come from a cache.
- If Vencord or Equicord cannot be reached, the first page of Setup says "Could not be checked" and no longer "You have the newest version".
- A build without a readable commit, or without the installed plugin version, no longer counts as current when you update Vencord or Equicord.

### Changed

- The result names the commit before and after the update, and the folder: "Equicord was updated from 1.15.22.5 (4e5130f) to 1.15.22.5 (6a38b13)". If only the build was old, it says "was built again".
- If an app was started before the newest build, the update list says that it may still be running with an older one, and suggests a restart. The start time is only a hint, not a proof.
- The page **Update** has a link **Look again**.
- Privacy Policy 1.2: it says that the installer asks for the newest versions when it starts, when you search again or add a folder, and after it has finished a task. The servers and the data are the same as before.

## 6.4.1: Smart Setup Update Check (2026-12-22)

Setup now also looks for newer versions of Vencord, Equicord, the build tools, Vesktop and Equibop. You decide for each one. The plugin itself works as in 6.4.0.

### Added

- **Update check for everything Setup works with.** The page **Update** compares MultiMessageCopy, Vencord or Equicord, Node.js, Git, pnpm, Vesktop and Equibop with their newest official versions. Before an installation in an existing folder and before a repair, the same list appears if something can be updated.
- **You select each update on its own.** Only a MultiMessageCopy update is selected already on the page **Update**.
- **One build.** If you select Vencord or Equicord together with the plugin, the client mod is updated first, then the plugin, and everything is built once.
- Setup can update its private copies of Node.js and Git. The old copy is deleted only after everything worked.
- Your own Node.js and Git, Vesktop and Equibop are only compared. Setup names a newer version, and for the apps it links to the download page. It never updates them.
- `update.ps1` asks the same questions one by one, `update.ps1 -CheckOnly` lists everything, and `setup.ps1` offers updates for an existing folder.
- Command line: `--update-tools`, `--with-mod-update` and `--with-tool-updates`. `--check-updates` lists everything, also as JSON.
- All new texts in all 33 languages.

### Changed

- If a combined update fails, everything goes back: the version of Vencord or Equicord, its packages, the plugin, the build and the private tools. Setup never uses a forced Git reset, and it leaves folders with changes or commits of your own and other repositories alone.
- If the new Vencord or Equicord asks for another pnpm or Node.js, Setup checks that before it builds.
- `update.ps1` also asks about the plugin if there are other updates to choose from. Without them it works as before. If the plugin opens it, it updates only the plugin.
- Privacy Policy 1.1: the installer asks GitHub and nodejs.org for the newest versions of what it found, each time it starts.

## 6.4.0: Smart Setup & Privacy Update (2026-12-22)

The installer now also works on a computer without Vencord, Equicord, Node.js or Git: it sets up what is missing, after your yes. It uses the language of Windows. The plugin has a Privacy Policy and a Privacy & Data window, complete in all 33 languages. And after an update without a restart, the plugin no longer offers the same update again. It now knows which version is loaded, which one is installed and which one is the newest.

### Fixed

- **An installed update is no longer offered again.** The plugin compared the newest release only with the version that was still running. It now also reads the version from the build that the app loads at the next start.
- A failed or rolled back update never counts as installed. If the plugin files and the build do not match, the settings say so and suggest **Repair**.
- An update, a downgrade or an uninstall by MultiMessageCopy-Setup.exe or by the scripts is noticed while the app is open.
- An installation that ends without a result, for example after a crash, is reported as failed at once.
- The installer no longer says "up to date" if the newest files are there but the build does not contain them. It builds again.

### Added

- **Smart Setup.** If Node.js, Git or a source folder is missing, too old or damaged, one more page shows what Setup would add. It gets private copies of Node.js and Git from their official places with fixed checksums, the official source code of Vencord or Equicord, builds it with the plugin and connects Discord, Vesktop or Equibop. No commands, no administrator rights, no global installation. Cancelling or an error removes everything that was added.
- Setup recognizes Discord with a normal Vencord or Equicord installation, preselects that client mod, and never replaces it with the other one without your choice.
- **Get the newest Vencord or Equicord and build it again** under **Repair or go back**, for source folders without changes of your own. On the command line: `--update-mod`.
- **Privacy Policy** and **Privacy & Data** in the plugin settings, readable offline. Privacy & Data shows what is stored and which connections exist, and deletes the last exports, logs, backups and temporary files after your yes. The documents are complete in all 33 languages, and the English original is one click away.
- **Setup in 33 languages.** MultiMessageCopy-Setup.exe uses the language of Windows on every page, also for messages and the privacy pages. If Windows uses a language that is not supported, Setup is in English. The command line and the log files stay in English.
- **Privacy & data** in Setup, also before you install. It shows and deletes logs, backups, temporary files and private tools.
- `setup.ps1` has the same first setup and lists every step before it starts.
- **Restart required**, with **Restart now** and **Later**, in the settings, the update window and after the installation. If they differ, the settings show the loaded and the installed version. A newer release is still offered.
- Only one installation at a time can change a Vencord or Equicord folder, no matter if the plugin, the installer or a script started it. A second one stops before it changes anything. The installers of 6.3.0 and 6.3.1 do not know this lock, so 6.4.0 notices them in another way and waits for them too.
- The progress of an update is still shown after Discord was reloaded with Ctrl+R.
- All new texts in all 33 languages.

### Changed

- `setup.ps1` no longer uses winget. The scripts never install software for the whole computer.
- Logs of the installer are deleted after 30 days.
- A rollback now also updates `installed-version.json`.
- The release build now checks every release file, not only the installer, for folder paths of the build computer. 6.3.1 already removed them from the installer. It also looks for e-mail addresses and keys, inside the zip too, and stops if the privacy documents are out of date.

## 6.3.1: Native Setup (2026-12-21)

The installer now looks and works like a Windows setup, and cancelling is safe at any time. The plugin itself works as in 6.3.0.

### Changed

- **MultiMessageCopy-Setup.exe looks and works like a Windows setup.** Clear steps with Back, Next and Cancel and a summary before anything is changed replace the sidebar, cards and pop-ups. The window follows the Windows light or dark mode, accent color, fonts and icons.
- Names are the same everywhere, for example "Discord with Equicord" and "Browser with Vencord".
- Enter selects the highlighted button, Space ticks a box, as in other Windows programs.

### Added

- **Restart now** at the end, if the app still runs with the old build. Installing again only to restart is no longer needed.
- The program has an icon, version details and a Windows manifest.
- Details open on their own if something fails.

### Fixed

- Cancelling during a build stopped only pnpm. The build itself went on and could overwrite the files that had just been put back. Everything that belongs to the build is now stopped first.
- Closing the window during an installation stopped it in the middle. It is now cancelled first and everything is put back.

## 6.3.0: Unified Platform & Installer Update (2026-12-21)

MultiMessageCopy now runs in the Discord app, in Vesktop, in Equibop and in Discord in the browser, and one installer manages all of them. It is still one plugin with one version: every platform is built from the same files.

### Added

- **MultiMessageCopy-Setup.exe.** A native Windows installer, written in Rust, with its own window: Welcome, Installation, Updates, Maintenance, Uninstall, Settings and About. It needs no Electron, no WebView2 and no Node.js for itself, opens no console windows and works with the keyboard, high display scaling and a light mode. It is now the recommended way to install.
- **Smart detection.** The installer finds Discord Stable, PTB and Canary, Vesktop and Equibop (portable ones too), your Vencord and Equicord source folders, the builds they load, Git development folders, shared folders, running clients and your tools. Folders it cannot find can be picked by hand. Every installation gets an ID, so an update or an uninstall always hits the right one.
- **Install, update, repair, roll back, uninstall.** Each one works on one installation at a time. Downloads are checked against their SHA-256 checksum and extracted safely. The plugin and the build are backed up first, and a failed build puts everything back. Older releases are never installed without an explicit choice.
- **Command line.** `--install`, `--update`, `--repair`, `--rollback`, `--uninstall`, `--verify`, `--detect`, `--silent`, `--json` and more, with clear exit codes and local logs. A change without `--silent` opens the window and waits for your yes. See `installer/README.md`.
- **Plugin integration.** The plugin settings now have **Repair**, **Open installation manager** and **Uninstall** next to **Check for updates** and **Update now**. After your yes they start the installer in the background and show the progress and the result in Discord. The plugin only allows these fixed actions, checks the installer against the release checksum first and never uses a shell.
- **Uninstall helper.** The installer removes only the MultiMessageCopy folder of the chosen installation, rebuilds and checks the result, and restores the plugin if that fails. Settings, other plugins, other installations, the clients and the client mods stay.
- **Three installation targets in the scripts.** `setup.ps1` first asks where you want to use the plugin: the Discord desktop app, Discord in the browser, or an alternative desktop client. Then it asks for Vencord or Equicord, or for Vesktop or Equibop. `-Target` and `-Mod` skip these questions.
- **Vesktop and Equibop.** After your yes, and with a backup of the app's settings, the app is told to load your source folder. Discord is not changed. Vesktop is only connected to Vencord, Equibop only to Equicord.
- **Discord in the browser.** The browser version is built with `pnpm buildWeb` and checked, with steps for Chrome, Edge, Brave, Opera, Vivaldi, Firefox Developer Edition or Nightly, and userscripts. Browsers are never changed by a program.
- **Platform display.** The plugin settings and the update window show the app, its version, the client mod and its version, for example `Vesktop 1.7.2 · Vencord 1.15.22`, and which functions are not available there.
- **Capability check.** The plugin checks which functions are really available, instead of deciding by the name of the app.
- **Shared install rules.** `scripts/definitions.json` holds the rules that both the installer and the PowerShell scripts use, with shared test cases.
- **Plugin package with a manifest.** Which files belong to the plugin is defined once, in versioned package rules. `MultiMessageCopy.zip` holds exactly those files and a `package-manifest.json` with their SHA-256. The installer, the scripts, the updater in the plugin, the release build and the development copies all use the same rules. Installer source, `Cargo.toml`, `Cargo.lock`, build files, the installer program, scripts, tests, Git data and any unknown file never get into a plugin folder, and a release that contains such a file is refused.
- **Open source installer.** The whole installer, with its design, build settings and tests, is in `installer/`. The README explains how to build it yourself.
- **`scripts/sync-package.mjs`** puts only the plugin package into a Vencord or Equicord folder for development. The repository itself no longer belongs into `src/userplugins`.
- **Release files.** `scripts/build-release.mjs` builds `MultiMessageCopy-Setup.exe`, `MultiMessageCopy.zip`, the three scripts and `SHA256SUMS.txt`.
- **Tests** for the installer engine, the native installer interface, the shared IDs, the platform adapter, the browser build, all three targets, independent updates and restarts, and shared folders.

### Changed

- **Update now** uses the installer. If a release has no installer, it falls back to the PowerShell updater, so updating from 6.2.0 keeps working.
- PDF export in the browser explains how to get a PDF anyway: export HTML and print it.
- "This needs the Discord desktop app" now names all desktop apps: Discord, Vesktop and Equibop. New texts in all 33 languages.
- The platform is read from the running app instead of from the folders on disk, so it also works in the browser.
- A missing pnpm is no longer installed globally. The right version is loaded for that run only.
- After an uninstall the scripts say "so the change takes effect" instead of "to load the new version".
- Choices in the scripts can be cancelled with 0 as well as with q.
- Installing by hand now uses `MultiMessageCopy.zip` from the release instead of cloning the repository into `src/userplugins`.

### Compatibility

| Where | Status |
| --- | --- |
| Discord desktop app with Vencord or Equicord, Windows | Supported |
| Vesktop, Equibop, Windows | Experimental |
| Chromium browsers | Experimental |
| Firefox Developer Edition or Nightly, userscript, Linux, macOS | Untested |
| Discord Phoenix | Planned |

### Tested in real apps

- Discord with Equicord: the plugin, its menus and its desktop helpers.
- Discord PTB with Vencord, Vesktop 1.7.2, Equibop 3.3.8 and Edge with Vencord and Equicord: the plugin starts. In Vesktop and Equibop PDF, images, media downloads, the update check, settings and the installer interface were also checked.
- The installer and the scripts with real builds for all five targets: install, update from 6.2.0, rollback, repair and uninstall, each target on its own.

### Not tried yet

- Selecting, copying and exporting real messages in Vesktop, Equibop and the browser. These are tested automatically.
- Firefox, the userscript, Linux and macOS.
- The installer is not code-signed yet.

## 6.2.0: Unified Compatibility Update (2026-12-20)

Version 6.1.3 could already run on Equicord Classic, because Equicord is based on Vencord. From this version on, MultiMessageCopy is developed and tested for both, and the setup and updater scripts support both directly.

### Added

- **Platform detection.** The plugin finds out which of the two is running. The plugin settings show its name and version, and all texts use the right name.
- **Setup and updater for both.** Until now, the scripts were made for Vencord only. `setup.ps1`, `update.ps1` and `uninstall.ps1` now recognize Vencord and Equicord folders and build each one the way it needs. If there are several folders, they ask which one to use. The folder that Discord loads is suggested first.
- **The right pnpm version.** The scripts read which pnpm version your folder needs. If yours does not fit, the right one is used for that run only. Your own pnpm stays as it is.
- **Verified releases.** The updater downloads the official release and compares its SHA-256 checksum with the one on GitHub. If the checksum, the files or the version do not match, nothing is changed.
- **Verified builds.** After building, the updater checks that the new files exist and contain the new plugin version.
- **Protection for Discord Phoenix.** The scripts refuse Phoenix source folders and never inject into a Discord that runs as Phoenix. If an injection changes Phoenix files anyway, they stop and say so.
- `update.ps1` has two new options: `-Path` chooses the folder, `-CheckOnly` only looks for a new version.
- **Automated tests** for all eleven export formats, reactions, history loading, hidden names, images, languages, platform detection and the updater.

### Changed

- **Equicord compatibility improved and verified.** The plugin was checked against Equicord Classic, all eleven export formats were created there in Discord, and the type check and build now have to pass for both. Vencord and Equicord keep using the same plugin with the same functions, settings and languages.
- Nothing is injected into Discord without your yes. Before, `setup.ps1` injected at the end without asking. If Discord already loads your folder, the step is skipped.
- The update check and the updater use the newest official release. Before, they used the newest commit.
- The three scripts share one source in `scripts/src`. `scripts/build-scripts.mjs` creates the standalone files from it.
- If the backup fails, the updater stops. Before, it offered to go on without one.
- A failed dependency installation or an incomplete build now also brings back the previous plugin and build. The messages say what went wrong and whether everything was restored.
- Uninstalling keeps a backup of the plugin.

### Fixed

- Super reactions were copied with the number 0, or too low, because Discord counts them separately. They are now counted in full.
- Your own super reactions were not marked as yours.
- Poll votes were copied as a reaction named "?" with the number 0, because Discord stores them like reactions. They are no longer listed as reactions.
- Any folder with a `package.json` and a `src` folder was accepted as Vencord. Now only real Vencord and Equicord source folders are.
- The updater replaced a plugin folder that is a Git repository, including its history. It now leaves it alone.
- The updater failed if your pnpm version did not fit the source folder.

### Compatibility

- Vencord Classic
- Equicord Classic
- Discord Phoenix is currently not supported.

### Please note

For personal reasons, not every test could be done before this release. The automated tests, the type checks and the builds pass for Vencord and Equicord, and the plugin was tried in Discord with Equicord. These parts were **not** tried in a real Discord:

- the plugin running on Vencord Classic (it was built and tested automatically)
- injecting Vencord or Equicord into Discord with the new scripts (only simulated)
- the new platform display in the plugin settings

Did you find a problem? Please [open an issue](https://github.com/tsx-awtns/MultiMessageCopy/issues/new). It will be fixed as quickly as possible.

## 6.1.3 (2026-12-19)

### Fixed

- A message that is too long for one image could be copied or saved with its end missing. It now has **Save images** only, so the ZIP always contains its full text in `index.json`.
- Saving images can no longer run forever. An empty or broken image stops the export with a message.
- If an update or a reinstall fails, the setup and update scripts bring back the previous plugin and the previous Vencord build. The new version number is only saved after a successful build. Setup now also makes a backup before it replaces an installation.
- Empty chats: **Export chat** and **Select all** now say that there are no messages yet.

### Improved

- The image index also contains embed fields and details, file descriptions, and the message someone replied to. Hide names applies to all of it.
- HTML exports are encrypted and only become readable when the page opens. If someone changes the file, it no longer opens. The key is in the file, so this is not password protection. HTML exports now need JavaScript.
- Saving many images needs much less memory. Closing the window or pressing **Cancel** stops the drawing at once.

## 6.1.2 (2026-12-19)

### Fixed

- Long chats became one very long image that nobody could read. One image now holds up to 25 messages, or fewer if they are tall. Only a selection that fits into one image can be copied.

### New

- **Save images.** Longer selections, up to the selection limit of 5000 messages, are saved as a ZIP with several images. The images have hash names, and `index.json` shows which days, people, messages and times are in which image. Hide names applies to the images and the index.

## 6.1.1 (2026-12-18)

### Fixed

- If Discord kept sending the same page of messages, an export could stop early and still count as complete. The next "Only new messages" export then started after the missing messages and skipped them. The page is now requested again up to three times. If nothing new arrives, the export is marked as partial and the next one starts from the old point again.

## 6.1.0 (2026-12-18)

### New

- **Save as image.** Turn selected messages into a picture. Choose Discord theme, light or dark, then save it or copy it to the clipboard. Desktop app only, up to 200 messages per image.
- **Hide names.** People become Person A, Person B and so on when you copy, export or save an image. Known names, avatars, IDs and file names are replaced, and you can add more words to hide. Short names, nicknames and photos can still show who someone is, so check the result.
- **Only new messages.** Export just the messages sent since your last complete export of that chat. Changes to older messages are not included.
- **Languages.** The plugin follows Discord's language and supports all 32 languages Discord offers, plus Kurdish (Kurmanji). You can also choose a language in the plugin settings, which is how you get Kurdish. Column and field names in Excel, CSV, SQL, JSON and XML stay in English.

### Improved

- Hover hints use your Discord theme instead of the plain system look.
- The update window lists each change on its own line.
- The updater shows what is new before it replaces anything.

### Fixed

- `setup.ps1` did not start in Windows PowerShell 5.1, the version that comes with Windows.
- `setup.ps1`, `update.ps1` and the update check could get an old version from GitHub's cache. They now ask for the newest commit and download exactly that one.
- The scripts check the download before they remove your installed version. If the download fails, nothing is changed.

## 6.0.0 (2026-12-18)

A complete rewrite.

- Select everything between two messages with Shift+click.
- Colors come from your Discord theme, including custom themes.
- Copy preview with several formats and your own template.
- Export to HTML, PDF, Word, Excel, CSV, SQL, JSON, JSON Lines, XML, Markdown and text.
- Select up to 5000 messages. A message can never be selected twice.
- Update check in the plugin settings.
- JSON exports use a new structure (`exportVersion: 2`).
