# MultiMessageCopy: Politica de confidențialitate

Versiunea 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Acest document explică cu ce date lucrează MultiMessageCopy, unde ajung ele și cum le ștergi. Descrie ceea ce face codul sursă publicat.

## Ce acoperă acest document

MultiMessageCopy este un proiect open source publicat de Eiris pe GitHub. Are două părți: pluginul, care rulează în Discord, Vesktop, Equibop sau în browserul tău, și programul de instalare pentru Windows cu scripturile sale PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git și registrul npm aparțin altora. Ei prelucrează datele după propriile reguli, iar acest document nu vorbește în numele lor.

MultiMessageCopy nu are server sau cont propriu. Nu conține publicitate, analiză de utilizare sau urmărire și nu trimite proiectului mesajele sau setările tale.

## Ce citește pluginul în Discord

Pluginul lucrează doar cu mesaje pe care contul tău Discord le poate vedea deja. Le citește când selectezi, copiezi, salvezi ca imagine sau exporți ori când deschizi una dintre aceste ferestre. Pot fi incluse:

- textul mesajelor, ora, editările, răspunsurile, mesajele redirecționate, mesajele fixate și linkurile
- numele, numele afișate, poreclele de pe server, ID-urile de utilizator și avatarele persoanelor din chat
- numele și ID-urile chatului sau canalului, ale serverului și ale rolurilor menționate
- atașamente, imagini, videoclipuri, stickere, emoji și previzualizări de linkuri
- reacțiile cu numărul lor și sondajele cu răspunsurile și numărul de voturi. Pluginul nu citește cine a reacționat sau a votat.
- propriul tău ID de utilizator, pentru a marca mesajele tale într-un export

Mesajele mai vechi sunt încărcate prin aplicația Discord cu autentificarea ta Discord obișnuită. Pluginul nu citește și nu salvează parola sau tokenul tău de autentificare.

Scopul este întotdeauna funcția pe care ai pornit-o. Mesajele selectate rămân în memorie până când părăsești selecția, închizi fereastra sau oprești aplicația.

## Ce se salvează pe dispozitivul tău

- Setările pluginului: alegerile tale, de exemplu formatul, culorile, limba și dacă numele sunt ascunse. Modul clientului, Vencord sau Equicord, le salvează împreună cu celelalte setări ale sale. Cuvintele pe care le introduci pentru a fi ascunse nu se salvează.
- Ultimul export: pentru fiecare chat exportat complet, ID-ul canalului, ID-ul celui mai nou mesaj și ora. Astfel este posibil „Noi din”. Acolo nu se salvează text din mesaje.
- Clipboard: ce copiezi ajunge în clipboardul sistemului tău. Windows poate păstra un istoric al clipboardului sau îl poate sincroniza, dacă ai activat acest lucru.
- Fișiere exportate: se salvează acolo unde alegi tu. MultiMessageCopy nu ține o listă a lor și nu le șterge niciodată.
- Fișiere temporare pe computer: fiecare export este scris mai întâi într-un folder al cărui nume începe cu mmc-work-export. Acesta poate conține mesajele, fișierele media și fișierele finalizate ale exportului în formă lizibilă. Este eliminat când închizi exportul finalizat, când anulezi și când exportul eșuează. După o blocare, următorul export îl elimină. Datele șterse pot rămâne pe o unitate până când sunt suprascrise. Programul de actualizare PowerShell mai vechi folosește un folder care începe cu mmc-update.

## Când părăsesc datele dispozitivul tău

Nu totul este local. Există aceste conexiuni:

- Discord (discord.com): încărcarea mesajelor mai vechi pentru „Selectează tot” și pentru exporturi. Discord vede ce canal este cerut, ca atunci când derulezi în sus într-un chat.
- Serverele media Discord (cdn.discordapp.com, media.discordapp.net și similare): descărcarea fișierelor dacă activezi descărcarea conținutului media și a imaginilor pentru crearea de PDF și imagini.
- GitHub (github.com, api.github.com, raw.githubusercontent.com și serverele sale de descărcare): verificarea actualizărilor la pornirea aplicației, dacă este activată, și de fiecare dată când deschizi setările pluginului sau cauți actualizări. Actualizările și programul de instalare se descarcă tot de acolo.

