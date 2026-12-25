# MultiMessageCopy: Personvernerklæring

Versjon 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Dette dokumentet forklarer hvilke data MultiMessageCopy arbeider med, hvor de havner og hvordan du sletter dem. Det beskriver hva den publiserte kildekoden gjør.

## Hva dokumentet omfatter

MultiMessageCopy er et prosjekt med åpen kildekode som Eiris har publisert på GitHub. Det har to deler: utvidelsen, som kjører i Discord, Vesktop, Equibop eller nettleseren din, og installasjonsprogrammet for Windows med PowerShell-skriptene.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git og npm-registeret tilhører andre. De behandler data etter sine egne regler, og dette dokumentet snakker ikke på deres vegne.

MultiMessageCopy har ingen egen server og ingen egen konto. Det inneholder ingen reklame, ingen analyse og ingen sporing, og det sender ikke meldingene eller innstillingene dine til prosjektet.

## Hva utvidelsen leser i Discord

Utvidelsen arbeider bare med meldinger som Discord-kontoen din allerede kan se. Den leser dem når du velger, kopierer, lagrer som bilde eller eksporterer, eller når du åpner et av disse vinduene. Det kan omfatte:

- teksten i meldingene, tidspunkt, redigeringer, svar, videresendte meldinger, festede meldinger og lenker
- navn, visningsnavn, serverkallenavn, bruker-ID-er og avatarer for personene i chatten
- navn og ID-er for chatten eller kanalen, serveren og nevnte roller
- vedlegg, bilder, videoer, klistremerker, emojier og forhåndsvisninger av lenker
- reaksjoner med antall, og avstemninger med svar og antall stemmer. Utvidelsen leser ikke hvem som har reagert eller stemt.
- din egen bruker-ID, for å merke meldingene dine i en eksport

Eldre meldinger lastes gjennom Discord-appen med din vanlige Discord-innlogging. Utvidelsen leser eller lagrer ikke passordet eller innloggingstokenet ditt.

Formålet er alltid funksjonen du startet. Valgte meldinger blir i minnet til du forlater utvalget, lukker vinduet eller avslutter appen.

## Hva som lagres på enheten din

- Innstillinger for utvidelsen: valgene dine, for eksempel format, farger, språk og om navn skjules. Klientmodden, Vencord eller Equicord, lagrer dem sammen med de andre innstillingene sine. Ordene du skriver inn for å skjule dem, lagres ikke.
- Siste eksport: for hver chat du har eksportert fullstendig, kanal-ID-en, ID-en til den nyeste meldingen og tidspunktet. Dette gjør "Nytt siden" mulig. Ingen meldingstekst lagres der.
- Utklippstavle: det du kopierer, legges på utklippstavlen i systemet ditt. Windows kan lagre en historikk for utklippstavlen eller synkronisere den hvis du har slått det på.
- Eksporterte filer: de lagres der du velger. MultiMessageCopy fører ingen liste over dem og sletter dem aldri.
- Midlertidige filer på datamaskinen: hver eksport skrives først til en mappe med navn som begynner med mmc-work-export. Den kan inneholde meldingene, mediene og de ferdige filene i denne eksporten i lesbar form. Den fjernes når du lukker den ferdige eksporten, når du avbryter og når eksporten mislykkes. Etter et krasj fjerner neste eksport den. Slettede data kan bli liggende på en stasjon til de blir overskrevet. Den eldre PowerShell-oppdateringen bruker en mappe som begynner med mmc-update.

## Når data forlater enheten din

Ikke alt er lokalt. Disse forbindelsene finnes:

