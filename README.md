# MultiMessageCopy

A Vencord userplugin to select many Discord messages at once, then copy them, save them as images or export whole chats.

![Six selected messages with the selection bar at the top of the chat](https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/docs/images/5-selection.png)

- **Select** a whole range with one Shift+click
- **Copy** in seven formats, with a preview
- **Save as image**, in your Discord theme colors
- **Export** to HTML, PDF, Word, Excel, SQL, JSON and more
- **Hide names** before you share something
- **33 languages**, the plugin follows Discord by default

[Install](#installation) · [Select](#select-messages) · [Copy](#copy) · [Images](#save-as-image) · [Export](#export) · [Hide names](#hide-names) · [Updates](#updates) · [Changelog](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CHANGELOG.md)

## Installation

You need a Vencord source folder, [Git](https://git-scm.com), [Node.js](https://nodejs.org) and pnpm. A normal Vencord installation cannot load userplugins.

**Windows.** The script asks for your Vencord folder. If you do not have one, it can download Vencord for you.

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/setup.ps1 -OutFile "$env:TEMP\mmc-setup.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-setup.ps1"
```

**Other systems**, from your Vencord folder:

```bash
git clone https://github.com/tsx-awtns/MultiMessageCopy src/userplugins/MultiMessageCopy
pnpm build
```

If Discord does not use this Vencord folder yet, also run `pnpm inject` there. Then restart Discord and enable **MultiMessageCopy** in the Vencord plugin settings.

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

The plugin tells you when a new version is available. On Windows, **Update now** opens a PowerShell window that backs up the plugin, replaces its files and builds Vencord again. If something fails, your previous version comes back. Restart Discord afterwards. You can also use **Check for updates** in the plugin settings.

To update by hand on Windows:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/update.ps1 -OutFile "$env:TEMP\mmc-update.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-update.ps1"
```

On other systems, run `git pull` in the plugin folder and then `pnpm build` in the Vencord folder.

**Coming from version 5?** JSON exports use a new structure (`exportVersion: 2`), and one speed setting replaces four old export settings.

## Uninstall

Windows:

```powershell
iwr -UseB https://raw.githubusercontent.com/tsx-awtns/MultiMessageCopy/main/uninstall.ps1 -OutFile "$env:TEMP\mmc-uninstall.ps1"
powershell -ExecutionPolicy Bypass -File "$env:TEMP\mmc-uninstall.ps1"
```

On other systems, delete the plugin folder and run `pnpm build` in the Vencord folder.

## Good to know

- **Your messages stay with you.** The plugin only contacts Discord for messages and media, and GitHub for updates.
- **Themes.** Colors come from your Discord theme, including custom themes.
- **Discord changes.** The plugin settings show whether the plugin still works with your Discord version. It needs Vencord, so it cannot run in clients that Vencord does not support.
- **Unofficial.** This plugin is not affiliated with Vencord or Discord.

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

Found a bug? Please open an [issue](https://github.com/tsx-awtns/MultiMessageCopy/issues). Want to improve something? Open a pull request. [CONTRIBUTING.md](https://github.com/tsx-awtns/MultiMessageCopy/blob/main/CONTRIBUTING.md) explains how.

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
