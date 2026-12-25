# MultiMessageCopy: Privatlivspolitik

Version 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Dette dokument forklarer, hvilke data MultiMessageCopy arbejder med, hvor de havner, og hvordan du sletter dem. Det beskriver, hvad den offentliggjorte kildekode gør.

## Hvad dokumentet omfatter

MultiMessageCopy er et open source-projekt, som Eiris har udgivet på GitHub. Det har to dele: pluginet, som kører i Discord, Vesktop, Equibop eller din browser, og installationsprogrammet til Windows med dets PowerShell-scripts.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git og npm-registret tilhører andre. De behandler data efter deres egne regler, og dette dokument taler ikke på deres vegne.

MultiMessageCopy har ingen egen server og ingen egen konto. Det indeholder ingen reklamer, ingen analyse og ingen sporing, og det sender ikke dine beskeder eller indstillinger til projektet.

## Hvad pluginet læser i Discord

Pluginet arbejder kun med beskeder, som din Discord-konto allerede kan se. Det læser dem, når du vælger, kopierer, gemmer som billede eller eksporterer, eller når du åbner et af disse vinduer. Det kan omfatte:

- beskedernes tekst, tidspunkt, redigeringer, svar, videresendte beskeder, fastgjorte beskeder og links
- navne, viste navne, serverkaldenavne, bruger-id'er og avatarer for personerne i chatten
- navne og id'er for chatten eller kanalen, serveren og nævnte roller
- vedhæftede filer, billeder, videoer, klistermærker, emojis og linkeksempler
- reaktioner med antal og afstemninger med svar og antal stemmer. Pluginet læser ikke, hvem der har reageret eller stemt.
- dit eget bruger-id, så dine beskeder kan markeres i en eksport

Ældre beskeder indlæses gennem Discord-appen med dit normale Discord-login. Pluginet læser eller gemmer ikke din adgangskode eller dit login-token.

Formålet er altid den funktion, du har startet. Valgte beskeder bliver i hukommelsen, indtil du forlader markeringen, lukker vinduet eller afslutter appen.

## Hvad der gemmes på din enhed

- Pluginindstillinger: dine valg, for eksempel format, farver, sprog og om navne skjules. Klientmodden, Vencord eller Equicord, gemmer dem sammen med sine andre indstillinger. De ord, du skriver for at skjule dem, gemmes ikke.
- Seneste eksport: for hver chat, du har eksporteret helt, kanalens id, id'et på den nyeste besked og tidspunktet. Det gør "Nyt siden" muligt. Der gemmes ingen beskedtekst der.
- Udklipsholder: det, du kopierer, lægges i systemets udklipsholder. Windows kan gemme en udklipsholderhistorik eller synkronisere den, hvis du har slået det til.
- Eksporterede filer: de gemmes, hvor du vælger. MultiMessageCopy fører ingen liste over dem og sletter dem aldrig.
- Midlertidige filer på computeren: hver eksport skrives først i en mappe, hvis navn begynder med mmc-work-export. Den kan indeholde eksportens beskeder, medier og færdige filer i læsbar form. Den fjernes, når du lukker den færdige eksport, når du annullerer, og når eksporten mislykkes. Efter et nedbrud fjerner den næste eksport den. Slettede data kan blive på et drev, indtil de overskrives. Den ældre PowerShell-opdatering bruger en mappe, der begynder med mmc-update.

## Hvornår data forlader din enhed

Ikke alt er lokalt. Disse forbindelser findes:

- Discord (discord.com): indlæsning af ældre beskeder til "Vælg alle" og til eksporter. Discord ser, hvilken kanal der spørges efter, ligesom når du ruller op i en chat.
- Discords medieservere (cdn.discordapp.com, media.discordapp.net og lignende): download af filer, hvis du slår mediedownload til, og af billeder til PDF-filer og billeder.
- GitHub (github.com, api.github.com, raw.githubusercontent.com og dets downloadservere): søgning efter opdateringer, når appen starter, hvis det er slået til, og altid når du åbner pluginindstillingerne eller søger efter opdateringer. Opdateringer og installationsprogrammet hentes også derfra.

Hver server, du opretter forbindelse til, ser din IP-adresse, tidspunktet og tekniske oplysninger som programmets navn. MultiMessageCopy føjer ingen navne, intet beskedindhold og intet eget id til forespørgsler til GitHub. GitHub viser projektet, hvor ofte en fil er hentet, men ikke af hvem.

En eksporteret HTML-fil kan også kontakte Discord: hvis du ikke hentede medierne, indlæser din browser billeder fra Discords servere, når nogen åbner filen. PDF-, Word- og Excel-filer og eksporter med hentede medier indeholder deres billeder eller kun links.

## Andres beskeder

En eksport eller kopi indeholder normalt personoplysninger om andre. Du bestemmer, hvad du gemmer, hvor du opbevarer det, og hvem du giver det til, og du er ansvarlig for det. Alt efter hvor du bor, og hvad du bruger det til, kan databeskyttelsesregler, ophavsret, fortrolighed og Discords vilkår gælde.

- Eksportér kun det, du har brug for, og slet det, når du ikke længere har brug for det.
- Spørg de berørte personer, før du giver deres beskeder videre eller offentliggør dem.
- Eksporter er ikke beskyttet med adgangskode. HTML-filer er krypteret, så ændringer opdages, men nøglen ligger i filen. Enhver, der har en fil, kan læse den.

## Skjul navne

"Skjul navne" erstatter kendte navne, id'er, avatarer, Discord-links og filnavne samt de ord, du tilføjer. Det sker på din enhed, før noget kopieres eller gemmes.

