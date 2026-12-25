# MultiMessageCopy: Datenschutzerklärung

Version 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Dieses Dokument erklärt, mit welchen Daten MultiMessageCopy arbeitet, wohin sie gelangen und wie du sie löschst. Es beschreibt, was der veröffentlichte Quellcode tut.

## Wofür dieses Dokument gilt

MultiMessageCopy ist ein quelloffenes Projekt, das Eiris auf GitHub veröffentlicht. Es besteht aus zwei Teilen: dem Plugin, das in Discord, Vesktop, Equibop oder deinem Browser läuft, und dem Installer für Windows mit seinen PowerShell-Skripten.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git und die npm-Registry gehören anderen. Sie verarbeiten Daten nach ihren eigenen Regeln, und dieses Dokument spricht nicht für sie.

MultiMessageCopy hat keinen eigenen Server und kein eigenes Konto. Es enthält keine Werbung, keine Analyse und kein Tracking, und es sendet deine Nachrichten oder Einstellungen nicht an das Projekt.

## Was das Plugin in Discord liest

Das Plugin arbeitet nur mit Nachrichten, die dein Discord-Konto ohnehin sehen kann. Es liest sie, wenn du auswählst, kopierst, als Bild speicherst oder exportierst oder eines dieser Fenster öffnest. Dazu können gehören:

- der Text von Nachrichten, ihre Uhrzeit, Bearbeitungen, Antworten, weitergeleitete Nachrichten, angeheftete Nachrichten und Links
- Namen, Anzeigenamen, Server-Nicknames, Benutzer-IDs und Profilbilder der Personen im Chat
- Namen und IDs des Chats oder Kanals, des Servers und erwähnter Rollen
- Anhänge, Bilder, Videos, Sticker, Emojis und Linkvorschauen
- Reaktionen mit ihrer Anzahl sowie Umfragen mit Antworten und Stimmenzahl. Wer reagiert oder abgestimmt hat, liest das Plugin nicht.
- deine eigene Benutzer-ID, um deine Nachrichten in einem Export zu kennzeichnen

Ältere Nachrichten werden über die Discord-App mit deiner normalen Discord-Anmeldung geladen. Dein Passwort und dein Anmelde-Token liest oder speichert das Plugin nicht.

Der Zweck ist immer die Funktion, die du gestartet hast. Ausgewählte Nachrichten bleiben im Arbeitsspeicher, bis du die Auswahl verlässt, das Fenster schließt oder die App beendest.

## Was auf deinem Gerät gespeichert wird

- Plugin-Einstellungen: deine Auswahl, zum Beispiel Format, Farben, Sprache und ob Namen verborgen werden. Die Client-Mod, also Vencord oder Equicord, speichert sie zusammen mit ihren anderen Einstellungen. Wörter, die du zum Verbergen eingibst, werden nicht gespeichert.
- Letzter Export: für jeden vollständig exportierten Chat die Kanal-ID, die ID der neuesten Nachricht und der Zeitpunkt. Das ermöglicht „Neu seit“. Nachrichtentexte werden dort nicht gespeichert.
- Zwischenablage: Was du kopierst, landet in der Zwischenablage deines Systems. Windows kann einen Verlauf der Zwischenablage führen oder ihn synchronisieren, wenn du das eingeschaltet hast.
- Exportierte Dateien: Sie werden dort gespeichert, wo du es festlegst. MultiMessageCopy führt keine Liste darüber und löscht sie nie.
- Temporäre Dateien auf dem Desktop: Jeder Export wird zuerst in einen Ordner geschrieben, dessen Name mit mmc-work-export beginnt. Er kann die Nachrichten, Medien und fertigen Dateien dieses Exports in lesbarer Form enthalten. Er wird entfernt, wenn du den fertigen Export schließt, wenn du abbrichst und wenn der Export fehlschlägt. Nach einem Absturz entfernt ihn der nächste Export. Gelöschte Daten können auf einem Laufwerk erhalten bleiben, bis sie überschrieben werden. Der ältere PowerShell-Updater nutzt einen Ordner, der mit mmc-update beginnt.

## Wann Daten dein Gerät verlassen

Nicht alles geschieht lokal. Diese Verbindungen gibt es:

- Discord (discord.com): Laden älterer Nachrichten für „Alle auswählen“ und für Exporte. Discord sieht, welcher Kanal abgefragt wird, so wie beim Hochscrollen in einem Chat.
- Medienserver von Discord (cdn.discordapp.com, media.discordapp.net und ähnliche): Herunterladen von Dateien, wenn du den Mediendownload einschaltest, und Bilder für das Erstellen von PDF-Dateien und Bildern.
- GitHub (github.com, api.github.com, raw.githubusercontent.com und dessen Downloadserver): die Suche nach Updates beim Start der App, wenn sie eingeschaltet ist, und immer, wenn du die Plugin-Einstellungen öffnest oder nach Updates suchst. Updates und der Installer werden ebenfalls von dort geladen.

Jeder Server, mit dem du dich verbindest, sieht deine IP-Adresse, die Uhrzeit und technische Angaben wie den Namen des Programms. MultiMessageCopy fügt Anfragen an GitHub keine Namen, keine Nachrichteninhalte und keine eigene Kennung hinzu. GitHub zeigt dem Projekt, wie oft eine Datei heruntergeladen wurde, aber nicht, von wem.

Auch eine exportierte HTML-Datei kann Discord kontaktieren: Wenn du die Medien nicht heruntergeladen hast, lädt der Browser die Bilder von den Servern von Discord, sobald jemand die Datei öffnet. PDF-, Word- und Excel-Dateien sowie Exporte mit heruntergeladenen Medien enthalten ihre Bilder oder nur Links.

## Nachrichten anderer Personen

Ein Export oder eine Kopie enthält meist personenbezogene Daten anderer Menschen. Du entscheidest, was du speicherst, wo du es aufbewahrst und wem du es gibst, und bist dafür verantwortlich. Je nach Wohnort und Verwendung können Datenschutzrecht, Urheberrecht, Vertraulichkeit und die Nutzungsbedingungen von Discord gelten.

- Exportiere nur, was du brauchst, und lösche es, wenn du es nicht mehr brauchst.
- Frage die betroffenen Personen, bevor du ihre Nachrichten weitergibst oder veröffentlichst.
- Exporte sind nicht mit einem Passwort geschützt. HTML-Dateien sind verschlüsselt, damit Änderungen auffallen, der Schlüssel steht aber in der Datei. Wer eine Datei hat, kann sie lesen.

## Namen verbergen

„Namen verbergen“ ersetzt bekannte Namen, IDs, Profilbilder, Discord-Links und Dateinamen sowie die Wörter, die du ergänzt. Das geschieht auf deinem Gerät, bevor etwas kopiert oder gespeichert wird.

Das ist eine Hilfe, aber keine Garantie für Anonymität. Spitznamen, die das Plugin nicht kennt, sehr kurze Namen, der Schreibstil, Uhrzeiten, Bilder, andere Links und der Inhalt selbst können weiterhin zeigen, um wen es geht. Prüfe das Ergebnis immer, bevor du es weitergibst.

## Installer und Updates

Der Installer und die Skripte lesen keine Discord-Nachrichten. Sie suchen auf deinem Computer nach Discord, Vesktop, Equibop, Browsern, Quellordnern und Build-Werkzeugen: in bekannten Ordnern, laufenden Programmen und der Liste installierter Programme in Windows. Das Ergebnis bleibt auf deinem Computer.

- GitHub: die neueste Version von MultiMessageCopy und ihre Dateien, der Quellcode von Vencord oder Equicord, auch wenn du den Installer deren neueste Version holen lässt, und das Programm, mit dem diese Projekte Discord mit ihrem Build verbinden.
- npm-Registry (registry.npmjs.org): pnpm und die Pakete, die Vencord oder Equicord für ihren Build brauchen. Der Build selbst kann weitere Dateien laden, die diese Projekte verlangen.
- nodejs.org und GitHub: private Kopien von Node.js und Git, nur wenn sie fehlen oder nicht passen und nur nach deiner Zustimmung.
- GitHub und nodejs.org: die neuesten Versionen von Vencord, Equicord, Vesktop, Equibop, Git und Node.js, beim Start des Installers, wenn du erneut suchst oder einen Ordner hinzufügst, und nach jeder abgeschlossenen Aufgabe, zum Beispiel nach einem erfolgreichen Update. Er fragt nur ab, was er auf diesem Computer gefunden hat.

Der Installer bewahrt seine Daten im Ordner MultiMessageCopy in %APPDATA% und %LOCALAPPDATA% auf:

- die Quellordner, Ziele und Versionen, die er installiert hat, und deine Installer-Einstellungen
- der Browser, den du in der Browser-Einrichtung bestätigt hast, mit einer Prüfsumme dieses Builds. Browserdaten liest das Installationsprogramm nicht
- Protokolle mit den Arbeitsschritten, Ordnerpfaden und Ausgaben der Build-Werkzeuge. Ordnerpfade können deinen Windows-Benutzernamen enthalten. Protokolle, die älter als 30 Tage sind, werden beim nächsten Start des Installers gelöscht.
- Sicherungen des Plugin-Ordners und der Einstellungsdatei, in der sich Vesktop oder Equibop den gewählten Ordner merken. Standardmäßig bleiben die 10 neuesten Plugin-Sicherungen jeder Installation erhalten.
- Kopien der Dateien, die du selbst in einem Vencord- oder Equicord-Ordner geändert hast. Sie entstehen vor einem Update dieses Ordners. Standardmäßig bleiben die neuesten 10 Kopien je Ordner erhalten.
- ein Protokoll jeder Änderung: der Ordner, die Commits sowie Namen und Prüfsummen der geänderten Dateien. Zusammen mit einer Kopie des vorherigen Builds dient es dazu, eine unterbrochene Änderung rückgängig zu machen. Die Kopie des Builds wird gelöscht, sobald die Änderung abgeschlossen oder rückgängig gemacht ist. Von abgeschlossenen Änderungen bleiben standardmäßig die 20 neuesten Protokolle.
- Diagnoseberichte, nur wenn du einen speicherst. Benutzernamen, Ordnerpfade, Adressen und die Namen der von dir geänderten Dateien werden weggelassen. Eine Diagnose fragt GitHub nach der neuesten Version und sendet sonst nichts.
- eine Kopie des Installers, damit das Plugin ihn starten kann, und die privaten Build-Werkzeuge

Protokolle und Sicherungen enthalten keine Discord-Nachrichten, und nichts davon wird hochgeladen.

## Desktop und Browser

Auf dem Desktop nutzen Mediendownload, PDF, Bilder und der Installer einen Helfer, der außerhalb der Discord-Seite läuft. Er akzeptiert als Adressen nur die Medienserver von Discord und GitHub.

Im Browser gibt es diesen Helfer nicht. Einstellungen und der letzte Export liegen im Browserspeicher von discord.com oder in der Erweiterung, Dateien werden als normale Downloads gespeichert, und PDF, Bilder und der Installer stehen nicht zur Verfügung. Wenn du die Browserdaten von discord.com löschst, wird dieser Speicher gelöscht.

## Wie lange Daten bleiben und wie du sie löschst

- „Datenschutz & Daten“ in den Plugin-Einstellungen zeigt, was gespeichert ist. Dort kannst du letzte Exporte, Protokolle, Sicherungen und temporäre Dateien löschen.
- „Datenschutz & Daten“ im Installer bietet dasselbe für Protokolle, Sicherungen, temporäre Dateien und private Build-Werkzeuge.
- Änderungsprotokolle und Diagnoseberichte lassen sich ebenfalls im Installer löschen. Protokolle und Sicherungen einer nicht abgeschlossenen Änderung bleiben, bis du darüber entscheidest.
- Exportierte Dateien, die Zwischenablage und Downloads bleiben, bis du sie löschst.
- Beim Deinstallieren wird der Plugin-Ordner entfernt und die Client-Mod ohne ihn neu gebaut. Plugin-Einstellungen, letzte Exporte, Installer-Daten und der Quellordner bleiben, damit du zurückkehren kannst. Danach kannst du %APPDATA%\MultiMessageCopy und %LOCALAPPDATA%\MultiMessageCopy löschen.
- Wenn du in Vencord oder Equicord eine Cloud-Synchronisierung eingeschaltet hast, können Plugin-Einstellungen dazugehören. Das steuerst du in der Client-Mod.

## Fragen und Änderungen

Das Projekt erhält deine Nachrichten, Einstellungen und Exporte nicht. Es kann sie deshalb nicht für dich heraussuchen, berichtigen oder löschen. Für Daten, die bei Discord, GitHub oder anderen liegen, wende dich bitte dorthin.

Fragen zu MultiMessageCopy kannst du auf der Issue-Seite des Projekts auf GitHub stellen. Diese Seite ist öffentlich, veröffentliche dort also keine privaten Daten oder Nachrichten.

Dieses Dokument ist Teil des Plugins und ändert sich mit ihm. Version und Datum stehen oben, und frühere Fassungen lassen sich im Verlauf des Repositorys nachlesen.

---

Diese Datei wird aus `privacy/de.json` erzeugt. Derselbe Text ist Teil des Plugins und des Installers und dort ohne Internet lesbar.
