# MultiMessageCopy: Privacy Policy

Version 1.7 · 2026-12-25

[Български](docs/privacy/bg.md) · [Čeština](docs/privacy/cs.md) · [Dansk](docs/privacy/da.md) · [Deutsch](docs/privacy/de.md) · [Ελληνικά](docs/privacy/el.md) · [English, UK](docs/privacy/en-GB.md) · [Español, LATAM](docs/privacy/es-419.md) · [Español](docs/privacy/es-ES.md) · [Suomi](docs/privacy/fi.md) · [Français](docs/privacy/fr.md) · [हिन्दी](docs/privacy/hi.md) · [Hrvatski](docs/privacy/hr.md) · [Magyar](docs/privacy/hu.md) · [Bahasa Indonesia](docs/privacy/id.md) · [Italiano](docs/privacy/it.md) · [日本語](docs/privacy/ja.md) · [한국어](docs/privacy/ko.md) · [Kurdî (Kurmancî)](docs/privacy/ku.md) · [Lietuviškai](docs/privacy/lt.md) · [Nederlands](docs/privacy/nl.md) · [Norsk](docs/privacy/no.md) · [Polski](docs/privacy/pl.md) · [Português do Brasil](docs/privacy/pt-BR.md) · [Română](docs/privacy/ro.md) · [Русский](docs/privacy/ru.md) · [Svenska](docs/privacy/sv-SE.md) · [ไทย](docs/privacy/th.md) · [Türkçe](docs/privacy/tr.md) · [Українська](docs/privacy/uk.md) · [Tiếng Việt](docs/privacy/vi.md) · [简体中文](docs/privacy/zh-CN.md) · [繁體中文](docs/privacy/zh-TW.md)

This document explains which data MultiMessageCopy works with, where that data goes and how you delete it. It describes what the published source code does.

## What this document covers

MultiMessageCopy is an open source project published by Eiris on GitHub. It has two parts: the plugin, which runs inside Discord, Vesktop, Equibop or your browser, and the installer for Windows with its PowerShell scripts.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git and the npm registry belong to others. They process data under their own rules, and this document does not speak for them.

MultiMessageCopy has no server and no account of its own. It contains no advertising, no analytics and no tracking, and it does not send your messages or settings to the project.

## What the plugin reads in Discord

The plugin only works with messages your Discord account can already see. It reads them when you select, copy, save as an image or export, or when you open one of these windows. That can include:

- the text of messages, their time, edits, replies, forwarded messages, pins and links
- names, display names, server nicknames, user IDs and avatars of the people in the chat
- names and IDs of the chat or channel, the server and mentioned roles
- attachments, images, videos, stickers, emoji and link previews
- reactions with their counts, and polls with their answers and vote counts. The plugin does not read who reacted or voted.
- your own user ID, to mark your messages in an export

Older messages are loaded through the Discord app with your normal Discord login. The plugin does not read or store your password or your login token.

The purpose is always the function you started. Selected messages stay in memory until you leave the selection, close the window or end the app.

## What is stored on your device

- Plugin settings: your choices, for example format, colors, language and whether names are hidden. The client mod, Vencord or Equicord, saves them together with its other settings. The words you enter to hide are not saved.
- Last export: for each chat you exported completely, the channel ID, the ID of the newest message and the time. This makes "New since" possible. No message text is saved there.
- Clipboard: what you copy goes into the clipboard of your system. Windows can keep a clipboard history or sync it if you turned that on.
- Exported files: they are saved where you choose. MultiMessageCopy keeps no list of them and never deletes them.
- Temporary files on the desktop: every export is first written into a folder whose name starts with mmc-work-export. It can contain the messages, media and finished files of this export in readable form. It is removed when you close the finished export, when you cancel and when the export fails. After a crash, the next export removes it. Deleted data can stay on a drive until it is overwritten. The older PowerShell updater uses a folder that starts with mmc-update.

## When data leaves your device

Not everything is local. These connections exist:

- Discord (discord.com): loading older messages for Select all and for exports. Discord sees which channel is requested, as when you scroll up in a chat.
- Discord media servers (cdn.discordapp.com, media.discordapp.net and similar): downloading files if you turn on the media download, and pictures for PDF and image creation.
- GitHub (github.com, api.github.com, raw.githubusercontent.com and its download servers): the update check when the app starts, if it is turned on, and always when you open the plugin settings or search for updates. Updates and the installer are downloaded from there too.

Every server you connect to sees your IP address, the time and technical details such as the name of the program. MultiMessageCopy adds no names, no message content and no identifier of its own to requests to GitHub. GitHub shows the project how often a file was downloaded, but not by whom.

