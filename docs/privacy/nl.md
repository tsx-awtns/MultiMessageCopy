# MultiMessageCopy: Privacybeleid

Versie 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Dit document legt uit met welke gegevens MultiMessageCopy werkt, waar die gegevens heen gaan en hoe je ze verwijdert. Het beschrijft wat de gepubliceerde broncode doet.

## Waar dit document over gaat

MultiMessageCopy is een opensourceproject dat door Eiris op GitHub is gepubliceerd. Het bestaat uit twee delen: de plugin, die in Discord, Vesktop, Equibop of je browser draait, en het installatieprogramma voor Windows met zijn PowerShell-scripts.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git en het npm-register zijn van anderen. Zij verwerken gegevens volgens hun eigen regels, en dit document spreekt niet namens hen.

MultiMessageCopy heeft geen eigen server en geen eigen account. Het bevat geen reclame, geen analyse en geen tracking, en het stuurt je berichten of instellingen niet naar het project.

## Wat de plugin in Discord leest

De plugin werkt alleen met berichten die je Discord-account al kan zien. Hij leest ze wanneer je selecteert, kopieert, als afbeelding opslaat of exporteert, of wanneer je een van deze vensters opent. Daarbij kan het gaan om:

- de tekst van berichten, hun tijd, bewerkingen, antwoorden, doorgestuurde berichten, vastgezette berichten en links
- namen, weergavenamen, serverbijnamen, gebruikers-ID's en avatars van de mensen in de chat
- namen en ID's van de chat of het kanaal, de server en genoemde rollen
- bijlagen, afbeeldingen, video's, stickers, emoji en linkvoorbeelden
- reacties met hun aantallen, en polls met hun antwoorden en aantallen stemmen. De plugin leest niet wie heeft gereageerd of gestemd.
- je eigen gebruikers-ID, om je berichten in een export te markeren

Oudere berichten worden via de Discord-app geladen met je normale Discord-aanmelding. De plugin leest en bewaart je wachtwoord of aanmeldtoken niet.

Het doel is altijd de functie die je hebt gestart. Geselecteerde berichten blijven in het geheugen tot je de selectie verlaat, het venster sluit of de app beëindigt.

## Wat op je apparaat wordt opgeslagen

- Plugininstellingen: je keuzes, bijvoorbeeld opmaak, kleuren, taal en of namen worden verborgen. De clientmod, Vencord of Equicord, slaat ze samen met zijn andere instellingen op. De woorden die je invoert om te verbergen, worden niet opgeslagen.
- Laatste export: voor elke chat die je volledig hebt geëxporteerd de kanaal-ID, de ID van het nieuwste bericht en de tijd. Dat maakt "Nieuw sinds" mogelijk. Er wordt daar geen berichttekst opgeslagen.
- Klembord: wat je kopieert, komt op het klembord van je systeem. Windows kan een klembordgeschiedenis bijhouden of synchroniseren als je dat hebt ingeschakeld.
- Geëxporteerde bestanden: ze worden opgeslagen waar jij kiest. MultiMessageCopy houdt er geen lijst van bij en verwijdert ze nooit.
- Tijdelijke bestanden op de computer: elke export wordt eerst geschreven in een map waarvan de naam begint met mmc-work-export. Die kan de berichten, media en voltooide bestanden van deze export in leesbare vorm bevatten. De map wordt verwijderd als je de voltooide export sluit, als je annuleert en als de export mislukt. Na een crash verwijdert de volgende export hem. Verwijderde gegevens kunnen op een schijf blijven staan tot ze worden overschreven. Het oudere PowerShell-updateprogramma gebruikt een map die begint met mmc-update.

## Wanneer gegevens je apparaat verlaten

Niet alles blijft lokaal. Deze verbindingen bestaan:

- Discord (discord.com): het laden van oudere berichten voor "Alles selecteren" en voor exports. Discord ziet welk kanaal wordt opgevraagd, net als wanneer je in een chat omhoog scrolt.
- Mediaservers van Discord (cdn.discordapp.com, media.discordapp.net en vergelijkbare): het downloaden van bestanden als je de mediadownload inschakelt, en van afbeeldingen voor het maken van PDF's en afbeeldingen.
- GitHub (github.com, api.github.com, raw.githubusercontent.com en zijn downloadservers): de updatecontrole bij het starten van de app, als die is ingeschakeld, en altijd wanneer je de plugininstellingen opent of naar updates zoekt. Updates en het installatieprogramma worden daar ook vandaan gedownload.