Fiecare server la care te conectezi vede adresa ta IP, ora și detalii tehnice precum numele programului. MultiMessageCopy nu adaugă nume, conținut de mesaje sau un identificator propriu la cererile către GitHub. GitHub arată proiectului de câte ori a fost descărcat un fișier, dar nu de către cine.

Și un fișier HTML exportat poate contacta Discord: dacă nu ai descărcat conținutul media, browserul încarcă imaginile de pe serverele Discord când cineva deschide fișierul. Fișierele PDF, Word și Excel și exporturile cu conținut media descărcat conțin imaginile lor sau doar linkuri.

## Mesajele altor persoane

Un export sau o copie conține de obicei date personale ale altor persoane. Tu decizi ce salvezi, unde păstrezi și cui dai mai departe și ești responsabil pentru asta. În funcție de locul în care trăiești și de scopul folosirii, se pot aplica protecția datelor, drepturile de autor, confidențialitatea și condițiile Discord.

- Exportă doar ce îți trebuie și șterge când nu mai ai nevoie.
- Întreabă persoanele vizate înainte de a transmite sau publica mesajele lor.
- Exporturile nu sunt protejate cu parolă. Fișierele HTML sunt criptate pentru ca modificările să fie observate, dar cheia se află în fișier. Oricine are un fișier îl poate citi.

## Ascunderea numelor

„Ascunde numele” înlocuiește numele cunoscute, ID-urile, avatarele, linkurile Discord și numele de fișiere, precum și cuvintele pe care le adaugi. Funcționează pe dispozitivul tău, înainte ca ceva să fie copiat sau salvat.

Este un ajutor, nu o garanție a anonimatului. Poreclele pe care pluginul nu le cunoaște, numele foarte scurte, stilul de scriere, orele, imaginile, alte linkuri și conținutul în sine pot arăta în continuare cine este cineva. Verifică întotdeauna rezultatul înainte de a-l distribui.

## Programul de instalare și actualizările

Programul de instalare și scripturile nu citesc mesaje Discord. Ele caută Discord, Vesktop, Equibop, browsere, foldere sursă și instrumente de compilare pe computerul tău: în foldere cunoscute, printre programele care rulează și în lista programelor instalate din Windows. Rezultatul rămâne pe computerul tău.

- GitHub: cea mai nouă versiune MultiMessageCopy și fișierele ei, codul sursă Vencord sau Equicord, inclusiv când ceri programului de instalare să le aducă cea mai nouă versiune, și programul cu care aceste proiecte conectează Discord la compilarea lor.
- Registrul npm (registry.npmjs.org): pnpm și pachetele de care Vencord sau Equicord au nevoie pentru compilare. Compilarea însăși poate încărca alte fișiere cerute de aceste proiecte.
- nodejs.org și GitHub: copii private Node.js și Git, doar dacă lipsesc sau nu se potrivesc și doar după ce ai fost de acord.
- GitHub și nodejs.org: cele mai noi versiuni Vencord, Equicord, Vesktop, Equibop, Git și Node.js, la pornirea programului de instalare, când cauți din nou sau adaugi un folder și după încheierea unei sarcini, de exemplu după o actualizare reușită. Acesta caută doar ce a găsit pe acest computer.

Programul de instalare își păstrează datele în folderul MultiMessageCopy din %APPDATA% și %LOCALAPPDATA%:

- folderele sursă, destinațiile și versiunile instalate, precum și setările tale pentru programul de instalare
- browserul pe care l-ai confirmat în configurarea browserului, cu o sumă de control a acelui build. Programul de instalare nu citește date ale browserului
- jurnale cu pașii, căile folderelor și mesajele instrumentelor de compilare. Căile pot conține numele tău de utilizator Windows. Jurnalele mai vechi de 30 de zile se șterg la următoarea pornire a programului de instalare.
- copii de rezervă ale folderului pluginului și ale fișierului de setări în care Vesktop sau Equibop păstrează folderul ales. Implicit se păstrează cele mai noi 10 copii de rezervă ale pluginului pentru fiecare instalare.
- copii ale fișierelor pe care le-ai modificat chiar tu într-un dosar Vencord sau Equicord, făcute înainte de o actualizare a acelui dosar. În mod implicit se păstrează cele mai noi 10 copii ale fiecărui dosar.
- un jurnal al fiecărei modificări: folderul, commiturile și numele și sumele de control ale fișierelor modificate. Împreună cu o copie a compilării anterioare, servește la anularea unei modificări întrerupte. Copia compilării este ștearsă când modificarea se încheie sau este anulată. Din modificările încheiate se păstrează implicit cele mai noi 20 de jurnale.
- rapoarte de diagnostic, doar dacă salvezi unul. Numele de utilizator, căile folderelor, adresele și numele fișierelor modificate de tine sunt omise. Un diagnostic întreabă GitHub de cea mai nouă versiune și nu trimite altceva.
- o copie a programului de instalare, pentru ca pluginul să îl poată porni, și instrumentele de compilare private

Jurnalele și copiile de rezervă nu conțin mesaje Discord și nimic din toate acestea nu este încărcat pe internet.

## Desktop și browser

Pe desktop, descărcările media, PDF-urile, imaginile și programul de instalare folosesc o componentă ajutătoare care rulează în afara paginii Discord. Aceasta acceptă ca adrese doar serverele media Discord și GitHub.

În browser această componentă nu există. Setările și ultimul export se păstrează în spațiul de stocare al browserului pentru discord.com sau de către extensie, fișierele se salvează ca descărcări normale, iar PDF, crearea de imagini și programul de instalare nu sunt disponibile. Ștergerea datelor browserului pentru discord.com șterge și acest spațiu.

## Cât timp rămân datele și cum le ștergi

- „Confidențialitate și date” din setările pluginului arată ce este salvat. Acolo poți șterge ultimele exporturi, jurnalele, copiile de rezervă și fișierele temporare.
- „Confidențialitate și date” din programul de instalare face același lucru pentru jurnale, copii de rezervă, fișiere temporare și instrumente de compilare private.
- Jurnalele de modificări și rapoartele de diagnostic pot fi șterse și în programul de instalare. Jurnalele și copiile de rezervă ale unei modificări neterminate rămân până când decizi.
- Fișierele exportate, clipboardul și descărcările rămân până când le ștergi.
- Dezinstalarea șterge folderul pluginului și compilează modul clientului fără el. Setările pluginului, ultimele exporturi, datele programului de instalare și folderul sursă rămân, ca să poți reveni. Apoi poți șterge %APPDATA%\MultiMessageCopy și %LOCALAPPDATA%\MultiMessageCopy.
- Dacă ai activat o sincronizare în cloud în Vencord sau Equicord, setările pluginului pot face parte din ea. Controlezi asta în modul clientului.

## Întrebări și modificări

Proiectul nu primește mesajele, setările sau exporturile tale, așa că nu le poate consulta, corecta sau șterge pentru tine. Pentru datele deținute de Discord, GitHub sau alții, contactează-i pe ei.

Întrebările despre MultiMessageCopy pot fi puse pe pagina de probleme a proiectului pe GitHub. Pagina este publică, deci nu publica acolo date private sau mesaje.

Acest document face parte din plugin și se schimbă odată cu el. Versiunea și data apar sus, iar versiunile anterioare pot fi citite în istoricul depozitului.

---

Acest fișier este generat din `privacy/ro.json`. Același text face parte din plugin și din programul de instalare și poate fi citit acolo fără internet.
