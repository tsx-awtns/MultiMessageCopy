# MultiMessageCopy: Zásady ochrany osobních údajů

Verze 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Tento dokument vysvětluje, s jakými daty MultiMessageCopy pracuje, kam putují a jak je smažete. Popisuje, co dělá zveřejněný zdrojový kód.

## Čeho se tento dokument týká

MultiMessageCopy je open source projekt, který Eiris zveřejňuje na GitHubu. Má dvě části: plugin, který běží v Discordu, Vesktopu, Equibopu nebo ve vašem prohlížeči, a instalátor pro Windows se skripty PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git a registr npm patří jiným. Data zpracovávají podle vlastních pravidel a tento dokument nemluví jejich jménem.

MultiMessageCopy nemá vlastní server ani účet. Neobsahuje reklamu, analytiku ani sledování a neposílá projektu vaše zprávy ani nastavení.

## Co plugin čte v Discordu

Plugin pracuje jen se zprávami, které váš účet Discord už může vidět. Čte je, když vybíráte, kopírujete, ukládáte jako obrázek nebo exportujete, nebo když otevřete některé z těchto oken. Může jít o:

- text zpráv, jejich čas, úpravy, odpovědi, přeposlané zprávy, připnuté zprávy a odkazy
- jména, zobrazovaná jména, přezdívky na serveru, ID uživatelů a avatary lidí v chatu
- názvy a ID chatu nebo kanálu, serveru a zmíněných rolí
- přílohy, obrázky, videa, nálepky, emoji a náhledy odkazů
- reakce s jejich počty a ankety s odpověďmi a počty hlasů. Plugin nečte, kdo reagoval nebo hlasoval.
- vaše vlastní ID uživatele, aby byly vaše zprávy v exportu označeny

Starší zprávy se načítají přes aplikaci Discord s vaším běžným přihlášením. Plugin nečte ani neukládá vaše heslo ani přihlašovací token.

Účelem je vždy funkce, kterou jste spustili. Vybrané zprávy zůstávají v paměti, dokud neopustíte výběr, nezavřete okno nebo neukončíte aplikaci.

## Co se ukládá ve vašem zařízení

- Nastavení pluginu: vaše volby, například formát, barvy, jazyk a skrývání jmen. Mod klienta, Vencord nebo Equicord, je ukládá společně se svými ostatními nastaveními. Slova, která zadáte ke skrytí, se neukládají.
- Poslední export: pro každý chat exportovaný celý ID kanálu, ID nejnovější zprávy a čas. Díky tomu funguje „Nové od“. Text zpráv se tam neukládá.
- Schránka: to, co zkopírujete, jde do schránky vašeho systému. Windows může uchovávat historii schránky nebo ji synchronizovat, pokud jste to zapnuli.
- Exportované soubory: ukládají se tam, kam zvolíte. MultiMessageCopy nevede jejich seznam a nikdy je nemaže.
- Dočasné soubory na počítači: každý export se nejprve zapíše do složky, jejíž název začíná mmc-work-export. Může obsahovat zprávy, média a hotové soubory tohoto exportu v čitelné podobě. Odstraní se, když zavřete hotový export, když ho zrušíte a když se export nezdaří. Po pádu ji odstraní další export. Smazaná data mohou na disku zůstat, dokud nejsou přepsána. Starší aktualizační skript PowerShell používá složku, která začíná mmc-update.

## Kdy data opouštějí vaše zařízení

Ne všechno probíhá místně. Existují tato spojení:

- Discord (discord.com): načítání starších zpráv pro „Vybrat vše“ a pro exporty. Discord vidí, který kanál je požadován, stejně jako když v chatu posouváte nahoru.
- Mediální servery Discordu (cdn.discordapp.com, media.discordapp.net a podobné): stahování souborů, pokud zapnete stahování médií, a obrázků pro vytváření PDF a obrázků.
- GitHub (github.com, api.github.com, raw.githubusercontent.com a jeho servery pro stahování): kontrola aktualizací při spuštění aplikace, pokud je zapnutá, a vždy když otevřete nastavení pluginu nebo hledáte aktualizace. Odtud se stahují i aktualizace a instalátor.

