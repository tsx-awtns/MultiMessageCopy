# MultiMessageCopy 6

A Vencord userplugin for selecting, copying and exporting many Discord messages, or saving them as an image.

## Before and after

Version 5.5.1 on the left, version 6.0.0 on the right. The pictures show both versions in a recreated chat with made-up people.

**Selecting messages**

![Selecting messages in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/1-select.png)

**Custom themes**

![Selection colors with a red theme in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/2-theme.png)

**Copying**

![Copy preview in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/3-copy.png)

**HTML export**

![HTML export in 5.5.1 and 6.0.0](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/4-export.png)

## Select messages

1. Open a message's context menu and choose **Select Messages**, or use the button in the message hover bar.
2. Hold **Shift** and click any other message. Everything between the two is selected, upwards or downwards.
3. Press **Copy**, **Image** or **Export** in the bar at the top of the chat.

| Action | Mouse or key |
| --- | --- |
| Select or deselect one message | Click |
| Select everything between two messages | Shift+click |
| Select loaded messages of one person | Alt+click |
| Select the newest messages up to your limit | Ctrl+A |
| Invert, clear | Ctrl+I, Ctrl+D |
| Copy, export | Ctrl+C, Ctrl+E |
| Save as image | Ctrl+P |
| Scroll while choosing a range | Shift+mouse wheel |
| Leave selection mode | Esc |

The **Select All limit** is in the plugin settings (1 to 5000, default 100). A message can never be selected twice, and copying the same text again within 10 seconds is ignored. Both the limit and the copy protection can be changed.

## Copy formats

Plain, Discord, WhatsApp, Markdown, Compact, JSON and a custom template. The preview lets you switch the format, turn parts on or off and save the text as a file.

## Save as image

Press **Image** to turn up to 25 selected messages into one PNG. It uses your Discord theme colors, or a light or dark look. You see the picture first and can copy or save it. This needs the Discord desktop app.

Longer chats, or a few very tall messages, do not stay readable in one picture. For them you get **Save images** instead of copying. It saves a ZIP with:

- `images/`: several PNG files with hash names. A message is never split between two images.
- `index.json`: shows which image holds what. It lists the days, the people and every image with its time from and to, and every message with time, author, text, file names and its position in the image. Search the file for a word, a name or a date to find the right image.

## Hide names

This is optional and off by default. Turn it on with the crossed-out person in the selection bar, or with **Hide names** in the copy, image and export windows.

- People become Person A, Person B and so on, also in replies, mentions and text.
- Avatars, IDs, file names, channel names and Discord links are removed.
- You can enter more words to hide.

Names with one or two letters, pet names, photos, voices, times and other details can still show who someone is. Always check the result before you share it.

## Languages

The plugin uses the language of Discord. It supports all 32 languages that Discord offers, plus Kurdish (Kurmanji). You can also choose a language in the plugin settings, which is how you get Kurdish.

Column and field names in Excel, CSV, SQL, JSON and XML stay in English, so other programs can rely on them.

## Export

Open the context menu of a DM or Group DM and choose **Export Chat**. In any channel you can export the messages you selected.

| Format | Good for |
| --- | --- |
| HTML | Reading, with search, filters, light and dark mode |
| PDF | Printing and archiving (desktop app only) |
| Word (DOCX) | Editing |
| Excel (XLSX), CSV | Tables |
| SQL | SQLite, PostgreSQL, MySQL and MariaDB |
| JSON, JSON Lines, XML | Further processing |
| Markdown, Text | Notes |

Exports contain replies, forwards, stickers, attachments, embeds, reactions, polls, edits, pins and system messages. You can limit the time range and the number of messages. Choose **New since** to load only messages sent after your last complete export of that chat. Changes to older messages are not included. Your device remembers this point, nothing is sent anywhere.

Several formats are created from one download and saved as a ZIP file. If loading fails or you stop early, you can keep what was loaded, and the export is marked as partial.

Discord's file links expire. Turn on **Download images, videos and files** to keep the media itself.

Discord does not say who wrote a forwarded message, so exports cannot show that person.

## Updates

The plugin settings have **Check now** and **Update now**. The updater opens a visible PowerShell window on Windows. It only starts when GitHub has a newer version, so it never installs an older one.

The scripts and the update check ask GitHub for the newest commit and download exactly that one, so a cached old version is never installed.

[CHANGELOG.md](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CHANGELOG.md) lists what changed in each version.

## Compatibility

Colors come from your Discord theme, including custom themes. All access to Discord internals is in `src/platform.ts`.

Vencord is made for Discord's current client. This plugin needs Vencord, so it cannot run in Discord's new "Phoenix" client unless Vencord supports it.

## Changes for existing users

- JSON exports use a new structure (`exportVersion: 2`).
- Export Chat is now on by default for new installations.
- Four old export settings were replaced by the speed setting.

## Installation

You need a Vencord source folder, [Git](https://git-scm.com), [Node.js](https://nodejs.org) and pnpm.

Windows:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/setup.ps1 -OutFile "$env:TEMP\mmc-setup.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-setup.ps1"
```

Other systems, from your Vencord folder:

```bash
git clone https://github.com/tsx-awtns/MultiMessageCopy src/userplugins/MultiMessageCopy
pnpm build
```

Restart Discord and enable **MultiMessageCopy** in the Vencord plugin settings.

## Update or uninstall with a script

Windows, update:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/update.ps1 -OutFile "$env:TEMP\mmc-update.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-update.ps1"
```

Windows, uninstall:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/uninstall.ps1 -OutFile "$env:TEMP\mmc-uninstall.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-uninstall.ps1"
```

Other systems: run `git pull` in the plugin folder, or delete it, then run `pnpm build`.

This is an unofficial plugin. It is not affiliated with Vencord or Discord.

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

## Contributing

Do you want your improvement in the original project? Open a **pull request** in [tsx-awtns/MultiMessageCopy](https://github.com/tsx-awtns/MultiMessageCopy). [CONTRIBUTING.md](CONTRIBUTING.md) explains how.

Found a bug? Please open an [issue](https://github.com/tsx-awtns/MultiMessageCopy/issues).

## Author

MultiMessageCopy is developed by **Eiris**.
