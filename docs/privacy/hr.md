# MultiMessageCopy: Pravila o privatnosti

Verzija 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Ovaj dokument objašnjava s kojim podacima radi MultiMessageCopy, kamo ti podaci odlaze i kako ih izbrisati. Opisuje što radi objavljeni izvorni kod.

## Što obuhvaća ovaj dokument

MultiMessageCopy je projekt otvorenog koda koji Eiris objavljuje na GitHubu. Ima dva dijela: dodatak, koji radi u Discordu, Vesktopu, Equibopu ili tvojem pregledniku, i instalacijski program za Windows s pripadajućim PowerShell skriptama.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git i registar npm pripadaju drugima. Oni obrađuju podatke prema vlastitim pravilima, a ovaj dokument ne govori u njihovo ime.

MultiMessageCopy nema vlastiti poslužitelj ni račun. Ne sadrži oglase, analitiku ni praćenje i ne šalje projektu tvoje poruke ni postavke.

## Što dodatak čita u Discordu

Dodatak radi samo s porukama koje tvoj Discord račun već može vidjeti. Čita ih kada odabireš, kopiraš, spremaš kao sliku ili izvoziš te kada otvoriš jedan od tih prozora. To može uključivati:

- tekst poruka, njihovo vrijeme, izmjene, odgovore, proslijeđene poruke, prikvačene poruke i poveznice
- imena, prikazana imena, nadimke na poslužitelju, ID-ove korisnika i avatare osoba u razgovoru
- nazive i ID-ove razgovora ili kanala, poslužitelja i spomenutih uloga
- privitke, slike, videozapise, naljepnice, emojije i preglede poveznica
- reakcije s njihovim brojem te ankete s odgovorima i brojem glasova. Dodatak ne čita tko je reagirao ili glasao.
- tvoj vlastiti ID korisnika, kako bi tvoje poruke u izvozu bile označene

Starije poruke učitavaju se putem aplikacije Discord s tvojom uobičajenom prijavom. Dodatak ne čita i ne sprema tvoju lozinku ni token za prijavu.

Svrha je uvijek funkcija koju pokreneš. Odabrane poruke ostaju u memoriji dok ne napustiš odabir, zatvoriš prozor ili ugasiš aplikaciju.

## Što se sprema na tvoj uređaj

- Postavke dodatka: tvoji odabiri, na primjer format, boje, jezik i skrivanje imena. Mod klijenta, Vencord ili Equicord, sprema ih zajedno sa svojim ostalim postavkama. Riječi koje upišeš za skrivanje ne spremaju se.
- Posljednji izvoz: za svaki razgovor izvezen u cijelosti ID kanala, ID najnovije poruke i vrijeme. To omogućuje „Novo od”. Ondje se ne sprema tekst poruka.
- Međuspremnik: ono što kopiraš odlazi u međuspremnik sustava. Windows može čuvati povijest međuspremnika ili je sinkronizirati ako je to uključeno.
- Izvezene datoteke: spremaju se ondje gdje odabereš. MultiMessageCopy ne vodi njihov popis i nikada ih ne briše.
- Privremene datoteke na računalu: svaki se izvoz najprije zapisuje u mapu čije ime počinje s mmc-work-export. Može sadržavati poruke, medije i gotove datoteke tog izvoza u čitljivom obliku. Uklanja se kad zatvoriš gotov izvoz, kad odustaneš i kad izvoz ne uspije. Nakon rušenja uklanja je sljedeći izvoz. Izbrisani podaci mogu ostati na disku dok se ne prebrišu. Stariji PowerShell program za ažuriranje koristi mapu koja počinje s mmc-update.

## Kada podaci napuštaju tvoj uređaj

Nije sve lokalno. Postoje ove veze:

- Discord (discord.com): učitavanje starijih poruka za „Odaberi sve” i za izvoze. Discord vidi koji se kanal traži, kao i kada se u razgovoru pomičeš prema gore.
- Discordovi poslužitelji za medije (cdn.discordapp.com, media.discordapp.net i slični): preuzimanje datoteka ako uključiš preuzimanje medija te slika za izradu PDF-a i slika.
- GitHub (github.com, api.github.com, raw.githubusercontent.com i njegovi poslužitelji za preuzimanje): provjera ažuriranja pri pokretanju aplikacije, ako je uključena, i uvijek kada otvoriš postavke dodatka ili tražiš ažuriranja. Odande se preuzimaju i ažuriranja i instalacijski program.

