// Nexus Realm
// File: privacy/documents.ts
// Purpose: The privacy policy, generated from privacy/*.json by scripts/build-privacy.mjs.

export type PolicyBlock = { p: string; ul?: undefined; } | { ul: string[]; p?: undefined; };

export interface Policy {
    basedOn: string;
    title: string;
    intro: string;
    sections: { id: string; title: string; blocks: PolicyBlock[]; }[];
}

export const POLICY_VERSION = "1.0";
export const POLICY_DATE = "2026-12-22";
export const POLICY_ORIGINAL = "en";

export const POLICIES: Record<string, Policy> = {
    "en": {
        "basedOn": "1.0",
        "title": "Privacy Policy",
        "intro": "This document explains which data MultiMessageCopy works with, where that data goes and how you delete it. It describes what the published source code does.",
        "sections": [
            {
                "id": "scope",
                "title": "What this document covers",
                "blocks": [
                    {
                        "p": "MultiMessageCopy is an open source project published by Eiris on GitHub. It has two parts: the plugin, which runs inside Discord, Vesktop, Equibop or your browser, and the installer for Windows with its PowerShell scripts."
                    },
                    {
                        "p": "Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git and the npm registry belong to others. They process data under their own rules, and this document does not speak for them."
                    },
                    {
                        "p": "MultiMessageCopy has no server and no account of its own. It contains no advertising, no analytics and no tracking, and it does not send your messages or settings to the project."
                    }
                ]
            },
            {
                "id": "discord",
                "title": "What the plugin reads in Discord",
                "blocks": [
                    {
                        "p": "The plugin only works with messages your Discord account can already see. It reads them when you select, copy, save as an image or export, or when you open one of these windows. That can include:"
                    },
                    {
                        "ul": [
                            "the text of messages, their time, edits, replies, forwarded messages, pins and links",
                            "names, display names, server nicknames, user IDs and avatars of the people in the chat",
                            "names and IDs of the chat or channel, the server and mentioned roles",
                            "attachments, images, videos, stickers, emoji and link previews",
                            "reactions with their counts, and polls with their answers and vote counts. The plugin does not read who reacted or voted.",
                            "your own user ID, to mark your messages in an export"
                        ]
                    },
                    {
                        "p": "Older messages are loaded through the Discord app with your normal Discord login. The plugin does not read or store your password or your login token."
                    },
                    {
                        "p": "The purpose is always the function you started. Selected messages stay in memory until you leave the selection, close the window or end the app."
                    }
                ]
            },
            {
                "id": "local",
                "title": "What is stored on your device",
                "blocks": [
                    {
                        "ul": [
                            "Plugin settings: your choices, for example format, colors, language and whether names are hidden. The client mod, Vencord or Equicord, saves them together with its other settings. The words you enter to hide are not saved.",
                            "Last export: for each chat you exported completely, the channel ID, the ID of the newest message and the time. This makes \"New since\" possible. No message text is saved there.",
                            "Clipboard: what you copy goes into the clipboard of your system. Windows can keep a clipboard history or sync it if you turned that on.",
                            "Exported files: they are saved where you choose. MultiMessageCopy keeps no list of them and never deletes them.",
                            "Temporary files on the desktop: PDF and image creation writes one page into a folder whose name starts with mmc-page and removes it afterwards. The older PowerShell updater uses a folder that starts with mmc-update."
                        ]
                    }
                ]
            },
            {
                "id": "network",
                "title": "When data leaves your device",
                "blocks": [
                    {
                        "p": "Not everything is local. These connections exist:"
                    },
                    {
                        "ul": [
                            "Discord (discord.com): loading older messages for Select all and for exports. Discord sees which channel is requested, as when you scroll up in a chat.",
                            "Discord media servers (cdn.discordapp.com, media.discordapp.net and similar): downloading files if you turn on the media download, and pictures for PDF and image creation.",
                            "GitHub (github.com, raw.githubusercontent.com and its download servers): the update check when the app starts, if it is turned on, and always when you open the plugin settings or search for updates. Updates and the installer are downloaded from there too."
                        ]
                    },
                    {
                        "p": "Every server you connect to sees your IP address, the time and technical details such as the name of the program. MultiMessageCopy adds no names, no message content and no identifier of its own to requests to GitHub. GitHub shows the project how often a file was downloaded, but not by whom."
                    },
                    {
                        "p": "An exported HTML file can contact Discord too: if you did not download the media, your browser loads pictures from Discord's servers when somebody opens the file. PDF, Word and Excel files, and exports with downloaded media, contain their pictures or only links."
                    }
                ]
            },
            {
                "id": "exports",
                "title": "Messages of other people",
                "blocks": [
                    {
                        "p": "An export or a copy usually contains personal data of other people. You decide what you save, where you keep it and whom you give it to, and you are responsible for that. Depending on where you live and what you use it for, data protection law, copyright, confidentiality and the terms of Discord can apply."
                    },
                    {
                        "ul": [
                            "Export only what you need, and delete it when you no longer need it.",
                            "Ask the people concerned before you pass on or publish their messages.",
                            "Exports are not protected by a password. HTML files are encrypted so that changes are noticed, but the key is in the file. Anybody who has a file can read it."
                        ]
                    }
                ]
            },
            {
                "id": "names",
                "title": "Hiding names",
                "blocks": [
                    {
                        "p": "Hide names replaces known names, IDs, avatars, Discord links and file names, and the words you add. It works on your device, before anything is copied or saved."
                    },
                    {
                        "p": "It is a help, not a guarantee of anonymity. Nicknames nobody told the plugin about, very short names, writing style, times, pictures, other links and the content itself can still show who somebody is. Always check the result before you share it."
                    }
                ]
            },
            {
                "id": "installer",
                "title": "Installer and updates",
                "blocks": [
                    {
                        "p": "The installer and the scripts do not read Discord messages. They look for Discord, Vesktop, Equibop, browsers, source folders and build tools on your computer: in known folders, running programs and the list of installed programs in Windows. The result stays on your computer."
                    },
                    {
                        "ul": [
                            "GitHub: the newest version of MultiMessageCopy and its files, the source code of Vencord or Equicord, also when you let the installer fetch their newest version, and the program with which these projects connect Discord to their build.",
                            "npm registry (registry.npmjs.org): pnpm and the packages Vencord or Equicord need for their build. The build itself can load further files these projects ask for.",
                            "nodejs.org and GitHub: private copies of Node.js and Git, only if they are missing or do not fit and only after you agreed."
                        ]
                    },
                    {
                        "p": "The installer keeps its data in the folder MultiMessageCopy in %APPDATA% and %LOCALAPPDATA%:"
                    },
                    {
                        "ul": [
                            "the source folders, targets and versions it installed, and your installer settings",
                            "logs with the steps, folder paths and the output of the build tools. Folder paths can contain your Windows user name. Logs older than 30 days are deleted the next time the installer runs.",
                            "backups of the plugin folder, and of the settings file in which Vesktop or Equibop keep the chosen folder. By default the newest 10 plugin backups of each installation are kept.",
                            "a copy of the installer, so the plugin can start it, and the private build tools"
                        ]
                    },
                    {
                        "p": "Logs and backups contain no Discord messages, and nothing of this is uploaded."
                    }
                ]
            },
            {
                "id": "platforms",
                "title": "Desktop and browser",
                "blocks": [
                    {
                        "p": "On the desktop, media downloads, PDF, images and the installer use a helper that runs outside the Discord page. It only accepts Discord's media servers and GitHub as addresses."
                    },
                    {
                        "p": "In the browser there is no such helper. Settings and the last export are kept in the browser storage of discord.com or by the extension, files are saved as normal downloads, and PDF, image creation and the installer are not available. Clearing the browser data for discord.com deletes this storage."
                    }
                ]
            },
            {
                "id": "delete",
                "title": "How long data stays and how to delete it",
                "blocks": [
                    {
                        "ul": [
                            "Privacy & Data in the plugin settings shows what is stored. There you can delete the last exports, logs, backups and temporary files.",
                            "Privacy & data in the installer does the same for logs, backups, temporary files and private build tools.",
                            "Exported files, the clipboard and downloads stay until you delete them.",
                            "Uninstalling removes the plugin folder and builds the client mod without it. Plugin settings, the last exports, installer data and the source folder stay, so that you can go back. You can delete %APPDATA%\\MultiMessageCopy and %LOCALAPPDATA%\\MultiMessageCopy afterwards.",
                            "If you turned on a cloud sync in Vencord or Equicord, plugin settings can be part of it. You control that in the client mod."
                        ]
                    }
                ]
            },
            {
                "id": "contact",
                "title": "Questions and changes",
                "blocks": [
                    {
                        "p": "The project does not receive your messages, settings or exports, so it cannot look them up, correct or delete them for you. For data held by Discord, GitHub or others, please contact them."
                    },
                    {
                        "p": "Questions about MultiMessageCopy can be asked on the issue page of the project on GitHub. That page is public, so do not post private data or messages there."
                    },
                    {
                        "p": "This document is part of the plugin and changes with it. The version and date are shown at the top, and earlier versions can be read in the history of the repository."
                    }
                ]
            }
        ]
    },
    "de": {
        "basedOn": "1.0",
        "title": "Datenschutzerklärung",
        "intro": "Dieses Dokument erklärt, mit welchen Daten MultiMessageCopy arbeitet, wohin sie gelangen und wie du sie löschst. Es beschreibt, was der veröffentlichte Quellcode tut.",
        "sections": [
            {
                "id": "scope",
                "title": "Wofür dieses Dokument gilt",
                "blocks": [
                    {
                        "p": "MultiMessageCopy ist ein quelloffenes Projekt, das Eiris auf GitHub veröffentlicht. Es besteht aus zwei Teilen: dem Plugin, das in Discord, Vesktop, Equibop oder deinem Browser läuft, und dem Installer für Windows mit seinen PowerShell-Skripten."
                    },
                    {
                        "p": "Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git und die npm-Registry gehören anderen. Sie verarbeiten Daten nach ihren eigenen Regeln, und dieses Dokument spricht nicht für sie."
                    },
                    {
                        "p": "MultiMessageCopy hat keinen eigenen Server und kein eigenes Konto. Es enthält keine Werbung, keine Analyse und kein Tracking, und es sendet deine Nachrichten oder Einstellungen nicht an das Projekt."
                    }
                ]
            },
            {
                "id": "discord",
                "title": "Was das Plugin in Discord liest",
                "blocks": [
                    {
                        "p": "Das Plugin arbeitet nur mit Nachrichten, die dein Discord-Konto ohnehin sehen kann. Es liest sie, wenn du auswählst, kopierst, als Bild speicherst oder exportierst oder eines dieser Fenster öffnest. Dazu können gehören:"
                    },
                    {
                        "ul": [
                            "der Text von Nachrichten, ihre Uhrzeit, Bearbeitungen, Antworten, weitergeleitete Nachrichten, angeheftete Nachrichten und Links",
                            "Namen, Anzeigenamen, Server-Nicknames, Benutzer-IDs und Profilbilder der Personen im Chat",
                            "Namen und IDs des Chats oder Kanals, des Servers und erwähnter Rollen",
                            "Anhänge, Bilder, Videos, Sticker, Emojis und Linkvorschauen",
                            "Reaktionen mit ihrer Anzahl sowie Umfragen mit Antworten und Stimmenzahl. Wer reagiert oder abgestimmt hat, liest das Plugin nicht.",
                            "deine eigene Benutzer-ID, um deine Nachrichten in einem Export zu kennzeichnen"
                        ]
                    },
                    {
                        "p": "Ältere Nachrichten werden über die Discord-App mit deiner normalen Discord-Anmeldung geladen. Dein Passwort und dein Anmelde-Token liest oder speichert das Plugin nicht."
                    },
                    {
                        "p": "Der Zweck ist immer die Funktion, die du gestartet hast. Ausgewählte Nachrichten bleiben im Arbeitsspeicher, bis du die Auswahl verlässt, das Fenster schließt oder die App beendest."
                    }
                ]
            },
            {
                "id": "local",
                "title": "Was auf deinem Gerät gespeichert wird",
                "blocks": [
                    {
                        "ul": [
                            "Plugin-Einstellungen: deine Auswahl, zum Beispiel Format, Farben, Sprache und ob Namen verborgen werden. Die Client-Mod, also Vencord oder Equicord, speichert sie zusammen mit ihren anderen Einstellungen. Wörter, die du zum Verbergen eingibst, werden nicht gespeichert.",
                            "Letzter Export: für jeden vollständig exportierten Chat die Kanal-ID, die ID der neuesten Nachricht und der Zeitpunkt. Das ermöglicht „Neu seit“. Nachrichtentexte werden dort nicht gespeichert.",
                            "Zwischenablage: Was du kopierst, landet in der Zwischenablage deines Systems. Windows kann einen Verlauf der Zwischenablage führen oder ihn synchronisieren, wenn du das eingeschaltet hast.",
                            "Exportierte Dateien: Sie werden dort gespeichert, wo du es festlegst. MultiMessageCopy führt keine Liste darüber und löscht sie nie.",
                            "Temporäre Dateien auf dem Desktop: Für PDF und Bilder wird eine Seite in einen Ordner geschrieben, dessen Name mit mmc-page beginnt, und danach wieder entfernt. Der ältere PowerShell-Updater nutzt einen Ordner, der mit mmc-update beginnt."
                        ]
                    }
                ]
            },
            {
                "id": "network",
                "title": "Wann Daten dein Gerät verlassen",
                "blocks": [
                    {
                        "p": "Nicht alles geschieht lokal. Diese Verbindungen gibt es:"
                    },
                    {
                        "ul": [
                            "Discord (discord.com): Laden älterer Nachrichten für „Alle auswählen“ und für Exporte. Discord sieht, welcher Kanal abgefragt wird, so wie beim Hochscrollen in einem Chat.",
                            "Medienserver von Discord (cdn.discordapp.com, media.discordapp.net und ähnliche): Herunterladen von Dateien, wenn du den Mediendownload einschaltest, und Bilder für das Erstellen von PDF-Dateien und Bildern.",
                            "GitHub (github.com, raw.githubusercontent.com und dessen Downloadserver): die Suche nach Updates beim Start der App, wenn sie eingeschaltet ist, und immer, wenn du die Plugin-Einstellungen öffnest oder nach Updates suchst. Updates und der Installer werden ebenfalls von dort geladen."
                        ]
                    },
                    {
                        "p": "Jeder Server, mit dem du dich verbindest, sieht deine IP-Adresse, die Uhrzeit und technische Angaben wie den Namen des Programms. MultiMessageCopy fügt Anfragen an GitHub keine Namen, keine Nachrichteninhalte und keine eigene Kennung hinzu. GitHub zeigt dem Projekt, wie oft eine Datei heruntergeladen wurde, aber nicht, von wem."
                    },
                    {
                        "p": "Auch eine exportierte HTML-Datei kann Discord kontaktieren: Wenn du die Medien nicht heruntergeladen hast, lädt der Browser die Bilder von den Servern von Discord, sobald jemand die Datei öffnet. PDF-, Word- und Excel-Dateien sowie Exporte mit heruntergeladenen Medien enthalten ihre Bilder oder nur Links."
                    }
                ]
            },
            {
                "id": "exports",
                "title": "Nachrichten anderer Personen",
                "blocks": [
                    {
                        "p": "Ein Export oder eine Kopie enthält meist personenbezogene Daten anderer Menschen. Du entscheidest, was du speicherst, wo du es aufbewahrst und wem du es gibst, und bist dafür verantwortlich. Je nach Wohnort und Verwendung können Datenschutzrecht, Urheberrecht, Vertraulichkeit und die Nutzungsbedingungen von Discord gelten."
                    },
                    {
                        "ul": [
                            "Exportiere nur, was du brauchst, und lösche es, wenn du es nicht mehr brauchst.",
                            "Frage die betroffenen Personen, bevor du ihre Nachrichten weitergibst oder veröffentlichst.",
                            "Exporte sind nicht mit einem Passwort geschützt. HTML-Dateien sind verschlüsselt, damit Änderungen auffallen, der Schlüssel steht aber in der Datei. Wer eine Datei hat, kann sie lesen."
                        ]
                    }
                ]
            },
            {
                "id": "names",
                "title": "Namen verbergen",
                "blocks": [
                    {
                        "p": "„Namen verbergen“ ersetzt bekannte Namen, IDs, Profilbilder, Discord-Links und Dateinamen sowie die Wörter, die du ergänzt. Das geschieht auf deinem Gerät, bevor etwas kopiert oder gespeichert wird."
                    },
                    {
                        "p": "Das ist eine Hilfe, aber keine Garantie für Anonymität. Spitznamen, die das Plugin nicht kennt, sehr kurze Namen, der Schreibstil, Uhrzeiten, Bilder, andere Links und der Inhalt selbst können weiterhin zeigen, um wen es geht. Prüfe das Ergebnis immer, bevor du es weitergibst."
                    }
                ]
            },
            {
                "id": "installer",
                "title": "Installer und Updates",
                "blocks": [
                    {
                        "p": "Der Installer und die Skripte lesen keine Discord-Nachrichten. Sie suchen auf deinem Computer nach Discord, Vesktop, Equibop, Browsern, Quellordnern und Build-Werkzeugen: in bekannten Ordnern, laufenden Programmen und der Liste installierter Programme in Windows. Das Ergebnis bleibt auf deinem Computer."
                    },
                    {
                        "ul": [
                            "GitHub: die neueste Version von MultiMessageCopy und ihre Dateien, der Quellcode von Vencord oder Equicord, auch wenn du den Installer deren neueste Version holen lässt, und das Programm, mit dem diese Projekte Discord mit ihrem Build verbinden.",
                            "npm-Registry (registry.npmjs.org): pnpm und die Pakete, die Vencord oder Equicord für ihren Build brauchen. Der Build selbst kann weitere Dateien laden, die diese Projekte verlangen.",
                            "nodejs.org und GitHub: private Kopien von Node.js und Git, nur wenn sie fehlen oder nicht passen und nur nach deiner Zustimmung."
                        ]
                    },
                    {
                        "p": "Der Installer bewahrt seine Daten im Ordner MultiMessageCopy in %APPDATA% und %LOCALAPPDATA% auf:"
                    },
                    {
                        "ul": [
                            "die Quellordner, Ziele und Versionen, die er installiert hat, und deine Installer-Einstellungen",
                            "Protokolle mit den Arbeitsschritten, Ordnerpfaden und Ausgaben der Build-Werkzeuge. Ordnerpfade können deinen Windows-Benutzernamen enthalten. Protokolle, die älter als 30 Tage sind, werden beim nächsten Start des Installers gelöscht.",
                            "Sicherungen des Plugin-Ordners und der Einstellungsdatei, in der sich Vesktop oder Equibop den gewählten Ordner merken. Standardmäßig bleiben die 10 neuesten Plugin-Sicherungen jeder Installation erhalten.",
                            "eine Kopie des Installers, damit das Plugin ihn starten kann, und die privaten Build-Werkzeuge"
                        ]
                    },
                    {
                        "p": "Protokolle und Sicherungen enthalten keine Discord-Nachrichten, und nichts davon wird hochgeladen."
                    }
                ]
            },
            {
                "id": "platforms",
                "title": "Desktop und Browser",
                "blocks": [
                    {
                        "p": "Auf dem Desktop nutzen Mediendownload, PDF, Bilder und der Installer einen Helfer, der außerhalb der Discord-Seite läuft. Er akzeptiert als Adressen nur die Medienserver von Discord und GitHub."
                    },
                    {
                        "p": "Im Browser gibt es diesen Helfer nicht. Einstellungen und der letzte Export liegen im Browserspeicher von discord.com oder in der Erweiterung, Dateien werden als normale Downloads gespeichert, und PDF, Bilder und der Installer stehen nicht zur Verfügung. Wenn du die Browserdaten von discord.com löschst, wird dieser Speicher gelöscht."
                    }
                ]
            },
            {
                "id": "delete",
                "title": "Wie lange Daten bleiben und wie du sie löschst",
                "blocks": [
                    {
                        "ul": [
                            "„Datenschutz & Daten“ in den Plugin-Einstellungen zeigt, was gespeichert ist. Dort kannst du letzte Exporte, Protokolle, Sicherungen und temporäre Dateien löschen.",
                            "„Datenschutz & Daten“ im Installer bietet dasselbe für Protokolle, Sicherungen, temporäre Dateien und private Build-Werkzeuge.",
                            "Exportierte Dateien, die Zwischenablage und Downloads bleiben, bis du sie löschst.",
                            "Beim Deinstallieren wird der Plugin-Ordner entfernt und die Client-Mod ohne ihn neu gebaut. Plugin-Einstellungen, letzte Exporte, Installer-Daten und der Quellordner bleiben, damit du zurückkehren kannst. Danach kannst du %APPDATA%\\MultiMessageCopy und %LOCALAPPDATA%\\MultiMessageCopy löschen.",
                            "Wenn du in Vencord oder Equicord eine Cloud-Synchronisierung eingeschaltet hast, können Plugin-Einstellungen dazugehören. Das steuerst du in der Client-Mod."
                        ]
                    }
                ]
            },
            {
                "id": "contact",
                "title": "Fragen und Änderungen",
                "blocks": [
                    {
                        "p": "Das Projekt erhält deine Nachrichten, Einstellungen und Exporte nicht. Es kann sie deshalb nicht für dich heraussuchen, berichtigen oder löschen. Für Daten, die bei Discord, GitHub oder anderen liegen, wende dich bitte dorthin."
                    },
                    {
                        "p": "Fragen zu MultiMessageCopy kannst du auf der Issue-Seite des Projekts auf GitHub stellen. Diese Seite ist öffentlich, veröffentliche dort also keine privaten Daten oder Nachrichten."
                    },
                    {
                        "p": "Dieses Dokument ist Teil des Plugins und ändert sich mit ihm. Version und Datum stehen oben, und frühere Fassungen lassen sich im Verlauf des Repositorys nachlesen."
                    }
                ]
            }
        ]
    }
};