An exported HTML file can contact Discord too: if you did not download the media, your browser loads pictures from Discord's servers when somebody opens the file. PDF, Word and Excel files, and exports with downloaded media, contain their pictures or only links.

## Messages of other people

An export or a copy usually contains personal data of other people. You decide what you save, where you keep it and whom you give it to, and you are responsible for that. Depending on where you live and what you use it for, data protection law, copyright, confidentiality and the terms of Discord can apply.

- Export only what you need, and delete it when you no longer need it.
- Ask the people concerned before you pass on or publish their messages.
- Exports are not protected by a password. HTML files are encrypted so that changes are noticed, but the key is in the file. Anybody who has a file can read it.

## Hiding names

Hide names replaces known names, IDs, avatars, Discord links and file names, and the words you add. It works on your device, before anything is copied or saved.

It is a help, not a guarantee of anonymity. Nicknames nobody told the plugin about, very short names, writing style, times, pictures, other links and the content itself can still show who somebody is. Always check the result before you share it.

## Installer and updates

The installer and the scripts do not read Discord messages. They look for Discord, Vesktop, Equibop, browsers, source folders and build tools on your computer: in known folders, running programs and the list of installed programs in Windows. The result stays on your computer.

- GitHub: the newest version of MultiMessageCopy and its files, the source code of Vencord or Equicord, also when you let the installer fetch their newest version, and the program with which these projects connect Discord to their build.
- npm registry (registry.npmjs.org): pnpm and the packages Vencord or Equicord need for their build. The build itself can load further files these projects ask for.
- nodejs.org and GitHub: private copies of Node.js and Git, only if they are missing or do not fit and only after you agreed.
- GitHub and nodejs.org: the newest versions of Vencord, Equicord, Vesktop, Equibop, Git and Node.js, when the installer starts, when you search again or add a folder, and after it has finished a task, for example after a successful update. It only looks up what it found on this computer.

The installer keeps its data in the folder MultiMessageCopy in %APPDATA% and %LOCALAPPDATA%:

- the source folders, targets and versions it installed, and your installer settings
- the browser you confirmed in the browser setup, with a checksum of that build. The installer does not read any browser data
- logs with the steps, folder paths and the output of the build tools. Folder paths can contain your Windows user name. Logs older than 30 days are deleted the next time the installer runs.
- backups of the plugin folder, and of the settings file in which Vesktop or Equibop keep the chosen folder. By default the newest 10 plugin backups of each installation are kept.
- copies of the files you changed yourself in a Vencord or Equicord folder, made before an update of that folder. By default the newest 10 copies of each folder are kept.
- a record of each change: the folder, the commits, and the names and checksums of the files it changes. Together with a copy of the previous build it is used to undo an interrupted change. The copy of the build is deleted when the change is complete or undone. Of finished changes, by default the newest 20 records are kept.
- diagnostic reports, only if you save one. User names, folder paths, addresses and the names of files you changed are left out. A diagnosis asks GitHub for the newest version and sends nothing else.
- a copy of the installer, so the plugin can start it, and the private build tools

Logs and backups contain no Discord messages, and nothing of this is uploaded.

## Desktop and browser

On the desktop, media downloads, PDF, images and the installer use a helper that runs outside the Discord page. It only accepts Discord's media servers and GitHub as addresses.

In the browser there is no such helper. Settings and the last export are kept in the browser storage of discord.com or by the extension, files are saved as normal downloads, and PDF, image creation and the installer are not available. Clearing the browser data for discord.com deletes this storage.

## How long data stays and how to delete it

- Privacy & Data in the plugin settings shows what is stored. There you can delete the last exports, logs, backups and temporary files.
- Privacy & data in the installer does the same for logs, backups, temporary files and private build tools.
- Change records and diagnostic reports can also be deleted in the installer. Records and backups of an unfinished change stay until you decide about it.
- Exported files, the clipboard and downloads stay until you delete them.
- Uninstalling removes the plugin folder and builds the client mod without it. Plugin settings, the last exports, installer data and the source folder stay, so that you can go back. You can delete %APPDATA%\MultiMessageCopy and %LOCALAPPDATA%\MultiMessageCopy afterwards.
- If you turned on a cloud sync in Vencord or Equicord, plugin settings can be part of it. You control that in the client mod.

## Questions and changes

The project does not receive your messages, settings or exports, so it cannot look them up, correct or delete them for you. For data held by Discord, GitHub or others, please contact them.

Questions about MultiMessageCopy can be asked on the issue page of the project on GitHub. That page is public, so do not post private data or messages there.

This document is part of the plugin and changes with it. The version and date are shown at the top, and earlier versions can be read in the history of the repository.

---

This file is generated from `privacy/en.json`. The same text is part of the plugin and the installer and can be read there without internet.