Svaki poslužitelj s kojim se povežeš vidi tvoju IP adresu, vrijeme i tehničke pojedinosti poput naziva programa. MultiMessageCopy zahtjevima prema GitHubu ne dodaje imena, sadržaj poruka ni vlastiti identifikator. GitHub projektu pokazuje koliko je puta datoteka preuzeta, ali ne i tko ju je preuzeo.

I izvezena HTML datoteka može kontaktirati Discord: ako mediji nisu preuzeti, preglednik učitava slike s Discordovih poslužitelja kada netko otvori datoteku. PDF, Word i Excel datoteke te izvozi s preuzetim medijima sadrže svoje slike ili samo poveznice.

## Poruke drugih osoba

Izvoz ili kopija obično sadrži osobne podatke drugih osoba. Ti odlučuješ što spremaš, gdje to čuvaš i kome daješ, i za to odgovaraš. Ovisno o tome gdje živiš i za što to koristiš, mogu se primjenjivati zaštita podataka, autorsko pravo, povjerljivost i Discordovi uvjeti.

- Izvezi samo ono što ti treba i izbriši to kada ti više ne treba.
- Pitaj osobe kojih se to tiče prije nego što proslijediš ili objaviš njihove poruke.
- Izvozi nisu zaštićeni lozinkom. HTML datoteke šifrirane su tako da se izmjene primijete, ali ključ je u datoteci. Svatko tko ima datoteku može je pročitati.

## Skrivanje imena

„Sakrij imena” zamjenjuje poznata imena, ID-ove, avatare, Discord poveznice i nazive datoteka te riječi koje dodaš. Radi na tvojem uređaju, prije nego što se bilo što kopira ili spremi.

To je pomoć, a ne jamstvo anonimnosti. Nadimci koje dodatak ne poznaje, vrlo kratka imena, stil pisanja, vremena, slike, druge poveznice i sam sadržaj i dalje mogu otkriti tko je netko. Uvijek provjeri rezultat prije dijeljenja.

## Instalacijski program i ažuriranja

Instalacijski program i skripte ne čitaju Discord poruke. Na računalu traže Discord, Vesktop, Equibop, preglednike, izvorne mape i alate za izgradnju: u poznatim mapama, među pokrenutim programima i na popisu instaliranih programa u sustavu Windows. Rezultat ostaje na tvojem računalu.

- GitHub: najnovija verzija programa MultiMessageCopy i njezine datoteke, izvorni kod za Vencord ili Equicord, i kada instalacijskom programu prepustiš dohvaćanje njihove najnovije verzije, te program kojim ti projekti povezuju Discord sa svojom izgradnjom.
- Registar npm (registry.npmjs.org): pnpm i paketi koje Vencord ili Equicord trebaju za izgradnju. Sama izgradnja može učitati i druge datoteke koje ti projekti zatraže.
- nodejs.org i GitHub: privatne kopije programa Node.js i Git, samo ako nedostaju ili ne odgovaraju i samo nakon tvojeg pristanka.
- GitHub i nodejs.org: najnovije verzije programa Vencord, Equicord, Vesktop, Equibop, Git i Node.js, pri pokretanju instalacijskog programa, kada ponovno tražiš ili dodaš mapu i nakon završetka zadatka, na primjer nakon uspješnog ažuriranja. Traži samo ono što je našao na ovom računalu.

Instalacijski program čuva svoje podatke u mapi MultiMessageCopy unutar %APPDATA% i %LOCALAPPDATA%:

- izvorne mape, odredišta i verzije koje je instalirao te tvoje postavke instalacijskog programa
- preglednik koji si potvrdio u postavljanju preglednika, s kontrolnim zbrojem tog builda. Instalacijski program ne čita podatke preglednika
- zapisnike s koracima, putanjama mapa i ispisom alata za izgradnju. Putanje mogu sadržavati tvoje korisničko ime za Windows. Zapisnici stariji od 30 dana brišu se pri sljedećem pokretanju instalacijskog programa.
- sigurnosne kopije mape dodatka i datoteke postavki u kojoj Vesktop ili Equibop čuva odabranu mapu. Prema zadanim postavkama za svaku se instalaciju čuva 10 najnovijih sigurnosnih kopija dodatka.
- kopije datoteka koje si promijenio/la u mapi Vencord ili Equicord, napravljene prije ažuriranja te mape. Prema zadanim postavkama čuva se najnovijih 10 kopija svake mape.
- zapis svake promjene: mapa, commitovi te nazivi i kontrolni zbrojevi datoteka koje mijenja. Zajedno s kopijom prethodne izrade služi za poništavanje prekinute promjene. Kopija izrade briše se kad je promjena dovršena ili poništena. Od dovršenih promjena zadano se čuva 20 najnovijih zapisa.
- dijagnostička izvješća, samo ako ga spremiš. Korisnička imena, putanje mapa, adrese i nazivi datoteka koje si promijenio izostavljaju se. Dijagnostika pita GitHub za najnoviju verziju i ne šalje ništa drugo.
- kopiju instalacijskog programa, kako bi ga dodatak mogao pokrenuti, i privatne alate za izgradnju

Zapisnici i sigurnosne kopije ne sadrže Discord poruke i ništa se od toga nikamo ne šalje.

## Računalo i preglednik

Na računalu preuzimanje medija, PDF, slike i instalacijski program koriste pomoćni modul koji radi izvan Discordove stranice. Kao adrese prihvaća samo Discordove poslužitelje za medije i GitHub.

U pregledniku nema takvog modula. Postavke i posljednji izvoz čuvaju se u pohrani preglednika za discord.com ili u proširenju, datoteke se spremaju kao obična preuzimanja, a PDF, izrada slika i instalacijski program nisu dostupni. Brisanjem podataka preglednika za discord.com briše se i ta pohrana.

## Koliko dugo podaci ostaju i kako ih izbrisati

- „Privatnost i podaci” u postavkama dodatka prikazuje što je spremljeno. Ondje možeš izbrisati posljednje izvoze, zapisnike, sigurnosne kopije i privremene datoteke.
- „Privatnost i podaci” u instalacijskom programu čini isto za zapisnike, sigurnosne kopije, privremene datoteke i privatne alate za izgradnju.
- Zapisi promjena i dijagnostička izvješća mogu se izbrisati i u instalacijskom programu. Zapisi i sigurnosne kopije nedovršene promjene ostaju dok ne odlučiš.
- Izvezene datoteke, međuspremnik i preuzimanja ostaju dok ih ne izbrišeš.
- Deinstalacija uklanja mapu dodatka i izgrađuje mod klijenta bez njega. Postavke dodatka, posljednji izvozi, podaci instalacijskog programa i izvorna mapa ostaju kako bi se moglo vratiti natrag. Nakon toga možeš izbrisati %APPDATA%\MultiMessageCopy i %LOCALAPPDATA%\MultiMessageCopy.
- Ako je u Vencordu ili Equicordu uključena sinkronizacija u oblaku, postavke dodatka mogu biti njezin dio. Time upravljaš u modu klijenta.

## Pitanja i izmjene

Projekt ne prima tvoje poruke, postavke ni izvoze pa ih ne može potražiti, ispraviti ni izbrisati umjesto tebe. Za podatke koje imaju Discord, GitHub ili drugi obrati se njima.

Pitanja o programu MultiMessageCopy mogu se postaviti na stranici s prijavama projekta na GitHubu. Ta je stranica javna, stoga ondje ne objavljuj privatne podatke ni poruke.

Ovaj je dokument dio dodatka i mijenja se s njim. Verzija i datum navedeni su na vrhu, a ranije verzije mogu se pročitati u povijesti repozitorija.

---

Ova se datoteka stvara iz `privacy/hr.json`. Isti tekst dio je dodatka i instalacijskog programa i ondje se može pročitati bez interneta.
