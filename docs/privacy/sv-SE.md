# MultiMessageCopy: Integritetspolicy

Version 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Det här dokumentet förklarar vilka data MultiMessageCopy arbetar med, vart de tar vägen och hur du tar bort dem. Det beskriver vad den publicerade källkoden gör.

## Vad dokumentet omfattar

MultiMessageCopy är ett projekt med öppen källkod som Eiris har publicerat på GitHub. Det har två delar: tillägget, som körs i Discord, Vesktop, Equibop eller din webbläsare, och installationsprogrammet för Windows med dess PowerShell-skript.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git och npm-registret tillhör andra. De behandlar data enligt sina egna regler, och det här dokumentet talar inte för dem.

MultiMessageCopy har ingen egen server och inget eget konto. Det innehåller ingen reklam, ingen analys och ingen spårning, och det skickar inte dina meddelanden eller inställningar till projektet.

## Vad tillägget läser i Discord

Tillägget arbetar bara med meddelanden som ditt Discord-konto redan kan se. Det läser dem när du markerar, kopierar, sparar som bild eller exporterar, eller när du öppnar något av dessa fönster. Det kan omfatta:

- meddelandenas text, tid, redigeringar, svar, vidarebefordrade meddelanden, fästa meddelanden och länkar
- namn, visningsnamn, smeknamn på servern, användar-ID:n och avatarer för personerna i chatten
- namn och ID:n för chatten eller kanalen, servern och nämnda roller
- bilagor, bilder, videor, klistermärken, emojier och förhandsvisningar av länkar
- reaktioner med antal, och omröstningar med svar och antal röster. Tillägget läser inte vem som har reagerat eller röstat.
- ditt eget användar-ID, för att markera dina meddelanden i en export

Äldre meddelanden läses in via Discord-appen med din vanliga Discord-inloggning. Tillägget läser eller sparar inte ditt lösenord eller din inloggningstoken.

Syftet är alltid den funktion du har startat. Markerade meddelanden ligger kvar i minnet tills du lämnar markeringen, stänger fönstret eller avslutar appen.

## Vad som sparas på din enhet

- Tilläggets inställningar: dina val, till exempel format, färger, språk och om namn döljs. Klientmodden, Vencord eller Equicord, sparar dem tillsammans med sina andra inställningar. Orden du skriver in för att dölja dem sparas inte.
- Senaste export: för varje chatt som du har exporterat fullständigt, kanalens ID, det nyaste meddelandets ID och tiden. Det gör "Nytt sedan" möjligt. Ingen meddelandetext sparas där.
- Urklipp: det du kopierar hamnar i systemets urklipp. Windows kan spara en urklippshistorik eller synkronisera den om du har aktiverat det.
- Exporterade filer: de sparas där du väljer. MultiMessageCopy har ingen lista över dem och tar aldrig bort dem.
- Tillfälliga filer på datorn: varje export skrivs först till en mapp vars namn börjar med mmc-work-export. Den kan innehålla exportens meddelanden, media och färdiga filer i läsbar form. Den tas bort när du stänger den färdiga exporten, när du avbryter och när exporten misslyckas. Efter en krasch tar nästa export bort den. Raderade data kan finnas kvar på en enhet tills de skrivs över. Den äldre PowerShell-uppdateringen använder en mapp som börjar med mmc-update.

## När data lämnar din enhet

Allt är inte lokalt. De här anslutningarna finns:

- Discord (discord.com): inläsning av äldre meddelanden för "Markera alla" och för exporter. Discord ser vilken kanal som efterfrågas, precis som när du bläddrar uppåt i en chatt.
- Discords medieservrar (cdn.discordapp.com, media.discordapp.net och liknande): hämtning av filer om du aktiverar mediehämtning, och av bilder för att skapa PDF-filer och bilder.
- GitHub (github.com, api.github.com, raw.githubusercontent.com och dess hämtningsservrar): sökning efter uppdateringar när appen startar, om det är aktiverat, och alltid när du öppnar tilläggets inställningar eller söker efter uppdateringar. Uppdateringar och installationsprogrammet hämtas också därifrån.

Varje server du ansluter till ser din IP-adress, tiden och tekniska uppgifter som programmets namn. MultiMessageCopy lägger inte till några namn, inget meddelandeinnehåll och inget eget ID i förfrågningar till GitHub. GitHub visar projektet hur ofta en fil har hämtats, men inte av vem.

En exporterad HTML-fil kan också kontakta Discord: om du inte hämtade medierna läser webbläsaren in bilder från Discords servrar när någon öppnar filen. PDF-, Word- och Excel-filer och exporter med hämtade medier innehåller sina bilder eller bara länkar.

## Andras meddelanden

En export eller kopia innehåller oftast personuppgifter om andra. Du bestämmer vad du sparar, var du förvarar det och vem du ger det till, och du ansvarar för det. Beroende på var du bor och vad du använder det till kan dataskyddsregler, upphovsrätt, sekretess och Discords villkor gälla.

- Exportera bara det du behöver och ta bort det när du inte längre behöver det.
- Fråga de berörda personerna innan du lämnar vidare eller publicerar deras meddelanden.
- Exporter skyddas inte med lösenord. HTML-filer är krypterade så att ändringar märks, men nyckeln finns i filen. Alla som har en fil kan läsa den.

## Dölja namn

"Dölj namn" ersätter kända namn, ID:n, avatarer, Discord-länkar och filnamn samt orden du lägger till. Det sker på din enhet, innan något kopieras eller sparas.

