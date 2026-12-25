# MultiMessageCopy: Adatvédelmi nyilatkozat

1.7 verzió · 2026-12-25

[English](../../PRIVACY.md)

Ez a dokumentum elmagyarázza, milyen adatokkal dolgozik a MultiMessageCopy, hová kerülnek ezek az adatok, és hogyan törölheted őket. Azt írja le, amit a közzétett forráskód csinál.

## Mire vonatkozik ez a dokumentum

A MultiMessageCopy egy nyílt forráskódú projekt, amelyet Eiris tett közzé a GitHubon. Két részből áll: a bővítményből, amely a Discord, a Vesktop, az Equibop vagy a böngésződ belsejében fut, és a Windowshoz készült telepítőből a hozzá tartozó PowerShell-szkriptekkel.

A Discord, a Vencord, az Equicord, a Vesktop, az Equibop, a GitHub, a Node.js, a Git és az npm-regiszter másoké. Ők a saját szabályaik szerint kezelik az adatokat, és ez a dokumentum nem beszél a nevükben.

A MultiMessageCopynak nincs saját szervere és nincs saját fiókja. Nem tartalmaz reklámot, elemzést vagy követést, és nem küldi el az üzeneteidet vagy a beállításaidat a projektnek.

## Mit olvas a bővítmény a Discordban

A bővítmény csak olyan üzenetekkel dolgozik, amelyeket a Discord-fiókod már láthat. Akkor olvassa őket, amikor kijelölsz, másolsz, képként mentesz vagy exportálsz, illetve amikor megnyitod ezen ablakok egyikét. Ide tartozhatnak:

- az üzenetek szövege, ideje, szerkesztései, a válaszok, a továbbított üzenetek, a kitűzött üzenetek és a hivatkozások
- a csevegésben részt vevők neve, megjelenített neve, szerverbeceneve, felhasználói azonosítója és avatárja
- a csevegés vagy csatorna, a szerver és a megemlített szerepkörök neve és azonosítója
- mellékletek, képek, videók, matricák, emojik és hivatkozás-előnézetek
- a reakciók és számuk, valamint a szavazások a válaszokkal és a szavazatok számával. A bővítmény nem olvassa ki, ki reagált vagy szavazott.
- a saját felhasználói azonosítód, hogy megjelölhesse az üzeneteidet az exportban

A régebbi üzenetek a Discord alkalmazáson keresztül, a szokásos Discord-bejelentkezéseddel töltődnek be. A bővítmény nem olvassa és nem menti a jelszavadat vagy a bejelentkezési tokenedet.

A cél mindig az a funkció, amelyet elindítottál. A kijelölt üzenetek addig maradnak a memóriában, amíg ki nem lépsz a kijelölésből, be nem zárod az ablakot, vagy ki nem lépsz az alkalmazásból.

## Mi tárolódik az eszközödön

- A bővítmény beállításai: a választásaid, például a formátum, a színek, a nyelv és a nevek elrejtése. A kliensmod, a Vencord vagy az Equicord, a többi beállításával együtt menti őket. Az elrejtéshez megadott szavak nem kerülnek mentésre.
- Utolsó export: minden teljesen exportált csevegésnél a csatorna azonosítója, a legújabb üzenet azonosítója és az időpont. Ez teszi lehetővé az „Új ezóta” funkciót. Üzenetszöveg nem tárolódik ott.
- Vágólap: amit másolsz, a rendszered vágólapjára kerül. A Windows megőrizheti a vágólap előzményeit, vagy szinkronizálhatja őket, ha ezt bekapcsoltad.
- Exportált fájlok: oda kerülnek, ahová választod. A MultiMessageCopy nem vezet róluk listát, és soha nem törli őket.
- Ideiglenes fájlok a számítógépen: minden export először egy olyan mappába kerül, amelynek neve mmc-work-export kezdetű. Olvasható formában tartalmazhatja az export üzeneteit, médiafájljait és kész fájljait. Törlődik, amikor bezárod a kész exportot, amikor megszakítod, és amikor az export sikertelen. Összeomlás után a következő export törli. A törölt adatok a meghajtón maradhatnak, amíg felül nem íródnak. A régebbi PowerShell-frissítő egy mmc-update kezdetű mappát használ.

## Mikor hagyják el adatok az eszközödet

Nem minden helyi. Ezek a kapcsolatok léteznek:

- Discord (discord.com): régebbi üzenetek betöltése az „Összes kijelölése” funkcióhoz és az exportokhoz. A Discord látja, melyik csatornát kérik le, ugyanúgy, mint amikor felfelé görgetsz egy csevegésben.
- A Discord médiaszerverei (cdn.discordapp.com, media.discordapp.net és hasonlók): fájlok letöltése, ha bekapcsolod a médialetöltést, valamint képek letöltése a PDF- és képkészítéshez.
- GitHub (github.com, api.github.com, raw.githubusercontent.com és a letöltési szerverei): a frissítések keresése az alkalmazás indulásakor, ha be van kapcsolva, és mindig, amikor megnyitod a bővítmény beállításait, vagy frissítést keresel. A frissítések és a telepítő is onnan töltődnek le.

Minden szerver, amelyhez csatlakozol, látja az IP-címedet, az időpontot és olyan technikai részleteket, mint a program neve. A MultiMessageCopy nem ad hozzá neveket, üzenettartalmat vagy saját azonosítót a GitHubnak küldött kérésekhez. A GitHub megmutatja a projektnek, hányszor töltöttek le egy fájlt, de azt nem, hogy ki.

Egy exportált HTML-fájl is kapcsolatba léphet a Discorddal: ha nem töltötted le a médiát, a böngésző a Discord szervereiről tölti be a képeket, amikor valaki megnyitja a fájlt. A PDF-, Word- és Excel-fájlok, valamint a letöltött médiát tartalmazó exportok a képeiket vagy csak hivatkozásokat tartalmaznak.

## Mások üzenetei

Egy export vagy másolat általában mások személyes adatait is tartalmazza. Te döntöd el, mit mentesz, hol tartod, és kinek adod oda, és te felelsz érte. Attól függően, hol élsz és mire használod, vonatkozhat rá az adatvédelmi jog, a szerzői jog, a titoktartás és a Discord feltételei.

- Csak azt exportáld, amire szükséged van, és töröld, ha már nem kell.
- Kérdezd meg az érintetteket, mielőtt továbbadod vagy közzéteszed az üzeneteiket.
- Az exportokat nem védi jelszó. A HTML-fájlok titkosítva vannak, hogy a módosítások kiderüljenek, de a kulcs a fájlban van. Bárki elolvashatja a fájlt, akinek megvan.

## Nevek elrejtése

A „Nevek elrejtése” lecseréli az ismert neveket, azonosítókat, avatárokat, Discord-hivatkozásokat és fájlneveket, valamint az általad megadott szavakat. Az eszközödön működik, mielőtt bármi másolásra vagy mentésre kerülne.

Ez segítség, nem az anonimitás garanciája. A bővítmény számára ismeretlen becenevek, a nagyon rövid nevek, az írásstílus, az időpontok, a képek, más hivatkozások és maga a tartalom továbbra is elárulhatják, ki kicsoda. Megosztás előtt mindig ellenőrizd az eredményt.

## Telepítő és frissítések

A telepítő és a szkriptek nem olvasnak Discord-üzeneteket. A Discordot, a Vesktopot, az Equibopot, böngészőket, forrásmappákat és fordítóeszközöket keresnek a számítógépeden: ismert mappákban, a futó programok között és a Windows telepített programjainak listájában. Az eredmény a számítógépeden marad.

- GitHub: a MultiMessageCopy legújabb verziója és fájljai, a Vencord vagy az Equicord forráskódja, akkor is, amikor a telepítővel lekéred a legújabb verziójukat, valamint az a program, amellyel ezek a projektek a Discordot a saját buildjükhöz kapcsolják.
- npm-regiszter (registry.npmjs.org): a pnpm és azok a csomagok, amelyekre a Vencordnak vagy az Equicordnak a fordításhoz szüksége van. Maga a fordítás további fájlokat is letölthet, amelyeket ezek a projektek kérnek.
- nodejs.org és GitHub: a Node.js és a Git privát másolatai, csak ha hiányoznak vagy nem megfelelőek, és csak a beleegyezésed után.
- GitHub és nodejs.org: a Vencord, az Equicord, a Vesktop, az Equibop, a Git és a Node.js legújabb verziói, a telepítő indításakor, amikor újra keresel vagy mappát adsz hozzá, valamint egy feladat befejezése után, például sikeres frissítés után. Csak azt kérdezi le, amit ezen a számítógépen talált.

A telepítő az adatait a MultiMessageCopy mappában tartja a %APPDATA% és a %LOCALAPPDATA% helyen:

- a telepített forrásmappák, célok és verziók, valamint a telepítő beállításai
- a böngésző, amelyet a böngésző beállításánál megerősítettél, az adott build ellenőrző összegével. A telepítő nem olvas böngészőadatokat
- naplók a lépésekkel, mappaútvonalakkal és a fordítóeszközök kimenetével. A mappaútvonalak tartalmazhatják a Windows-felhasználónevedet. A 30 napnál régebbi naplók a telepítő következő futásakor törlődnek.
- biztonsági mentések a bővítmény mappájáról és arról a beállításfájlról, amelyben a Vesktop vagy az Equibop a választott mappát tárolja. Alapértelmezés szerint telepítésenként a bővítmény 10 legújabb mentése marad meg.
- másolatok azokról a fájlokról, amelyeket te módosítottál egy Vencord- vagy Equicord-mappában; a mappa frissítése előtt készülnek. Alapértelmezés szerint mappánként a legújabb 10 másolat marad meg.
- napló minden módosításról: a mappa, a commitok, valamint a módosított fájlok neve és ellenőrzőösszege. Az előző build másolatával együtt a megszakadt módosítás visszavonására szolgál. A build másolata törlődik, amikor a módosítás kész vagy visszavonták. A befejezett módosításokból alapértelmezés szerint a 20 legújabb napló marad meg.
- diagnosztikai jelentések, csak ha elmentesz egyet. A felhasználónevek, mappaútvonalak, címek és az általad módosított fájlok nevei kimaradnak. A diagnosztika a GitHub oldaláról kérdezi le a legújabb verziót, és mást nem küld.
- a telepítő egy másolata, hogy a bővítmény el tudja indítani, valamint a privát fordítóeszközök

A naplók és a mentések nem tartalmaznak Discord-üzeneteket, és ezekből semmi sem kerül feltöltésre.

## Számítógép és böngésző

Számítógépen a médialetöltés, a PDF, a képek és a telepítő egy segédmodult használ, amely a Discord oldalán kívül fut. Címként csak a Discord médiaszervereit és a GitHubot fogadja el.

A böngészőben nincs ilyen segédmodul. A beállításokat és az utolsó exportot a böngésző discord.com-hoz tartozó tárhelye vagy a bővítménykezelő őrzi, a fájlok szokásos letöltésként mentődnek, a PDF, a képkészítés és a telepítő pedig nem érhető el. A discord.com böngészőadatainak törlése ezt a tárhelyet is törli.

## Meddig maradnak meg az adatok, és hogyan törölheted őket

- Az „Adatvédelem és adatok” a bővítmény beállításaiban megmutatja, mi van tárolva. Ott törölheted az utolsó exportokat, a naplókat, a mentéseket és az ideiglenes fájlokat.
- Az „Adatvédelem és adatok” a telepítőben ugyanezt teszi a naplókkal, mentésekkel, ideiglenes fájlokkal és privát fordítóeszközökkel.
- A módosítási naplók és diagnosztikai jelentések a telepítőben is törölhetők. A befejezetlen módosítás naplói és biztonsági mentései a döntésedig megmaradnak.
- Az exportált fájlok, a vágólap és a letöltések addig maradnak, amíg nem törlöd őket.
- Az eltávolítás törli a bővítmény mappáját, és nélküle fordítja le a kliensmodot. A bővítmény beállításai, az utolsó exportok, a telepítő adatai és a forrásmappa megmaradnak, hogy visszatérhess. Ezután törölheted a %APPDATA%\MultiMessageCopy és a %LOCALAPPDATA%\MultiMessageCopy mappát.
- Ha bekapcsoltad a felhőszinkronizálást a Vencordban vagy az Equicordban, a bővítmény beállításai is részei lehetnek. Ezt a kliensmodban szabályozod.

## Kérdések és változások

A projekt nem kapja meg az üzeneteidet, beállításaidat vagy exportjaidat, ezért nem tudja helyetted megkeresni, javítani vagy törölni őket. A Discord, a GitHub vagy mások által kezelt adatokkal kapcsolatban fordulj hozzájuk.

A MultiMessageCopyval kapcsolatos kérdéseket a projekt GitHubon található hibajegyoldalán lehet feltenni. Az az oldal nyilvános, ezért ne tegyél közzé ott privát adatokat vagy üzeneteket.

Ez a dokumentum a bővítmény része, és azzal együtt változik. A verzió és a dátum felül látható, a korábbi verziók pedig a tároló előzményeiben olvashatók.

---

Ez a fájl a következőből készül: `privacy/hu.json`. Ugyanez a szöveg a bővítmény és a telepítő része, és ott internet nélkül is olvasható.