Elke server waarmee je verbinding maakt, ziet je IP-adres, de tijd en technische gegevens zoals de naam van het programma. MultiMessageCopy voegt geen namen, geen berichtinhoud en geen eigen kenmerk toe aan verzoeken aan GitHub. GitHub laat het project zien hoe vaak een bestand is gedownload, maar niet door wie.

Ook een geëxporteerd HTML-bestand kan contact maken met Discord: als je de media niet hebt gedownload, laadt je browser afbeeldingen van de servers van Discord wanneer iemand het bestand opent. PDF-, Word- en Excel-bestanden en exports met gedownloade media bevatten hun afbeeldingen of alleen links.

## Berichten van andere mensen

Een export of kopie bevat meestal persoonsgegevens van andere mensen. Jij bepaalt wat je opslaat, waar je het bewaart en aan wie je het geeft, en jij bent daar verantwoordelijk voor. Afhankelijk van waar je woont en waarvoor je het gebruikt, kunnen gegevensbescherming, auteursrecht, vertrouwelijkheid en de voorwaarden van Discord gelden.

- Exporteer alleen wat je nodig hebt en verwijder het wanneer je het niet meer nodig hebt.
- Vraag het de betrokken mensen voordat je hun berichten doorgeeft of publiceert.
- Exports zijn niet met een wachtwoord beveiligd. HTML-bestanden zijn versleuteld zodat wijzigingen opvallen, maar de sleutel zit in het bestand. Iedereen die een bestand heeft, kan het lezen.

## Namen verbergen

"Namen verbergen" vervangt bekende namen, ID's, avatars, Discord-links en bestandsnamen, en de woorden die je toevoegt. Dit gebeurt op je apparaat, voordat er iets wordt gekopieerd of opgeslagen.

Het is een hulpmiddel, geen garantie voor anonimiteit. Bijnamen die de plugin niet kent, zeer korte namen, schrijfstijl, tijden, afbeeldingen, andere links en de inhoud zelf kunnen nog steeds laten zien wie iemand is. Controleer het resultaat altijd voordat je het deelt.

## Installatieprogramma en updates

Het installatieprogramma en de scripts lezen geen Discord-berichten. Ze zoeken op je computer naar Discord, Vesktop, Equibop, browsers, bronmappen en buildtools: in bekende mappen, bij actieve programma's en in de lijst met geïnstalleerde programma's van Windows. Het resultaat blijft op je computer.

- GitHub: de nieuwste versie van MultiMessageCopy en de bestanden ervan, de broncode van Vencord of Equicord, ook wanneer je het installatieprogramma hun nieuwste versie laat ophalen, en het programma waarmee deze projecten Discord met hun build verbinden.
- npm-register (registry.npmjs.org): pnpm en de pakketten die Vencord of Equicord voor hun build nodig hebben. De build zelf kan nog andere bestanden laden waar deze projecten om vragen.
- nodejs.org en GitHub: eigen kopieën van Node.js en Git, alleen als ze ontbreken of niet geschikt zijn en alleen nadat je akkoord bent gegaan.
- GitHub en nodejs.org: de nieuwste versies van Vencord, Equicord, Vesktop, Equibop, Git en Node.js, wanneer het installatieprogramma start, wanneer je opnieuw zoekt of een map toevoegt en nadat een taak klaar is, bijvoorbeeld na een geslaagde update. Het zoekt alleen op wat het op deze computer heeft gevonden.

Het installatieprogramma bewaart zijn gegevens in de map MultiMessageCopy in %APPDATA% en %LOCALAPPDATA%:

- de bronmappen, doelen en versies die het heeft geïnstalleerd, en je instellingen van het installatieprogramma
- de browser die je bij het instellen van de browser hebt bevestigd, met een controlesom van die build. Het installatieprogramma leest geen browsergegevens
- logboeken met de stappen, mappaden en de uitvoer van de buildtools. Mappaden kunnen je Windows-gebruikersnaam bevatten. Logboeken ouder dan 30 dagen worden verwijderd wanneer het installatieprogramma de volgende keer draait.
- back-ups van de pluginmap en van het instellingenbestand waarin Vesktop of Equibop de gekozen map bewaren. Standaard worden van elke installatie de nieuwste 10 back-ups van de plugin bewaard.
- kopieën van de bestanden die je zelf in een Vencord- of Equicord-map hebt gewijzigd, gemaakt vóór een update van die map. Standaard blijven de nieuwste 10 kopieën per map bewaard.
- een logboek van elke wijziging: de map, de commits en de namen en controlesommen van de gewijzigde bestanden. Samen met een kopie van de vorige build wordt het gebruikt om een onderbroken wijziging ongedaan te maken. De kopie van de build wordt verwijderd zodra de wijziging klaar of ongedaan gemaakt is. Van voltooide wijzigingen worden standaard de 20 nieuwste logboeken bewaard.
- diagnoserapporten, alleen als je er een opslaat. Gebruikersnamen, mappaden, adressen en namen van bestanden die je hebt gewijzigd worden weggelaten. Een diagnose vraagt GitHub om de nieuwste versie en verstuurt verder niets.
- een kopie van het installatieprogramma, zodat de plugin het kan starten, en de eigen buildtools

Logboeken en back-ups bevatten geen Discord-berichten, en niets hiervan wordt geüpload.

## Desktop en browser

Op de desktop gebruiken mediadownloads, PDF, afbeeldingen en het installatieprogramma een hulpmodule die buiten de Discord-pagina draait. Die accepteert als adressen alleen de mediaservers van Discord en GitHub.

In de browser bestaat zo'n hulpmodule niet. Instellingen en de laatste export worden bewaard in de browseropslag van discord.com of door de extensie, bestanden worden als gewone downloads opgeslagen, en PDF, het maken van afbeeldingen en het installatieprogramma zijn niet beschikbaar. Als je de browsergegevens voor discord.com wist, wordt ook deze opslag verwijderd.

## Hoe lang gegevens blijven en hoe je ze verwijdert

- "Privacy en gegevens" in de plugininstellingen laat zien wat is opgeslagen. Daar kun je de laatste exports, logboeken, back-ups en tijdelijke bestanden verwijderen.
- "Privacy en gegevens" in het installatieprogramma doet hetzelfde voor logboeken, back-ups, tijdelijke bestanden en eigen buildtools.
- Wijzigingslogboeken en diagnoserapporten kunnen ook in het installatieprogramma worden verwijderd. Logboeken en back-ups van een onvoltooide wijziging blijven tot je beslist.
- Geëxporteerde bestanden, het klembord en downloads blijven totdat jij ze verwijdert.
- Bij het verwijderen van de plugin wordt de pluginmap verwijderd en de clientmod zonder de plugin gebouwd. Plugininstellingen, de laatste exports, gegevens van het installatieprogramma en de bronmap blijven, zodat je terug kunt. Daarna kun je %APPDATA%\MultiMessageCopy en %LOCALAPPDATA%\MultiMessageCopy verwijderen.
- Als je in Vencord of Equicord een cloudsynchronisatie hebt ingeschakeld, kunnen plugininstellingen daar onderdeel van zijn. Dat regel je in de clientmod.

## Vragen en wijzigingen

Het project ontvangt je berichten, instellingen of exports niet en kan ze dus niet voor je opzoeken, corrigeren of verwijderen. Neem voor gegevens bij Discord, GitHub of anderen contact met hen op.

Vragen over MultiMessageCopy kun je stellen op de issuepagina van het project op GitHub. Die pagina is openbaar, dus plaats daar geen privégegevens of berichten.

Dit document is onderdeel van de plugin en verandert mee. De versie en datum staan bovenaan, en eerdere versies zijn te lezen in de geschiedenis van de repository.

---

Dit bestand wordt gemaakt uit `privacy/nl.json`. Dezelfde tekst is onderdeel van de plugin en het installatieprogramma en is daar zonder internet te lezen.
