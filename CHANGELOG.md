# Changelog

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