Každý server, ke kterému se připojíte, vidí vaši IP adresu, čas a technické údaje, například název programu. MultiMessageCopy nepřidává do požadavků na GitHub žádná jména, obsah zpráv ani vlastní identifikátor. GitHub projektu ukazuje, kolikrát byl soubor stažen, ale ne kým.

Exportovaný soubor HTML může také kontaktovat Discord: pokud jste nestáhli média, prohlížeč načte obrázky ze serverů Discordu, když někdo soubor otevře. Soubory PDF, Word a Excel a exporty se staženými médii obsahují své obrázky nebo jen odkazy.

## Zprávy jiných lidí

Export nebo kopie obvykle obsahuje osobní údaje jiných lidí. Vy rozhodujete, co uložíte, kde to budete mít a komu to dáte, a nesete za to odpovědnost. Podle toho, kde žijete a k čemu to použijete, se může uplatnit ochrana osobních údajů, autorské právo, důvěrnost a podmínky Discordu.

- Exportujte jen to, co potřebujete, a smažte to, až to nebudete potřebovat.
- Zeptejte se dotčených lidí, než jejich zprávy předáte dál nebo zveřejníte.
- Exporty nejsou chráněny heslem. Soubory HTML jsou zašifrované, aby se poznaly změny, ale klíč je v souboru. Kdokoli, kdo soubor má, ho může přečíst.

## Skrytí jmen

„Skrýt jména“ nahrazuje známá jména, ID, avatary, odkazy na Discord a názvy souborů a také slova, která přidáte. Funguje ve vašem zařízení, dříve než se cokoli zkopíruje nebo uloží.

Je to pomůcka, ne záruka anonymity. Přezdívky, které plugin nezná, velmi krátká jména, styl psaní, časy, obrázky, jiné odkazy a samotný obsah mohou stále prozradit, kdo je kdo. Výsledek před sdílením vždy zkontrolujte.

## Instalátor a aktualizace

Instalátor a skripty nečtou zprávy z Discordu. Hledají ve vašem počítači Discord, Vesktop, Equibop, prohlížeče, zdrojové složky a nástroje pro sestavení: ve známých složkách, mezi spuštěnými programy a v seznamu nainstalovaných programů ve Windows. Výsledek zůstává ve vašem počítači.

- GitHub: nejnovější verze MultiMessageCopy a její soubory, zdrojový kód Vencordu nebo Equicordu, i když necháte instalátor stáhnout jejich nejnovější verzi, a program, kterým tyto projekty propojují Discord se svým sestavením.
- Registr npm (registry.npmjs.org): pnpm a balíčky, které Vencord nebo Equicord potřebují pro sestavení. Samotné sestavení může načíst další soubory, o které tyto projekty žádají.
- nodejs.org a GitHub: soukromé kopie Node.js a Git, jen pokud chybí nebo nevyhovují a jen po vašem souhlasu.
- GitHub a nodejs.org: nejnovější verze Vencord, Equicord, Vesktop, Equibop, Git a Node.js při spuštění instalátoru, při opětovném hledání nebo přidání složky a po dokončení úlohy, například po úspěšné aktualizaci. Zjišťuje se jen to, co našel v tomto počítači.

Instalátor uchovává svá data ve složce MultiMessageCopy v %APPDATA% a %LOCALAPPDATA%:

- zdrojové složky, cíle a verze, které nainstaloval, a vaše nastavení instalátoru
- prohlížeč, který jste potvrdili v nastavení prohlížeče, s kontrolním součtem tohoto sestavení. Instalátor nečte žádná data prohlížeče
- protokoly s kroky, cestami ke složkám a výstupem nástrojů pro sestavení. Cesty mohou obsahovat vaše uživatelské jméno ve Windows. Protokoly starší než 30 dní se smažou při příštím spuštění instalátoru.
- zálohy složky pluginu a souboru nastavení, ve kterém Vesktop nebo Equibop uchovává zvolenou složku. Ve výchozím stavu se u každé instalace uchovává 10 nejnovějších záloh pluginu.
- kopie souborů, které sis ve složce Vencord nebo Equicord změnil/a, vytvořené před aktualizací této složky. Ve výchozím nastavení se uchovává 10 nejnovějších kopií každé složky.
- záznam každé změny: složka, commity a názvy a kontrolní součty měněných souborů. Spolu s kopií předchozího sestavení slouží k vrácení přerušené změny. Kopie sestavení se smaže, jakmile je změna dokončena nebo vrácena. U dokončených změn se ve výchozím nastavení uchovává 20 nejnovějších záznamů.
- diagnostické zprávy, jen pokud nějakou uložíte. Uživatelská jména, cesty ke složkám, adresy a názvy vámi změněných souborů jsou vynechány. Diagnostika se ptá GitHub na nejnovější verzi a nic jiného neodesílá.
- kopie instalátoru, aby ho plugin mohl spustit, a soukromé nástroje pro sestavení

Protokoly a zálohy neobsahují zprávy z Discordu a nic z toho se nikam nenahrává.

## Počítač a prohlížeč

V počítači používají stahování médií, PDF, obrázky a instalátor pomocný modul, který běží mimo stránku Discordu. Jako adresy přijímá jen mediální servery Discordu a GitHub.

V prohlížeči takový modul není. Nastavení a poslední export jsou uloženy v úložišti prohlížeče pro discord.com nebo v rozšíření, soubory se ukládají jako běžná stažení a PDF, vytváření obrázků a instalátor nejsou k dispozici. Vymazání dat prohlížeče pro discord.com toto úložiště smaže.

## Jak dlouho data zůstávají a jak je smazat

- „Soukromí a data“ v nastavení pluginu ukazuje, co je uloženo. Můžete tam smazat poslední exporty, protokoly, zálohy a dočasné soubory.
- „Soukromí a data“ v instalátoru dělá totéž pro protokoly, zálohy, dočasné soubory a soukromé nástroje pro sestavení.
- Záznamy změn a diagnostické zprávy lze také smazat v instalátoru. Záznamy a zálohy nedokončené změny zůstávají, dokud o ní nerozhodnete.
- Exportované soubory, schránka a stažené soubory zůstávají, dokud je nesmažete.
- Odinstalace odstraní složku pluginu a sestaví mod klienta bez něj. Nastavení pluginu, poslední exporty, data instalátoru a zdrojová složka zůstávají, abyste se mohli vrátit. Potom můžete smazat %APPDATA%\MultiMessageCopy a %LOCALAPPDATA%\MultiMessageCopy.
- Pokud jste ve Vencordu nebo Equicordu zapnuli cloudovou synchronizaci, může zahrnovat i nastavení pluginu. To řídíte v modu klienta.

## Dotazy a změny

Projekt nedostává vaše zprávy, nastavení ani exporty, takže je za vás nemůže vyhledat, opravit ani smazat. Ohledně dat, která mají Discord, GitHub nebo jiní, se obraťte na ně.

Dotazy k MultiMessageCopy lze položit na stránce hlášení projektu na GitHubu. Ta stránka je veřejná, proto tam nezveřejňujte soukromé údaje ani zprávy.

Tento dokument je součástí pluginu a mění se spolu s ním. Verze a datum jsou uvedeny nahoře a starší verze lze přečíst v historii repozitáře.

---

Tento soubor se vytváří z `privacy/cs.json`. Stejný text je součástí pluginu i instalátoru a lze si ho tam přečíst bez internetu.
