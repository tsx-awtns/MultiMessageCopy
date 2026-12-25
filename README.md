# MultiMessageCopy

[![Latest release](https://img.shields.io/github/v/release/tsx-awtns/MultiMessageCopy?label=latest%20release)](https://github.com/tsx-awtns/MultiMessageCopy/releases/latest)
![Discord desktop: supported](https://img.shields.io/badge/Discord_desktop-supported-3ba55d)
![Vesktop and Equibop: experimental](https://img.shields.io/badge/Vesktop_%26_Equibop-experimental-f0b232)
![Browser: experimental](https://img.shields.io/badge/Browser-experimental-f0b232)
![Installer: Windows](https://img.shields.io/badge/Installer-Windows-8b5cf6)
![Discord Phoenix: planned](https://img.shields.io/badge/Discord_Phoenix-planned-80848e)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)

A plugin for **Vencord** and **Equicord** to select many Discord messages at once, then copy them, save them as images or export whole chats. One plugin for the Discord desktop app, Discord in the browser, Vesktop and Equibop.

![Six selected messages with the selection bar at the top of the chat](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/5-selection.png)

- **Select** a whole range with one Shift+click
- **Copy** in seven formats, with a preview
- **Save as image**, in your Discord theme colors
- **Export** to HTML, PDF, Word, Excel, SQL, JSON and more
- **Hide names** before you share something
- **33 languages**, the plugin follows Discord by default
- **One installer** for Discord, Vesktop, Equibop and the browser. It sets up what is missing, updates, repairs and uninstalls.
- **Privacy Policy** and **Privacy & Data** inside the plugin, readable offline

[Platforms](#supported-platforms) · [Install](#installation) · [Select](#select-messages) · [Copy](#copy) · [Images](#save-as-image) · [Export](#export) · [Hide names](#hide-names) · [Updates](#updates) · [Privacy](#privacy) · [Help](#troubleshooting) · [FAQ](#faq) · [Repository](#what-is-in-this-repository) · [Changelog](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CHANGELOG.md)

## Supported platforms

There is one plugin with one version for every platform. Each platform is built from the same files in a Vencord or Equicord source folder, and one installer manages all of them.

| Where | Client mod | Status | What was tested |
| --- | --- | --- | --- |
| Discord desktop app (Classic) on Windows | Vencord, Equicord | **Supported** | Used in Discord with Equicord. Discord PTB with Vencord was started and the plugin checked there. |
| Vesktop on Windows | Vencord | **Experimental** | Started in the real app: the plugin runs, PDF, images, media downloads and settings work. Selecting and exporting real messages was not tried there yet. |
| Equibop on Windows | Equicord | **Experimental** | As Vesktop |
| Chrome, Edge, Brave, Opera, Vivaldi | Vencord, Equicord, as your own extension build | **Experimental** | Loaded in Edge, the plugin starts. Selecting and exporting real messages was not tried there yet. Some functions are missing, see below. |
| Firefox Developer Edition or Nightly | Vencord, Equicord, as your own extension build | **Untested** | Built, not loaded. Normal Firefox only accepts signed extensions. |
| Userscript (Violentmonkey, Tampermonkey) | Vencord, Equicord | **Untested** | Discord's security rules can block some requests there |
| Linux and macOS | all | **Untested** | Install by hand, the installer is for Windows |
| Discord Phoenix | all | **Planned** | Not supported yet. The installer refuses it and never changes it. |
| Safari | all | Not supported | Vencord and Equicord do not offer a Safari extension |

**What works where**

| Function | Discord desktop | Vesktop, Equibop | Browser |
| --- | --- | --- | --- |
| Select, Shift+click, copy in all seven formats | Yes | Yes | Yes |
| Export: HTML, Word, Excel, SQL, CSV, JSON, JSON Lines, XML, Markdown, Text | Yes | Yes | Yes, saved as a normal download |
| Export: PDF | Yes | Yes | No. Export HTML, open it and print it as PDF. |
| Save as image | Yes | Yes | No |
| Hide names, 33 languages, settings | Yes | Yes | Yes |
| Update check | Yes | Yes | Yes |
| **Update now**, **Repair**, **Uninstall** in the plugin settings | Yes, on Windows | Yes, on Windows | No. Browsers may not start programs. Update with the installer and reload the extension. |

The browser has no desktop helpers, so PDF, images and the installer buttons are off there. The plugin checks what is really available instead of guessing from the name of the app, and only turns off what is missing.

The plugin settings show what runs, for example `Discord Desktop 1.0.9275 · Equicord 1.15.22.5`, `Vesktop 1.7.2 · Vencord 1.15.22` or `Discord Web (extension) · Vencord 1.15.22`, and which functions are not available there.

Settings belong to each installation. Vesktop, Equibop, the browser and the Discord app keep their own plugin settings.

> **Note:** Vesktop, Equibop and the browser are supported since version 6.3.0 and still experimental. They were started and checked in the real apps, but selecting, copying and exporting real messages has only been tested automatically there. If you find a problem, please [open an issue](https://github.com/tsx-awtns/MultiMessageCopy/issues/new).

## Installation

### What you need

- Windows 10 or 11, 64-bit, for the installer and the scripts. They bring everything else that is missing, after your yes. See [First setup](#first-setup).
- [Git](https://git-scm.com), [Node.js](https://nodejs.org) 22 or newer with npm, and a Vencord or Equicord **source folder**. A normal installation of Vencord or Equicord cannot load userplugins. You only need to get these yourself if you install by hand.
- for Vesktop: Vencord. For Equibop: Equicord.

pnpm is optional: if yours is missing or does not fit, the right version is loaded for that run only. Do not run anything as administrator.

### Windows: with the installer (recommended)

1. Download **MultiMessageCopy-Setup.exe** from the [newest release](https://github.com/tsx-awtns/MultiMessageCopy/releases/latest).
2. Start it. It finds Discord Stable, PTB and Canary, Vesktop and Equibop (portable ones too), your Vencord and Equicord folders and your tools.
3. Select **Install**, tick where you want to use the plugin and select **Next**. If something is missing, the page **Set up what is missing** shows what Setup would add. Else choose the source folder.
4. Check the summary and select **Install**. Nothing is changed before that.

The installer shows what it will change and waits for your yes. It downloads the release, checks its SHA-256 checksum, backs up the plugin and the build, builds Vencord or Equicord in a separate folder and connects only the target you chose. If the build fails, everything goes back to how it was. If it is interrupted, see [Interrupted changes](#interrupted-changes).

![MultiMessageCopy Setup with the installations it found](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/installer.png)

The installer is not code-signed yet, so Windows SmartScreen may warn the first time (**More info**, **Run anyway**). You can check the file first:

```powershell
Get-FileHash .\MultiMessageCopy-Setup.exe -Algorithm SHA256
```

The result must match the line for `MultiMessageCopy-Setup.exe` in `SHA256SUMS.txt` of the same release.

It also has a command line for scripts and for the plugin. See [installer/README.md](installer/README.md).

### First setup

You do not need Vencord, Equicord, Node.js or Git beforehand, and you do not have to type a command. If something is missing, Setup shows one more page and offers it:

![The page Set up what is missing in MultiMessageCopy Setup](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/installer-setup.png)

| Missing | What Setup does |
| --- | --- |
| Node.js or Git, or they are too old or damaged | Downloads a private copy from nodejs.org or from Git for Windows on GitHub into `%LOCALAPPDATA%\MultiMessageCopy\Tools` and compares it with a checksum that is built into Setup. Your own copies, PATH and Windows are not changed. If yours fit, they are used. |
| A source folder | Downloads the official source code of Vencord or Equicord into a new folder. You choose the client mod and the place, or an existing folder. |
| pnpm, or yours does not fit | Loads the right version for this run only |
| The connection to Discord | Runs the official installer of Vencord or Equicord for the Discord you chose |

- **Vesktop and Equibop** get the client mod they need: Vencord for Vesktop, Equicord for Equibop.
- **Vencord and Equicord are never swapped on their own.** If Discord already uses one of them, it is preselected. Choosing the other one shows a warning and is listed in the summary.
- **Nothing is overwritten.** Existing folders, other plugins and settings stay. If the folder for the source code already exists, Setup stops before any change and you choose another place.
- **Cancel or an error** removes everything this setup had added.
- **Uninstalling** the plugin keeps Discord, the client mod, the source folder and the private tools. You can delete the tools under **Privacy & data** in Setup.

Vencord or Equicord in a source folder do not update themselves the way a normal installation does. Setup shows when there is a newer version and builds it with your plugins if you select it, see [More than the plugin](#more-than-the-plugin).

### Windows: with the PowerShell script

The scripts still work and use the same install rules as the installer. The script first asks where you want to use the plugin:

```text
Select your installation target:
[1] Discord Desktop Application
[2] Discord Web Browser
[3] Alternative Desktop Client
[0] Exit
```

Then it asks for Vencord or Equicord, or for Vesktop or Equibop. It finds your source folder and asks if there are several. If you have none, or Node.js or Git are missing, it can set them up by the same rules as the installer, see [First setup](#first-setup). It lists every step first and only starts after your yes.

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/setup.ps1 -OutFile "$env:TEMP\mmc-setup.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-setup.ps1"
```

Only the target you chose is connected and restarted:

- **Discord Desktop Application:** Vencord or Equicord is injected into the classic Discord app, after your yes. Discord Phoenix is never changed.
- **Discord Web Browser:** the browser build is created. Browsers cannot be changed by a script, so the window shows how to load it, see [Browser](#browser).
- **Alternative Desktop Client:** Vesktop or Equibop is told to load your source folder, after your yes and with a backup of its settings. Discord is not changed.

If another app already loads the same source folder, the script says so, because installing there changes the plugin for both. It can set up a separate folder for the new target instead.

| Option | What it does |
| --- | --- |
| `-Target desktop`, `-Target web`, `-Target app` | Skips the first question |
| `-Mod vencord`, `-Mod equicord`, `-Mod vesktop`, `-Mod equibop` | Skips the second question |
| `-Path "C:\path\to\folder"` | Uses this source folder |

### By hand: Vencord or Equicord

Use the plugin package from the release, not this repository. Download **MultiMessageCopy.zip** from the [newest release](https://github.com/tsx-awtns/MultiMessageCopy/releases/latest) and check it against `SHA256SUMS.txt`. Then:

```bash
git clone https://github.com/Vendicated/Vencord
cd Vencord
pnpm install --frozen-lockfile
```

For Equicord, clone `https://github.com/Equicord/Equicord` instead. Skip these lines if you already have the source folder.

Extract the `MultiMessageCopy` folder from the zip into `src/userplugins`, so that `src/userplugins/MultiMessageCopy/index.tsx` exists. Then build:

```bash
pnpm build
```

Do not use the **Source code** archives that GitHub adds to every release, and do not clone this repository into `src/userplugins`. They contain the installer, the scripts and the tests, which do not belong into a plugin folder. To work on the plugin, see [CONTRIBUTING.md](CONTRIBUTING.md).

### Connect Discord

Only needed if Discord does not use this folder yet. On Windows, name the folder of the classic Discord app, so nothing else is changed. Run this in PowerShell, in the Vencord or Equicord folder:

```powershell
node scripts/runInstaller.mjs -- --install --location "$env:LOCALAPPDATA\Discord"
```

On other systems, run `pnpm inject` and choose the classic Discord app.

Use either Vencord or Equicord for one Discord, not both. Then restart Discord and enable **MultiMessageCopy** in the plugin settings.

### Vesktop and Equibop

The installer does this for you. By hand: build your source folder as above. Then open the settings of the app, go to the developer options and choose the folder it loads Vencord or Equicord from:

| App | Choose this folder |
| --- | --- |
| Vesktop | `dist` in your Vencord folder |
| Equibop | `dist` in your Equicord folder |

Restart the app. To go back, reset the folder in the same place. Vesktop needs Vencord, Equibop needs Equicord.

### Browser

With Setup, choose **Browser**. After the build it shows these steps with your folder, see **Browser setup** on the first page. A finished build alone does not put anything into your browser.

By hand, build the browser version in your source folder:

```bash
pnpm buildWeb
```

Then load it, once:

| Browser | How |
| --- | --- |
| Chrome, Edge, Brave, Opera, Vivaldi | Open the extensions page (`edge://extensions/`, `chrome://extensions/`, `brave://extensions/`, `opera://extensions/`, `vivaldi://extensions/`), turn on developer mode, choose **Load unpacked** and pick `dist/chromium-unpacked` (Vencord) or `dist/browser/chromium-unpacked` (Equicord) |
| Firefox | Open `about:debugging`, **This Firefox**, **Load Temporary Add-on** and pick `manifest.json` in `firefox-unpacked`. Firefox removes it when it closes, so the userscript is better for permanent use. |
| Userscript | Install `dist/Vencord.user.js` or `dist/Equicord.user.js` in Violentmonkey or Tampermonkey |

Turn off the store version of Vencord or Equicord first, two copies get in each other's way. The extension appears as **Vencord Web** or **Equicord Web**.

After an update, press **Reload** on the extension on the extensions page, then reload Discord. Reloading only Discord keeps the old build. Leave the folder where it is: the browser loads the extension from there, and at another place it would be a new extension.

## Select messages

1. Right-click a message and choose **Select messages**, or use the button in the message hover bar.
2. Hold **Shift** and click any other message. Everything between the two is selected, upwards or downwards.
3. Press **Copy**, **Image** or **Export** in the bar at the top of the chat.

| Action | Mouse or key |
| --- | --- |
| Select or deselect one message | Click |
| Select everything between two messages | Shift+click |
| Select loaded messages of one person | Alt+click |
| Select the newest messages up to your limit | Ctrl+A |
| Invert, clear | Ctrl+I, Ctrl+D |
| Copy | Ctrl+C |
| Save as image | Ctrl+P |
| Export | Ctrl+E |
| Scroll while choosing a range | Shift+mouse wheel |
| Leave selection mode | Esc |

**Select all** takes the newest 100 messages. You can change this limit in the plugin settings, from 1 to 5000.

## Copy

Choose between Plain, Discord, WhatsApp, Markdown, Compact, JSON and your own template. The preview lets you switch the format, turn parts on or off and save the text as a file.

Copying the same text again within 10 seconds is ignored. You can turn this off in the plugin settings.

## Save as image

![The image window for 60 messages, with the Save images button](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/6-save-images.png)

Press **Image** to turn your selection into a PNG. It uses your Discord theme colors, or a light or dark look. This needs a desktop app: Discord, Vesktop or Equibop.

| Your selection | What you get |
| --- | --- |
| Fits into one image: up to 25 messages, fewer if they are tall | One picture to copy or save |
| Longer | **Save images**: a ZIP with several pictures and an index |

The ZIP contains:

- `images/`: the pictures, with hash names. A message is never split between two pictures.
- `index.json`: shows which picture holds what. It lists days, people and times from and to, and every message with its time, author, text, embeds, file names and the message it replies to. Search it for a word, a name or a date to find the right picture.

A single message that is extremely long is cut off at the end of its picture. It can only be saved as a ZIP, where the index has its full text.

## Export

Right-click a DM or Group DM and choose **Export chat**. In any other channel, select the messages first and press **Export**.

| Format | Good for |
| --- | --- |
| HTML | Reading, with search, filters, light and dark mode |
| PDF | Printing and archiving (desktop apps only, in the browser print the HTML export as PDF) |
| Word (DOCX) | Editing |
| Excel (XLSX), CSV | Tables |
| SQL | SQLite, PostgreSQL, MySQL and MariaDB |
| JSON, JSON Lines, XML | Further processing |
| Markdown, Text | Notes |

Exports contain replies, forwards, stickers, attachments, embeds, reactions, polls, edits, pins and system messages. Several formats are created from one download and saved as a ZIP.

- **Time range and number.** Export the whole chat, the last days, chosen dates or only the newest messages.
- **Only what is new.** **New since** loads only messages sent after your last complete export of that chat. Changes to older messages are not included. Only your device remembers this point.
- **Media.** Discord's file links expire. Turn on **Download images, videos and files** to keep the files themselves.
- **HTML files are locked.** The content is encrypted and appears when the page opens in a browser with JavaScript. If the file was changed, it does not open. The key is in the file, so anyone who has the file can read it, and someone with enough technical knowledge could still make a fake.
- **Stopped early.** If loading fails or you stop it, you can keep what was loaded. The export is then marked as partial.

Discord does not say who wrote a forwarded message, so exports cannot show that person.

### Saving

Desktop apps ask where to save when the export is ready. If you close the dialog, choose **Save again**. When you close the export window, the prepared export is deleted. An existing file is only replaced after you confirm it. In a browser the file is a normal download. Browsers do not tell whether it was saved, so choose **I have the file** to let **New since** continue from there.

### Export limits

| Limit | Value | Why |
| --- | --- | --- |
| Downloaded media per export | 100 MB to 1 GB, your setting | Counted by the bytes that really arrive, not by what the server announces. Images of messages, PDF and Word share it |
| Picture in an image, PDF or Word file | 25 megapixels, 16,384 pixels per side, 64 MB | A small file can need a lot of memory when it is drawn: 25 megapixels are 100 MB. Chromium has trouble with longer sides |
| All pictures on one image of messages | 512 MB when drawn | If more is needed, the image takes fewer messages and the rest go to the next one. Animated pictures count twice |
| Whole export in a browser | 1536 MB | It is kept in Blobs, and the browser decides whether they stay in memory |
| Block written to the disk | 1 MB | The next block is only sent after the last one was written |

Pictures above the limits are left out there, with a note. The file itself is not changed: with **Download images, videos and files** the original is in the ZIP.

Some things still need the whole chat in memory: the messages themselves, the list of people and hiding names. A PDF is built by Chromium in one piece, so very long chats are better exported as HTML. While an export runs, a desktop app needs up to about twice its size as free disk space, and once more where you save it if that is another drive.

## Hide names

This is optional and off by default. Turn it on with the crossed-out person in the selection bar, or with **Hide names** in the copy, image and export windows.

- People become Person A, Person B and so on, also in replies, mentions and text.
- Avatars, IDs, file names, channel names and Discord links are removed.
- You can enter more words to hide.

Names with one or two letters, pet names, photos, voices, times and other details can still show who someone is. Always check the result before you share it.

## Languages

The plugin uses the language of Discord and supports all 32 languages that Discord offers. Kurdish (Kurmanji) is also included. Discord does not have it, so choose it in the plugin settings.

MultiMessageCopy-Setup.exe uses the language of Windows and supports the same 33 languages. If Windows uses another one, Setup is in English. The command line, the PowerShell scripts and the log files are always in English.

Column and field names in Excel, CSV, SQL, JSON and XML stay in English, so other programs can rely on them.

## Updates

The plugin tells you when a new release is available. You can also use **Check for updates** in the plugin settings.

### Windows

**Update now** in the plugin settings asks first, then starts the installer in the background, without a window. You see the progress and the result in Discord. Only the installation you clicked it in is updated: Discord, Vesktop or Equibop. If you tick **Restart … when it is done**, that app is restarted at the end.

Before it starts the installer, the plugin checks it against the SHA-256 checksum in `SHA256SUMS.txt` of the official release. If the file is missing or does not match, the plugin downloads it again from that release and checks it. It never runs a file that does not match.

The same panel has **Repair** (download the installed version again and rebuild), **Open installation manager** and **Uninstall**.

If the app was not restarted yet, the settings show **Restart required** with the loaded and the installed version, and **Restart now** instead of **Update now**. You can restart later at any time. This also works if you used the installer or a script while the app was open. Only one installation runs at a time: wait until the first one is done. In the browser the plugin only knows the loaded version, so reload the extension after an update.

You can also select **Update** in the installer, or with the PowerShell script:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/update.ps1 -OutFile "$env:TEMP\mmc-update.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-update.ps1"
```

| Option | What it does |
| --- | --- |
| `-Path "C:\path\to\folder"` | Updates this Vencord or Equicord folder |
| `-Target desktop`, `-Target web`, `-Target app` | Builds and restarts only this target. For the browser it runs `pnpm buildWeb`. |
| `-App vesktop`, `-App equibop` | With `-Target app`: the app to restart |
| `-CheckOnly` | Shows your versions and the newest ones, for the plugin and everything listed under [More than the plugin](#more-than-the-plugin). Changes nothing. |

**Coming from 6.2.0?** Its **Update now** button still opens the PowerShell updater, and that updates to the newest version as before. From 6.3.0 on, the button uses the installer. If a release has no installer, the plugin falls back to the PowerShell updater.

### More than the plugin

Setup also compares Vencord or Equicord, the build tools, Vesktop and Equibop with their newest official versions. You see the result under **Update**, and before an installation or a repair if something can be updated. You select each update on its own.

![The page What do you want to update? in MultiMessageCopy Setup, with MultiMessageCopy, Vencord and Node.js selected](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/installer-updates.png)

| What | Compared with | What Setup can do |
| --- | --- | --- |
| MultiMessageCopy | The newest release on GitHub | Update it |
| Vencord, Equicord | The newest commit of the branch your folder follows in the official repository | Update it with Git, only forward and never by force. Files you changed are saved first and kept. If the new version changed the same files, both are combined; if that is not clearly possible, nothing is changed. The folder is left alone if you have commits of your own, follow another repository or did not download it with Git. If only the build is older than the source code, it is built again. |
| Private copies of Node.js and Git | The version this Setup was tested with | Update them |
| Your own Node.js and Git | The newest version of the same Node.js line, and the newest Git for Windows | Only tell you. Setup never updates software for the whole computer. |
| pnpm | The version Vencord or Equicord asks for | Load the right one for the build only |
| Vesktop, Equibop | Their newest release on GitHub | Only tell you, with a link to the download page |

If you select several updates for one folder, Vencord or Equicord is updated first, then the plugin, and everything is built **once** at the end. If anything fails, all of it goes back: the version of Vencord or Equicord with its packages, the plugin, the build and the private tools. If another program holds files at that moment, everything else is still put back, the open files are named, all backups are kept, and you can finish it later, see [Interrupted changes](#interrupted-changes). Your settings, other userplugins and own files stay. `update.ps1` asks the same questions one by one, and `setup.ps1` does so if you choose an existing folder.

**Update now** in the plugin settings still updates only the plugin, also when it opens the PowerShell updater.

### What an update does

With the installer and with the script:

1. It finds your Vencord and Equicord folders and the installation you chose.
2. It compares your version with the newest official release. An older release is never installed without your explicit choice.
3. It checks Git, Node.js and the pnpm version your folder needs. If your pnpm does not fit, the right one is used for this run only. If Node.js or Git are missing, it offers private copies.
4. It downloads the release and compares its SHA-256 checksum with the one on GitHub.
5. It backs up the plugin and the current build, updates Vencord or Equicord if you selected that, then replaces the plugin files.
6. It installs the dependencies, builds in a separate folder, checks the result and only then replaces the current build.
7. It connects and restarts the app of this target, if that is needed and you agreed.

### Interrupted changes

If Setup or a script is ended in the middle, or the computer turns off, nothing is lost: what was planned and all backups are saved on your computer. Start Setup again and select **An earlier change was interrupted**. You see what was interrupted and choose:

- **Put everything back** as it was before.
- **Keep the files** as they are now. The backups stay, and **Repair or go back** can build everything again.

Until you decide, Setup and the scripts do not change this folder. Other folders are not affected. With the scripts:

```powershell
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-update.ps1" -Recover
```

The plugin, the build and the source files of Vencord or Equicord are put back file by file and checked. The packages in `node_modules` are installed again by pnpm from the old lockfile. They work the same, but they are not a byte-for-byte copy, and this can need the internet. Files that somebody else changed in the meantime are never overwritten, only named.

### Diagnosis

**Diagnosis** in Setup looks for problems and says what helps. It changes nothing. **Save report** writes a text file that you can attach to an issue. Private data such as your Windows name is removed, and nothing is sent. Please read it once before you share it.

### What keeps you safe

- **Nothing half done.** If a download, a checksum or your pnpm is wrong, the updater stops before it changes anything. If a later step fails, your previous plugin and build come back, also Vencord or Equicord if they were updated in the same run, and the window says so.
- **Backups.** Every update keeps a copy in `%APPDATA%\MultiMessageCopy\backups`. The installer can put the newest one back with **Repair or go back**.
- **Your yes comes first.** Discord, Vesktop and Equibop are only changed if they do not load this folder yet, and only after you agree. An update for one target never connects or restarts another.
- **No Phoenix.** If Discord runs as Phoenix, nothing is injected.
- **Your own work.** A plugin folder that is a Git repository is never replaced.
- **No hidden work.** The installer only changes something after your yes. It reads no tokens, cookies or passwords, needs no administrator rights, adds no autostart entry and sends no telemetry.

### Other systems

Download the new **MultiMessageCopy.zip**, replace the folder `src/userplugins/MultiMessageCopy` with the one from the zip, and run `pnpm build` (or `pnpm buildWeb` for the browser) in the Vencord or Equicord folder. Restart Discord afterwards.

If you work on the plugin itself, run `git pull` in your clone of this repository, then `node scripts/sync-package.mjs <your Vencord or Equicord folder>` and build.

**Coming from version 5?** JSON exports use a new structure (`exportVersion: 2`), and one speed setting replaces four old export settings.

## Privacy

The plugin settings have two buttons:

- **Privacy Policy** shows what MultiMessageCopy works with, where data goes and how you delete it. It is part of the plugin and opens without internet. The full text is available in all 33 languages. It opens in the language of the plugin, and you can switch to the English original.
- **Privacy & Data** shows what the plugin stored and which connections it uses. There you can delete the last exports, logs, backups and temporary files, after a summary and your yes.

![The Privacy & Data window of the plugin](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/privacy-data.png)

The installer has **Privacy & data** on its first page, so you can read everything before you install. You can also read the policy here: [PRIVACY.md](PRIVACY.md), with links to all other languages.

In short: there is no account, no server of this project, no tracking and no advertising. But not everything is local: the plugin contacts Discord for messages and media, and GitHub for updates. The installer also asks GitHub and nodejs.org for the newest versions of what it found on your computer. Exports usually contain messages of other people, so please handle them with care.

## Uninstall

Use **Uninstall** in the plugin settings, **Uninstall** in the installer, or the script:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/uninstall.ps1 -OutFile "$env:TEMP\mmc-uninstall.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-uninstall.ps1"
```

Only the plugin folder of the chosen installation is deleted, after a backup. Then Vencord or Equicord is built again and checked. If that fails, the plugin is put back. Your plugin settings, other plugins, other MultiMessageCopy installations, Discord, Vesktop, Equibop, Vencord, Equicord and your browser stay as they are, and the settings come back if you install again. If several apps load the same folder, you are told first, because the plugin is then removed for all of them. On other systems, delete the plugin folder and run `pnpm build` (or `pnpm buildWeb` for the browser) in the Vencord or Equicord folder.

## Troubleshooting

| Problem | What helps |
| --- | --- |
| The plugin is not in the list | Build again, restart Discord completely, and check that the files are in `src/userplugins/MultiMessageCopy`. |
| Discord starts without Vencord or Equicord | This can happen after a Discord update. Follow [Connect Discord](#connect-discord) again. |
| `pnpm build` complains about the pnpm version | Install the version that the message names, for example `npm install -g pnpm@12`. The updater does not need this. |
| "The plugin folder is a Git repository" | Someone cloned this repository into `src/userplugins`. Move the clone somewhere else, run `node scripts/sync-package.mjs <your Vencord or Equicord folder>` in it, or install with the installer. |
| "This is not a Vencord or Equicord source folder" | Choose the folder that contains `package.json` and `src`, not the plugin folder and not `dist`. |
| "GitHub did not answer" | Check your connection. GitHub limits how often you can ask, so try again in an hour. |
| The update failed | Read the red line. Your previous version is back unless the window says something else. If it names files that were not restored, close the programs that use them and finish it, see [Interrupted changes](#interrupted-changes). New files that may belong to another program are never deleted, only named. The backup is in `%APPDATA%\MultiMessageCopy\backups`. |
| "An earlier change was interrupted" | Start Setup and choose what should happen, see [Interrupted changes](#interrupted-changes). |
| Something else is wrong with the installation | Open **Diagnosis** in Setup, see [Diagnosis](#diagnosis). |
| "Some functions do not work with this Discord version" | Update Vencord or Equicord first, then the plugin. |
| "Not available here" in the plugin settings | The browser has no desktop helpers. PDF, images and **Update now** need Discord, Vesktop or Equibop. |
| Setup is done, but the extension is not in the browser | Open **Browser setup** in Setup and follow the steps. Only you can load an extension into your browser. It is called **Vencord Web** or **Equicord Web**. |
| The browser does not show the new version | Press **Reload** on the extension on the extensions page, then reload Discord. If that does not help, choose **Repair** in Setup first. |
| Windows SmartScreen warns about the installer | It is not code-signed yet. Check its checksum as shown in [Installation](#windows-with-the-installer-recommended), then choose **More info** and **Run anyway**. |
| The installer does not find Vesktop, Equibop or my folder | Select **Install**. For an app, use **Vesktop or Equibop is not in the list**. For a source folder, use **Browse...** in the next step. |
| `ERR_PNPM_FROZEN_LOCKFILE_WITH_OUTDATED_LOCKFILE` with `packageManagerDependencies` | Setup 6.4.4 and older stop at this with the current Equicord if pnpm is not installed. Use 6.5.0 or newer. |
| "Node.js is missing" or "Git is missing" | Let Setup add private copies, see [First setup](#first-setup). If the plugin started the update, open **MultiMessageCopy Setup** and choose **Repair or go back**. |
| Vesktop or Equibop still runs the old plugin | Check in the app's developer settings that it loads `dist` of your source folder, then restart it completely. |

Still stuck? Open an [issue](https://github.com/tsx-awtns/MultiMessageCopy/issues) with the platform and version from the plugin settings and the message you see. Remove private messages and names from screenshots.

## FAQ

**Is there a separate version for Equicord?** No. Vencord and Equicord use the same files.

**I already use an older version on Equicord. Do I have to change anything?** No. Your settings stay. The updater of version 6.2.0 and later also finds your Equicord folder.

**Can I switch from Vencord to Equicord?** Yes. Install the plugin in the Equicord folder. Vencord and Equicord store plugin settings in different places, so your settings do not move on their own.

**Does it work in Discord Phoenix?** No, not at the moment.

**Does it work in a browser, Vesktop or Equibop?** Yes, from version 6.3.0 on, as an experimental target. It is the same plugin. In a browser, PDF, images and the installer buttons are not available. See [Supported platforms](#supported-platforms).

**Do I need the installer?** No. The PowerShell scripts and the steps by hand keep working. The installer is the easiest way on Windows.

**Can the browser version update itself?** No. Browsers may not start programs on your computer. Update with the installer, then press **Reload** on the extension.

**Is there a separate version for Vesktop, Equibop or the browser?** No. Every platform uses the same files and the same version number.

**Can this get my account banned?** Client mods such as Vencord and Equicord are against Discord's terms of service. Using one is your own decision.

**Why do I need a source folder?** Userplugins are built into Vencord or Equicord. The normal installers do not do that. Setup can create the folder for you.

**Discord has no client mod yet. Can I start with Setup?** Yes. Choose Vencord or Equicord there, and Setup does the rest. See [First setup](#first-setup).

## Good to know

- **Your messages stay with you.** The plugin only contacts Discord for messages and media, and GitHub for updates. See [Privacy](#privacy).
- **Themes.** Colors come from your Discord theme, including custom themes.
- **Discord changes.** The plugin settings show whether the plugin still works with your Discord version.
- **Unofficial.** This plugin is not affiliated with Vencord, Equicord or Discord.

### Known limits

- Discord Phoenix is not supported yet.
- The installer and the scripts are for Windows. On other systems, install and update by hand. Linux and macOS are untested.
- The installer is not code-signed yet, so SmartScreen can warn.
- The translations were not checked by native speakers of every language. Corrections are welcome. The private copies of Node.js and Git are for 64-bit Windows and were not tested on ARM.
- Setup and the scripts keep each other from changing the same folder at the same time. They cannot stop other programs, for example your own `git` or `pnpm`, from doing so. Changes they notice are never overwritten.
- If the drive itself fails or loses data that Windows reported as written, a change may not be restorable. Setup says so then.
- After a failed first setup, downloaded packages can stay in the caches of npm and pnpm (`npm config get cache`, `pnpm store path`). Other projects can use them too, so Setup does not delete them.
- The updater inside Vencord and Equicord needs Git on your computer. If you only have the private copy, use **Update** in Setup to get a newer Vencord or Equicord.
- PDF, images and the installer buttons need a desktop app: Discord, Vesktop or Equibop.
- Exports have limits for pictures, browsers and memory, see [Export limits](#export-limits).
- **State of testing:** The project owner tried the installer and the setup in the browser in practice, and both worked. The checks on GitHub cover the installer, the scripts and the exports with made-up data. PDF and images are drawn there in a real Electron. Not tried: Firefox, Brave, Opera, Vivaldi, the userscript, Linux and macOS. Other computers, settings, app versions and later updates can behave differently.
- In Vesktop, Equibop and the browser, selecting, copying and exporting real messages has only been tested automatically.
- Setup and the scripts cannot change browsers. You load the extension yourself, once, and reload it after an update. Setup cannot see whether you did, it only knows what you confirm.
- Browsers do not let other programs open their extensions page, so Setup lets you copy its address.
- Discord does not say who wrote a forwarded message, so exports cannot show that person.
- Discord's file links expire. Use **Download images, videos and files** to keep the files.

<details>
<summary><b>Before and after: version 5.5.1 and 6.0.0</b></summary>

Version 5.5.1 on the left, version 6.0.0 on the right. The pictures show both versions in a recreated chat with made-up people.

**Selecting messages**

![Selecting messages in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/1-select.png)

**Custom themes**

![Selection colors with a red theme in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/2-theme.png)

**Copying**

![Copy preview in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/3-copy.png)

**HTML export**

![HTML export in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/4-export.png)

</details>

## What is in this repository

Everything is open source and in this one repository: the plugin, the installer and the scripts. They are kept apart, and only the plugin package is ever installed.

| Part | Where | What it is |
| --- | --- | --- |
| Plugin source | `index.tsx`, `native.ts`, `styles.css`, `src/` | The plugin itself |
| Plugin package | `MultiMessageCopy.zip` in each release | Exactly the plugin files, listed with their SHA-256 in `package-manifest.json`. This is what all installation methods install. |
| Installer source | [installer/](installer/) | The Rust source of the installer, with its design, build settings, `Cargo.toml`, `Cargo.lock` and tests |
| Installer | `MultiMessageCopy-Setup.exe` in each release | Built from `installer/`. It is kept in `%LOCALAPPDATA%\MultiMessageCopy\Setup`, never in a plugin folder. |
| Scripts | `setup.ps1`, `update.ps1`, `uninstall.ps1` | The PowerShell alternative to the installer |
| Privacy documents | `privacy/`, [PRIVACY.md](PRIVACY.md), [docs/privacy](docs/privacy) | One source for the plugin, the installer and these pages |
| Development | `scripts/`, `tests/`, `docs/` | Tools, tests and pictures. Never installed. |

Which files belong to the plugin is decided in one place, the package rules in [scripts/definitions.json](scripts/definitions.json). The release build, the installer, the scripts, the updater in the plugin and the development copies all use these rules. A file that is not a plugin file, such as a new folder, a test or a note, never gets into the package, and the release build stops if the package contains anything else. The installer and the scripts refuse a release that contains a file that is not in its manifest.

### Build the installer yourself

You need Windows, the [Rust toolchain](https://www.rust-lang.org/tools/install) 1.88 or newer with the MSVC target (`stable-x86_64-pc-windows-msvc`) and the Visual Studio C++ build tools. Then:

```powershell
cd installer
cargo build --release --locked
```

The result is `installer\target\release\MultiMessageCopy-Setup.exe`. `--locked` uses exactly the dependency versions in `Cargo.lock`. Your file will work the same, but it will usually not have the same checksum as the released one, because the Windows linker writes the build time and the paths of your machine into the program. The plugin package `MultiMessageCopy.zip` is built reproducibly: `node scripts/build-release.mjs` gives the same file for the same source.

## Contributing

Found a bug? Please open an [issue](https://github.com/tsx-awtns/MultiMessageCopy/issues). Want to improve something? Open a pull request. [CONTRIBUTING.md](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CONTRIBUTING.md) explains how to set up Vencord or Equicord for development, how the plugin is built and which tests to run.

## License

MultiMessageCopy is open source under the **Apache License 2.0** (see [LICENSE](LICENSE) and [NOTICE](NOTICE)).

**You may**
- use it for free
- change and extend the code
- share your modified version

**You must**
- include `LICENSE` and `NOTICE` and keep the copyright notices
- mark the files you changed
- say that your version is based on [MultiMessageCopy](https://github.com/tsx-awtns/MultiMessageCopy) by Eiris

**You may not**
- publish a modified version under the name "MultiMessageCopy" or make it look like the original
- claim the project as your own work

The software comes without any warranty. The license text has the exact rules.

## Author

MultiMessageCopy is developed by **Eiris**.