- Discord (discord.com): lasting av eldre meldinger for "Velg alle" og for eksporter. Discord ser hvilken kanal det spørres etter, slik som når du blar oppover i en chat.
- Discords medieservere (cdn.discordapp.com, media.discordapp.net og lignende): nedlasting av filer hvis du slår på medienedlasting, og av bilder for PDF-filer og bilder.
- GitHub (github.com, api.github.com, raw.githubusercontent.com og nedlastingsserverne deres): søk etter oppdateringer når appen starter, hvis det er slått på, og alltid når du åpner innstillingene for utvidelsen eller søker etter oppdateringer. Oppdateringer og installasjonsprogrammet lastes også ned derfra.

Hver server du kobler til, ser IP-adressen din, tidspunktet og tekniske opplysninger som navnet på programmet. MultiMessageCopy legger ikke til navn, meldingsinnhold eller en egen ID i forespørsler til GitHub. GitHub viser prosjektet hvor mange ganger en fil er lastet ned, men ikke av hvem.

En eksportert HTML-fil kan også kontakte Discord: hvis du ikke lastet ned mediene, laster nettleseren bilder fra Discords servere når noen åpner filen. PDF-, Word- og Excel-filer og eksporter med nedlastede medier inneholder bildene sine eller bare lenker.

## Andres meldinger

En eksport eller kopi inneholder vanligvis personopplysninger om andre. Du bestemmer hva du lagrer, hvor du oppbevarer det og hvem du gir det til, og du har ansvaret for det. Avhengig av hvor du bor og hva du bruker det til, kan personvernregler, opphavsrett, taushetsplikt og Discords vilkår gjelde.

- Eksporter bare det du trenger, og slett det når du ikke trenger det lenger.
- Spør personene det gjelder før du gir videre eller publiserer meldingene deres.
- Eksporter er ikke beskyttet med passord. HTML-filer er kryptert slik at endringer oppdages, men nøkkelen ligger i filen. Alle som har en fil, kan lese den.

## Skjule navn

"Skjul navn" erstatter kjente navn, ID-er, avatarer, Discord-lenker og filnavn, og ordene du legger til. Det skjer på enheten din, før noe kopieres eller lagres.

Det er en hjelp, ikke en garanti for anonymitet. Kallenavn utvidelsen ikke kjenner, svært korte navn, skrivestil, tidspunkter, bilder, andre lenker og selve innholdet kan fortsatt vise hvem noen er. Kontroller alltid resultatet før du deler det.

## Installasjonsprogram og oppdateringer

Installasjonsprogrammet og skriptene leser ikke Discord-meldinger. De leter etter Discord, Vesktop, Equibop, nettlesere, kildemapper og byggeverktøy på datamaskinen: i kjente mapper, blant programmer som kjører, og i listen over installerte programmer i Windows. Resultatet blir på datamaskinen din.

- GitHub: den nyeste versjonen av MultiMessageCopy og filene dens, kildekoden til Vencord eller Equicord, også når du lar installasjonsprogrammet hente den nyeste versjonen deres, og programmet disse prosjektene bruker til å koble Discord til bygget sitt.
- npm-registeret (registry.npmjs.org): pnpm og pakkene Vencord eller Equicord trenger for å bygge. Selve byggingen kan laste flere filer som disse prosjektene ber om.
- nodejs.org og GitHub: private kopier av Node.js og Git, bare hvis de mangler eller ikke passer, og bare etter at du har sagt ja.
- GitHub og nodejs.org: de nyeste versjonene av Vencord, Equicord, Vesktop, Equibop, Git og Node.js, når installasjonsprogrammet starter, når du søker på nytt eller legger til en mappe, og når en oppgave er ferdig, for eksempel etter en vellykket oppdatering. Det slår bare opp det det fant på denne datamaskinen.

Installasjonsprogrammet oppbevarer dataene sine i mappen MultiMessageCopy i %APPDATA% og %LOCALAPPDATA%:

- kildemappene, målene og versjonene det har installert, og innstillingene dine for installasjonsprogrammet
- nettleseren du bekreftet i nettleseroppsettet, med en kontrollsum av det bygget. Installasjonsprogrammet leser ingen nettleserdata
- logger med trinnene, mappebaner og meldinger fra byggeverktøyene. Mappebaner kan inneholde Windows-brukernavnet ditt. Logger som er eldre enn 30 dager, slettes neste gang installasjonsprogrammet kjører.
- sikkerhetskopier av mappen til utvidelsen og av innstillingsfilen der Vesktop eller Equibop lagrer den valgte mappen. Som standard beholdes de nyeste 10 sikkerhetskopiene av utvidelsen for hver installasjon.
- kopier av filene du selv har endret i en Vencord- eller Equicord-mappe, laget før en oppdatering av mappen. Som standard beholdes de 10 nyeste kopiene av hver mappe.
- en logg over hver endring: mappen, commitene og navn og kontrollsummer for filene som endres. Sammen med en kopi av forrige bygg brukes den til å angre en avbrutt endring. Kopien av bygget slettes når endringen er ferdig eller angret. Av fullførte endringer beholdes som standard de 20 nyeste loggene.
- diagnoserapporter, bare hvis du lagrer en. Brukernavn, mappestier, adresser og navn på filer du har endret, utelates. En diagnose spør GitHub om nyeste versjon og sender ikke noe annet.
- en kopi av installasjonsprogrammet, slik at utvidelsen kan starte det, og de private byggeverktøyene

Logger og sikkerhetskopier inneholder ingen Discord-meldinger, og ingenting av dette lastes opp.

## Datamaskin og nettleser

På datamaskinen bruker medienedlasting, PDF, bilder og installasjonsprogrammet en hjelpemodul som kjører utenfor Discord-siden. Den godtar bare Discords medieservere og GitHub som adresser.

I nettleseren finnes det ingen slik hjelpemodul. Innstillinger og den siste eksporten oppbevares i nettleserlagringen for discord.com eller av nettleserutvidelsen, filer lagres som vanlige nedlastinger, og PDF, bilder og installasjonsprogrammet er ikke tilgjengelige. Hvis du sletter nettleserdata for discord.com, slettes denne lagringen.

## Hvor lenge data blir værende og hvordan du sletter dem

- "Personvern og data" i innstillingene for utvidelsen viser hva som er lagret. Der kan du slette de siste eksportene, logger, sikkerhetskopier og midlertidige filer.
- "Personvern og data" i installasjonsprogrammet gjør det samme for logger, sikkerhetskopier, midlertidige filer og private byggeverktøy.
- Endringslogger og diagnoserapporter kan også slettes i installasjonsprogrammet. Logger og sikkerhetskopier fra en uferdig endring blir til du bestemmer deg.
- Eksporterte filer, utklippstavlen og nedlastinger blir værende til du sletter dem.
- Ved avinstallering fjernes mappen til utvidelsen, og klientmodden bygges uten den. Innstillingene for utvidelsen, de siste eksportene, dataene til installasjonsprogrammet og kildemappen blir værende, slik at du kan gå tilbake. Etterpå kan du slette %APPDATA%\MultiMessageCopy og %LOCALAPPDATA%\MultiMessageCopy.
- Hvis du har slått på skysynkronisering i Vencord eller Equicord, kan innstillingene for utvidelsen være en del av den. Det styrer du i klientmodden.

## Spørsmål og endringer

Prosjektet mottar ikke meldingene, innstillingene eller eksportene dine, og kan derfor ikke slå dem opp, rette eller slette dem for deg. Kontakt Discord, GitHub eller andre om dataene de har.

Spørsmål om MultiMessageCopy kan stilles på problemsiden til prosjektet på GitHub. Siden er offentlig, så ikke legg ut private data eller meldinger der.

Dette dokumentet er en del av utvidelsen og endres sammen med den. Versjon og dato vises øverst, og tidligere versjoner kan leses i historikken til kodelageret.

---

Denne filen lages fra `privacy/no.json`. Den samme teksten er en del av utvidelsen og installasjonsprogrammet og kan leses der uten internett.