Det är en hjälp, ingen garanti för anonymitet. Smeknamn som tillägget inte känner till, mycket korta namn, skrivstil, tider, bilder, andra länkar och själva innehållet kan fortfarande visa vem någon är. Kontrollera alltid resultatet innan du delar det.

## Installationsprogram och uppdateringar

Installationsprogrammet och skripten läser inte Discord-meddelanden. De letar efter Discord, Vesktop, Equibop, webbläsare, källmappar och byggverktyg på din dator: i kända mappar, bland program som körs och i listan över installerade program i Windows. Resultatet stannar på din dator.

- GitHub: den nyaste versionen av MultiMessageCopy och dess filer, källkoden till Vencord eller Equicord, även när du låter installationsprogrammet hämta deras nyaste version, och programmet som dessa projekt använder för att ansluta Discord till sitt bygge.
- npm-registret (registry.npmjs.org): pnpm och de paket som Vencord eller Equicord behöver för sitt bygge. Själva bygget kan läsa in fler filer som dessa projekt begär.
- nodejs.org och GitHub: privata kopior av Node.js och Git, bara om de saknas eller inte passar och bara efter att du har sagt ja.
- GitHub och nodejs.org: de senaste versionerna av Vencord, Equicord, Vesktop, Equibop, Git och Node.js, när installationsprogrammet startar, när du söker igen eller lägger till en mapp och när en uppgift är klar, till exempel efter en lyckad uppdatering. Det slår bara upp det som det hittade på den här datorn.

Installationsprogrammet förvarar sina data i mappen MultiMessageCopy i %APPDATA% och %LOCALAPPDATA%:

- källmapparna, målen och versionerna som det har installerat, och dina inställningar för installationsprogrammet
- webbläsaren som du bekräftade i webbläsarinställningen, med en kontrollsumma för det bygget. Installationsprogrammet läser inga webbläsardata
- loggar med stegen, mappsökvägar och byggverktygens utdata. Mappsökvägar kan innehålla ditt användarnamn i Windows. Loggar som är äldre än 30 dagar tas bort nästa gång installationsprogrammet körs.
- säkerhetskopior av tilläggets mapp och av inställningsfilen där Vesktop eller Equibop sparar den valda mappen. Som standard behålls de 10 nyaste säkerhetskopiorna av tillägget för varje installation.
- kopior av filerna du själv har ändrat i en Vencord- eller Equicord-mapp, gjorda före en uppdatering av mappen. Som standard behålls de 10 senaste kopiorna för varje mapp.
- en logg över varje ändring: mappen, commitarna samt namn och kontrollsummor för filerna som ändras. Tillsammans med en kopia av det tidigare bygget används den för att ångra en avbruten ändring. Kopian av bygget raderas när ändringen är klar eller ångrad. Av klara ändringar behålls som standard de 20 senaste loggarna.
- diagnosrapporter, bara om du sparar en. Användarnamn, mappsökvägar, adresser och namn på filer du har ändrat utelämnas. En diagnos frågar GitHub efter den senaste versionen och skickar inget annat.
- en kopia av installationsprogrammet, så att tillägget kan starta det, och de privata byggverktygen

Loggar och säkerhetskopior innehåller inga Discord-meddelanden, och inget av detta laddas upp.

## Dator och webbläsare

På datorn använder mediehämtning, PDF, bilder och installationsprogrammet en hjälpmodul som körs utanför Discord-sidan. Den godtar bara Discords medieservrar och GitHub som adresser.

I webbläsaren finns ingen sådan hjälpmodul. Inställningar och den senaste exporten förvaras i webbläsarens lagring för discord.com eller av webbläsartillägget, filer sparas som vanliga hämtningar, och PDF, bilder och installationsprogrammet är inte tillgängliga. Om du rensar webbläsardata för discord.com tas den lagringen bort.

## Hur länge data finns kvar och hur du tar bort dem

- "Integritet och data" i tilläggets inställningar visar vad som är sparat. Där kan du ta bort de senaste exporterna, loggar, säkerhetskopior och temporära filer.
- "Integritet och data" i installationsprogrammet gör samma sak för loggar, säkerhetskopior, temporära filer och privata byggverktyg.
- Ändringsloggar och diagnosrapporter kan också raderas i installationsprogrammet. Loggar och säkerhetskopior från en oavslutad ändring finns kvar tills du bestämmer dig.
- Exporterade filer, urklipp och hämtningar finns kvar tills du tar bort dem.
- Vid avinstallation tas tilläggets mapp bort och klientmodden byggs utan det. Tilläggets inställningar, de senaste exporterna, installationsprogrammets data och källmappen finns kvar, så att du kan gå tillbaka. Efteråt kan du ta bort %APPDATA%\MultiMessageCopy och %LOCALAPPDATA%\MultiMessageCopy.
- Om du har aktiverat molnsynkronisering i Vencord eller Equicord kan tilläggets inställningar ingå i den. Det styr du i klientmodden.

## Frågor och ändringar

Projektet tar inte emot dina meddelanden, inställningar eller exporter och kan därför inte slå upp, rätta eller ta bort dem åt dig. Kontakta Discord, GitHub eller andra om de data de har.

Frågor om MultiMessageCopy kan ställas på projektets ärendesida på GitHub. Sidan är offentlig, så lägg inte upp privata data eller meddelanden där.

Det här dokumentet är en del av tillägget och ändras tillsammans med det. Version och datum visas högst upp, och tidigare versioner kan läsas i kodförrådets historik.

---

Den här filen skapas från `privacy/sv-SE.json`. Samma text ingår i tillägget och installationsprogrammet och kan läsas där utan internet.
