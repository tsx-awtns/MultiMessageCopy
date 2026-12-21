# Changelog

## 6.3.0: Desktop Expansion Update (2026-12-21)

MultiMessageCopy now also runs in Vesktop, in Equibop and in Discord in the browser. It is still one plugin with one version: every platform is built from the same files.

### Added

- **Three installation targets.** `setup.ps1` first asks where you want to use the plugin: the Discord desktop app, Discord in the browser, or an alternative desktop client. Then it asks for Vencord or Equicord, or for Vesktop or Equibop. `-Target` and `-Mod` skip these questions.
- **Vesktop and Equibop.** The scripts find both apps, including a portable Vesktop. After your yes, and with a backup of the app's settings, they tell the app to load your source folder. Discord is not changed. Vesktop is only connected to Vencord, Equibop only to Equicord.
- **Discord in the browser.** For the browser target, the scripts build the browser version with `pnpm buildWeb`, check that it contains the plugin and show how to load it in Chrome, Edge, Brave, Opera, Vivaldi, Firefox Developer Edition or Nightly, or as a userscript. Browsers are never changed by a script.
- **Independent targets.** Each target is saved on its own. An update only rebuilds and restarts its own target, and **Update now** tells the updater which app it was clicked in. If two targets share one source folder, the scripts say so before they change it and can download a separate folder.
- **Platform display.** The plugin settings and the update window show the app, its version, the client mod and its version, for example `Vesktop 1.7.3 · Vencord 1.15.22` or `Discord Web (extension) · Equicord 1.15.22.5`, and which functions are not available there.
- **Capability check.** The plugin checks which functions are really available, instead of deciding by the name of the app. In the browser, PDF, images and **Update now** are turned off, everything else works.
- **Tests** for the platform adapter, the browser build of the plugin, all three targets, independent updates and restarts, and shared folders.

### Changed

- PDF export in the browser explains how to get a PDF anyway: export HTML and print it.
- "This needs the Discord desktop app" now names all desktop apps: Discord, Vesktop and Equibop. Three new texts in all 33 languages.
- The platform is read from the running app instead of from the folders on disk, so it also works in the browser.
- A missing pnpm is no longer installed globally. The right version is loaded for that run only, your own software stays as it is.
- Choices can be cancelled with 0 as well as with q.

### Compatibility

| Where | Status |
| --- | --- |
| Discord desktop app with Vencord or Equicord, Windows | Supported |
| Vesktop, Equibop, Windows | Experimental |
| Chromium browsers and Firefox Developer Edition or Nightly | Experimental |
| Userscript, Linux, macOS | Untested |
| Discord Phoenix | Planned |

### Not tried yet

- Vesktop and Equibop in the real apps. Both are built and tested with made-up app folders.
- The extension in a real browser. It is built and the plugin is tested as the browser sees it.
- The userscript, Linux and macOS.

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