Det er en hjælp, ikke en garanti for anonymitet. Kaldenavne, som pluginet ikke kender, meget korte navne, skrivestil, tidspunkter, billeder, andre links og selve indholdet kan stadig vise, hvem nogen er. Kontrollér altid resultatet, før du deler det.

## Installationsprogram og opdateringer

Installationsprogrammet og scriptene læser ikke Discord-beskeder. De leder efter Discord, Vesktop, Equibop, browsere, kildemapper og buildværktøjer på din computer: i kendte mapper, blandt kørende programmer og i listen over installerede programmer i Windows. Resultatet bliver på din computer.

- GitHub: den nyeste version af MultiMessageCopy og dens filer, kildekoden til Vencord eller Equicord, også når du lader installationsprogrammet hente deres nyeste version, og det program, som disse projekter bruger til at forbinde Discord med deres build.
- npm-registret (registry.npmjs.org): pnpm og de pakker, Vencord eller Equicord skal bruge til deres build. Selve buildet kan hente flere filer, som disse projekter beder om.
- nodejs.org og GitHub: private kopier af Node.js og Git, kun hvis de mangler eller ikke passer, og kun efter du har sagt ja.
- GitHub og nodejs.org: de nyeste versioner af Vencord, Equicord, Vesktop, Equibop, Git og Node.js, når installationsprogrammet starter, når du søger igen eller tilføjer en mappe, og når det er færdigt med en opgave, for eksempel efter en vellykket opdatering. Det slår kun det op, som det fandt på denne computer.

Installationsprogrammet opbevarer sine data i mappen MultiMessageCopy i %APPDATA% og %LOCALAPPDATA%:

- kildemapperne, målene og versionerne, det har installeret, og dine indstillinger for installationsprogrammet
- den browser, du har bekræftet i browseropsætningen, med en kontrolsum af det build. Installationsprogrammet læser ingen browserdata
- logfiler med trin, mappestier og buildværktøjernes output. Mappestier kan indeholde dit Windows-brugernavn. Logfiler, der er ældre end 30 dage, slettes, næste gang installationsprogrammet kører.
- sikkerhedskopier af pluginmappen og af den indstillingsfil, hvor Vesktop eller Equibop gemmer den valgte mappe. Som standard beholdes de nyeste 10 sikkerhedskopier af pluginet for hver installation.
- kopier af de filer, du selv har ændret i en Vencord- eller Equicord-mappe, lavet før en opdatering af mappen. Som standard beholdes de nyeste 10 kopier af hver mappe.
- en log over hver ændring: mappen, commits samt navne og kontrolsummer på de ændrede filer. Sammen med en kopi af den tidligere build bruges den til at fortryde en afbrudt ændring. Kopien af builden slettes, når ændringen er færdig eller fortrudt. Af afsluttede ændringer beholdes som standard de 20 nyeste logge.
- diagnoserapporter, kun hvis du gemmer en. Brugernavne, mappestier, adresser og navne på filer, du har ændret, udelades. En diagnose spørger GitHub om den nyeste version og sender ikke andet.
- en kopi af installationsprogrammet, så pluginet kan starte det, og de private buildværktøjer

Logfiler og sikkerhedskopier indeholder ingen Discord-beskeder, og intet af dette uploades.

## Computer og browser

På computeren bruger mediedownload, PDF, billeder og installationsprogrammet et hjælpemodul, der kører uden for Discord-siden. Det accepterer kun Discords medieservere og GitHub som adresser.

I browseren findes der ikke et sådant hjælpemodul. Indstillinger og den seneste eksport opbevares i browserens lager for discord.com eller af udvidelsen, filer gemmes som almindelige downloads, og PDF, billeder og installationsprogrammet er ikke tilgængelige. Hvis du rydder browserdata for discord.com, slettes dette lager.

## Hvor længe data bliver, og hvordan du sletter dem

- "Privatliv og data" i pluginindstillingerne viser, hvad der er gemt. Der kan du slette de seneste eksporter, logfiler, sikkerhedskopier og midlertidige filer.
- "Privatliv og data" i installationsprogrammet gør det samme for logfiler, sikkerhedskopier, midlertidige filer og private buildværktøjer.
- Ændringslogge og diagnoserapporter kan også slettes i installationsprogrammet. Logge og sikkerhedskopier fra en uafsluttet ændring bliver, indtil du beslutter dig.
- Eksporterede filer, udklipsholderen og downloads bliver, indtil du sletter dem.
- Ved afinstallation fjernes pluginmappen, og klientmodden bygges uden pluginet. Pluginindstillinger, de seneste eksporter, installationsprogrammets data og kildemappen bliver, så du kan gå tilbage. Bagefter kan du slette %APPDATA%\MultiMessageCopy og %LOCALAPPDATA%\MultiMessageCopy.
- Hvis du har slået en skysynkronisering til i Vencord eller Equicord, kan pluginindstillinger være en del af den. Det styrer du i klientmodden.

## Spørgsmål og ændringer

Projektet modtager ikke dine beskeder, indstillinger eller eksporter og kan derfor ikke slå dem op, rette eller slette dem for dig. Kontakt Discord, GitHub eller andre om de data, de har.

Spørgsmål om MultiMessageCopy kan stilles på projektets issue-side på GitHub. Siden er offentlig, så skriv ikke private data eller beskeder der.

Dette dokument er en del af pluginet og ændres sammen med det. Version og dato vises øverst, og tidligere versioner kan læses i projektets historik på GitHub.

---

Denne fil laves ud fra `privacy/da.json`. Den samme tekst er en del af pluginet og installationsprogrammet og kan læses der uden internet.
