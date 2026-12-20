# MultiMessageCopy

[![Latest release](https://img.shields.io/github/v/release/tsx-awtns/MultiMessageCopy?label=latest%20release)](https://github.com/tsx-awtns/MultiMessageCopy/releases/latest)
![Vencord Classic: supported](https://img.shields.io/badge/Vencord_Classic-supported-3ba55d)
![Equicord Classic: supported](https://img.shields.io/badge/Equicord_Classic-supported-3ba55d)
![Discord Phoenix: not supported](https://img.shields.io/badge/Discord_Phoenix-not_supported-d83c3e)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache_2.0-blue)](LICENSE)

A plugin for **Vencord** and **Equicord** to select many Discord messages at once, then copy them, save them as images or export whole chats.

![Six selected messages with the selection bar at the top of the chat](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/5-selection.png)

- **Select** a whole range with one Shift+click
- **Copy** in seven formats, with a preview
- **Save as image**, in your Discord theme colors
- **Export** to HTML, PDF, Word, Excel, SQL, JSON and more
- **Hide names** before you share something
- **33 languages**, the plugin follows Discord by default

[Platforms](#supported-platforms) · [Install](#installation) · [Select](#select-messages) · [Copy](#copy) · [Images](#save-as-image) · [Export](#export) · [Hide names](#hide-names) · [Updates](#updates) · [Help](#troubleshooting) · [FAQ](#faq) · [Changelog](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CHANGELOG.md)

## Supported platforms

| Platform | Status |
| --- | --- |
| Vencord Classic | Supported |
| Equicord Classic | Supported |
| Discord Phoenix | **Not supported** |

Classic means the normal Discord desktop app. Discord Phoenix is Discord's new app with a different structure. The plugin does not run there, and the scripts never change it.

Equicord is based on Vencord, so earlier versions could already run there. From version 6.2.0 on, MultiMessageCopy is maintained and tested for both, and the setup and updater scripts support both directly.

The plugin, its settings and its functions are the same on Vencord and Equicord. It finds out by itself which one is running and shows it in the plugin settings. PDF, images and **Update now** need the desktop app.

> **Note on version 6.2.0:** For personal reasons, not every test could be done before this release. The [changelog](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CHANGELOG.md) lists what was not tried. If you find a problem, please [open an issue](https://github.com/tsx-awtns/MultiMessageCopy/issues/new). It will be fixed as quickly as possible.

## Installation

### What you need

- [Git](https://git-scm.com)
- [Node.js](https://nodejs.org) 22 or newer
- pnpm: `npm install -g pnpm`
- a Vencord or Equicord **source folder**. A normal installation cannot load userplugins. The steps below create one if you do not have it.

Do not use an administrator window for any of the commands.

### Windows: with the script

The script finds your Vencord or Equicord folder and asks if there are several. If you have none, it can download either for you.

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/setup.ps1 -OutFile "$env:TEMP\mmc-setup.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-setup.ps1"
```

It downloads the newest release, checks it, builds your Vencord or Equicord and asks before it changes Discord. Then restart Discord and enable **MultiMessageCopy** in the plugin settings.

### By hand: Vencord

```bash
git clone https://github.com/Vendicated/Vencord
cd Vencord
pnpm install --frozen-lockfile
git clone https://github.com/tsx-awtns/MultiMessageCopy src/userplugins/MultiMessageCopy
pnpm build
```

### By hand: Equicord

```bash
git clone https://github.com/Equicord/Equicord
cd Equicord
pnpm install --frozen-lockfile
git clone https://github.com/tsx-awtns/MultiMessageCopy src/userplugins/MultiMessageCopy
pnpm build
```

Skip the first three lines if you already have the source folder.

### Connect Discord

Only needed if Discord does not use this folder yet. On Windows, name the folder of the classic Discord app, so nothing else is changed. Run this in PowerShell, in the Vencord or Equicord folder:

```powershell
node scripts/runInstaller.mjs -- --install --location "$env:LOCALAPPDATA\Discord"
```

On other systems, run `pnpm inject` and choose the classic Discord app.

Use either Vencord or Equicord for one Discord, not both. Then restart Discord and enable **MultiMessageCopy** in the plugin settings.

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

Press **Image** to turn your selection into a PNG. It uses your Discord theme colors, or a light or dark look. This needs the Discord desktop app.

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
| PDF | Printing and archiving (desktop app only) |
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

## Hide names

This is optional and off by default. Turn it on with the crossed-out person in the selection bar, or with **Hide names** in the copy, image and export windows.

- People become Person A, Person B and so on, also in replies, mentions and text.
- Avatars, IDs, file names, channel names and Discord links are removed.
- You can enter more words to hide.

Names with one or two letters, pet names, photos, voices, times and other details can still show who someone is. Always check the result before you share it.

## Languages

The plugin uses the language of Discord and supports all 32 languages that Discord offers. Kurdish (Kurmanji) is also included. Discord does not have it, so choose it in the plugin settings.

Column and field names in Excel, CSV, SQL, JSON and XML stay in English, so other programs can rely on them.

## Updates

The plugin tells you when a new release is available. You can also use **Check for updates** in the plugin settings.

### Windows

**Update now** opens a PowerShell window and updates the Vencord or Equicord folder that Discord is using. You can also start it yourself:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/update.ps1 -OutFile "$env:TEMP\mmc-update.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-update.ps1"
```

| Option | What it does |
| --- | --- |
| `-Path "C:\path\to\folder"` | Updates this Vencord or Equicord folder |
| `-CheckOnly` | Shows the platform, your version and the newest version, changes nothing |

What the updater does:

1. It finds your Vencord and Equicord folders. If there are several, you choose one.
2. It compares your version with the newest official release.
3. It checks Git, Node.js and the pnpm version your folder needs. If your pnpm does not fit, the right one is used for this run only.
4. It downloads the release and compares its SHA-256 checksum with the one on GitHub.
5. It backs up the plugin and the current build, then replaces the plugin files.
6. It installs the dependencies, builds, and checks the result.
7. It offers to connect and restart Discord, if that is needed.

### What keeps you safe

- **Nothing half done.** If a download, a checksum or your pnpm is wrong, the updater stops before it changes anything. If a later step fails, your previous plugin and build come back, and the window says so.
- **Backups.** Every update keeps a copy in `%APPDATA%\MultiMessageCopy\backups`.
- **Your yes comes first.** Discord itself is only changed if it does not load this folder yet, and only after you agree.
- **No Phoenix.** If Discord runs as Phoenix, nothing is injected.
- **Your own work.** A plugin folder that is a Git repository is never replaced.

### Other systems, or a Git folder

```bash
cd src/userplugins/MultiMessageCopy
git pull
cd ../../..
pnpm build
```

Restart Discord afterwards.

**Coming from version 5?** JSON exports use a new structure (`exportVersion: 2`), and one speed setting replaces four old export settings.

## Uninstall

Windows:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/uninstall.ps1 -OutFile "$env:TEMP\mmc-uninstall.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-uninstall.ps1"
```

The script only deletes the plugin folder and keeps a backup. On other systems, delete the plugin folder and run `pnpm build` in the Vencord or Equicord folder.

## Troubleshooting

| Problem | What helps |
| --- | --- |
| The plugin is not in the list | Build again, restart Discord completely, and check that the files are in `src/userplugins/MultiMessageCopy`. |
| Discord starts without Vencord or Equicord | This can happen after a Discord update. Follow [Connect Discord](#connect-discord) again. |
| `pnpm build` complains about the pnpm version | Install the version that the message names, for example `npm install -g pnpm@12`. The updater does not need this. |
| "The plugin folder is a Git repository" | You installed it with `git clone`. Use `git pull` and `pnpm build`. |
| "This is not a Vencord or Equicord source folder" | Choose the folder that contains `package.json` and `src`, not the plugin folder and not `dist`. |
| "GitHub did not answer" | Check your connection. GitHub limits how often you can ask, so try again in an hour. |
| The update failed | Read the red line. Your previous version is back unless the window says something else. The backup is in `%APPDATA%\MultiMessageCopy\backups`. |
| "Some functions do not work with this Discord version" | Update Vencord or Equicord first, then the plugin. |

Still stuck? Open an [issue](https://github.com/tsx-awtns/MultiMessageCopy/issues) with the platform and version from the plugin settings and the message you see. Remove private messages and names from screenshots.

## FAQ

**Is there a separate version for Equicord?** No. Vencord and Equicord use the same files.

**I already use an older version on Equicord. Do I have to change anything?** No. Your settings stay. The updater of version 6.2.0 and later also finds your Equicord folder.

**Can I switch from Vencord to Equicord?** Yes. Install the plugin in the Equicord folder. Vencord and Equicord store plugin settings in different places, so your settings do not move on their own.

**Does it work in Discord Phoenix?** No, not at the moment.

**Does it work in a browser, Vesktop or Equibop?** The plugin is made for and tested with the classic Discord desktop app. In a browser, PDF, images and **Update now** are not available.

**Can this get my account banned?** Client mods such as Vencord and Equicord are against Discord's terms of service. Using one is your own decision.

**Why do I need a source folder?** Userplugins are built into Vencord or Equicord. The normal installers do not do that.

## Good to know

- **Your messages stay with you.** The plugin only contacts Discord for messages and media, and GitHub for updates.
- **Themes.** Colors come from your Discord theme, including custom themes.
- **Discord changes.** The plugin settings show whether the plugin still works with your Discord version.
- **Unofficial.** This plugin is not affiliated with Vencord, Equicord or Discord.

### Known limits

- Discord Phoenix is not supported.
- The scripts are for Windows. On other systems, install and update by hand.
- PDF, images and **Update now** need the desktop app.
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
