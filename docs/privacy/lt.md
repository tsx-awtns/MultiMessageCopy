# MultiMessageCopy: Privatumo politika

Versija 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Šiame dokumente paaiškinama, su kokiais duomenimis dirba MultiMessageCopy, kur jie patenka ir kaip juos ištrinti. Jame aprašoma, ką daro paskelbtas pirminis kodas.

## Ką apima šis dokumentas

MultiMessageCopy yra atvirojo kodo projektas, kurį Eiris paskelbė GitHub. Jį sudaro dvi dalys: papildinys, veikiantis Discord, Vesktop, Equibop arba jūsų naršyklėje, ir Windows diegimo programa su PowerShell scenarijais.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git ir npm registras priklauso kitiems. Jie tvarko duomenis pagal savo taisykles, o šis dokumentas nekalba jų vardu.

MultiMessageCopy neturi savo serverio ir savo paskyros. Jame nėra reklamos, analitikos ar sekimo, ir jis nesiunčia projektui jūsų žinučių ar nustatymų.

## Ką papildinys skaito Discord

Papildinys dirba tik su žinutėmis, kurias jūsų Discord paskyra jau gali matyti. Jis jas skaito, kai pasirenkate, kopijuojate, įrašote kaip paveikslėlį ar eksportuojate arba kai atidarote vieną iš šių langų. Tai gali būti:

- žinučių tekstas, laikas, pakeitimai, atsakymai, persiųstos žinutės, prisegtos žinutės ir nuorodos
- pokalbio dalyvių vardai, rodomi vardai, serverio slapyvardžiai, naudotojų ID ir avatarai
- pokalbio ar kanalo, serverio ir paminėtų rolių pavadinimai ir ID
- priedai, paveikslėliai, vaizdo įrašai, lipdukai, jaustukai ir nuorodų peržiūros
- reakcijos ir jų skaičius, apklausos su atsakymais ir balsų skaičiumi. Papildinys neskaito, kas reagavo ar balsavo.
- jūsų pačių naudotojo ID, kad eksporte būtų pažymėtos jūsų žinutės

Senesnės žinutės įkeliamos per Discord programėlę naudojant jūsų įprastą Discord prisijungimą. Papildinys neskaito ir nesaugo jūsų slaptažodžio ar prisijungimo rakto.

Tikslas visada yra jūsų paleista funkcija. Pasirinktos žinutės lieka atmintyje, kol išeinate iš pasirinkimo, uždarote langą arba išjungiate programėlę.

## Kas saugoma jūsų įrenginyje

- Papildinio nustatymai: jūsų pasirinkimai, pavyzdžiui, formatas, spalvos, kalba ir vardų slėpimas. Kliento modifikacija, Vencord arba Equicord, juos saugo kartu su kitais savo nustatymais. Žodžiai, kuriuos įvedate norėdami paslėpti, nesaugomi.
- Paskutinis eksportas: kiekvienam visiškai eksportuotam pokalbiui kanalo ID, naujausios žinutės ID ir laikas. Dėl to veikia „Nauja nuo“. Žinučių tekstas ten nesaugomas.
- Iškarpinė: tai, ką nukopijuojate, patenka į jūsų sistemos iškarpinę. Windows gali saugoti iškarpinės istoriją arba ją sinchronizuoti, jei tai įjungėte.
- Eksportuoti failai: jie įrašomi ten, kur pasirenkate. MultiMessageCopy neveda jų sąrašo ir niekada jų netrina.
- Laikinieji failai kompiuteryje: kiekvienas eksportas pirmiausia įrašomas į aplanką, kurio pavadinimas prasideda mmc-work-export. Jame skaitoma forma gali būti šio eksporto žinutės, medija ir paruošti failai. Jis pašalinamas, kai uždarote baigtą eksportą, kai atšaukiate ir kai eksportas nepavyksta. Po strigties jį pašalina kitas eksportas. Ištrinti duomenys gali likti diske, kol bus perrašyti. Senesnė PowerShell atnaujinimo programa naudoja aplanką, kuris prasideda mmc-update.

## Kada duomenys palieka jūsų įrenginį

Ne viskas vyksta vietoje. Yra šie ryšiai:

- Discord (discord.com): senesnių žinučių įkėlimas funkcijai „Pasirinkti viską“ ir eksportams. Discord mato, kurio kanalo prašoma, kaip ir tada, kai pokalbyje slenkate aukštyn.
- Discord medijos serveriai (cdn.discordapp.com, media.discordapp.net ir panašūs): failų atsisiuntimas, jei įjungiate medijos atsisiuntimą, ir paveikslėlių atsisiuntimas kuriant PDF ir paveikslėlius.
- GitHub (github.com, api.github.com, raw.githubusercontent.com ir jo atsisiuntimo serveriai): naujinimų tikrinimas paleidus programėlę, jei jis įjungtas, ir visada, kai atidarote papildinio nustatymus ar ieškote naujinimų. Iš ten atsisiunčiami ir naujinimai bei diegimo programa.

Kiekvienas serveris, prie kurio jungiatės, mato jūsų IP adresą, laiką ir technines detales, pavyzdžiui, programos pavadinimą. MultiMessageCopy į užklausas GitHub neprideda vardų, žinučių turinio ar savo identifikatoriaus. GitHub rodo projektui, kiek kartų failas atsisiųstas, bet ne kas jį atsisiuntė.

Eksportuotas HTML failas taip pat gali susisiekti su Discord: jei medijos neatsisiuntėte, naršyklė įkelia paveikslėlius iš Discord serverių, kai kas nors atidaro failą. PDF, Word ir Excel failuose bei eksportuose su atsisiųsta medija yra jų paveikslėliai arba tik nuorodos.

## Kitų žmonių žinutės

Eksporte ar kopijoje paprastai yra kitų žmonių asmens duomenų. Jūs sprendžiate, ką įrašote, kur laikote ir kam duodate, ir jūs už tai atsakote. Priklausomai nuo to, kur gyvenate ir kam tai naudojate, gali būti taikomi duomenų apsaugos įstatymai, autorių teisės, konfidencialumas ir Discord sąlygos.

- Eksportuokite tik tai, ko reikia, ir ištrinkite, kai nebereikia.
- Prieš perduodami ar skelbdami kitų žmonių žinutes, jų atsiklauskite.
- Eksportai neapsaugoti slaptažodžiu. HTML failai užšifruoti taip, kad pakeitimai būtų pastebėti, tačiau raktas yra pačiame faile. Kiekvienas, turintis failą, gali jį perskaityti.

## Vardų slėpimas

„Slėpti vardus“ pakeičia žinomus vardus, ID, avatarus, Discord nuorodas ir failų pavadinimus bei jūsų pridėtus žodžius. Tai vyksta jūsų įrenginyje, prieš ką nors nukopijuojant ar įrašant.

Tai pagalba, o ne anonimiškumo garantija. Papildiniui nežinomi slapyvardžiai, labai trumpi vardai, rašymo stilius, laikas, paveikslėliai, kitos nuorodos ir pats turinys vis tiek gali parodyti, kas yra kas. Prieš dalydamiesi visada patikrinkite rezultatą.

## Diegimo programa ir naujinimai

Diegimo programa ir scenarijai neskaito Discord žinučių. Jie jūsų kompiuteryje ieško Discord, Vesktop, Equibop, naršyklių, pirminio kodo aplankų ir kompiliavimo įrankių: žinomuose aplankuose, tarp veikiančių programų ir Windows įdiegtų programų sąraše. Rezultatas lieka jūsų kompiuteryje.

- GitHub: naujausia MultiMessageCopy versija ir jos failai, Vencord arba Equicord pirminis kodas, taip pat kai leidžiate diegimo programai parsiųsti jų naujausią versiją, ir programa, kuria šie projektai prijungia Discord prie savo kompiliacijos.
- npm registras (registry.npmjs.org): pnpm ir paketai, kurių Vencord arba Equicord reikia kompiliacijai. Pati kompiliacija gali atsisiųsti kitų failų, kurių prašo šie projektai.
- nodejs.org ir GitHub: privačios Node.js ir Git kopijos, tik jei jų trūksta arba jos netinka ir tik jums sutikus.
- GitHub ir nodejs.org: naujausios Vencord, Equicord, Vesktop, Equibop, Git ir Node.js versijos paleidus diegimo programą, kai ieškote iš naujo arba pridedate aplanką ir baigus užduotį, pavyzdžiui, po sėkmingo atnaujinimo. Ji ieško tik to, ką rado šiame kompiuteryje.

Diegimo programa savo duomenis laiko aplanke MultiMessageCopy, esančiame %APPDATA% ir %LOCALAPPDATA%:

- jos įdiegti pirminio kodo aplankai, paskirties vietos ir versijos bei jūsų diegimo programos nustatymai
- naršyklė, kurią patvirtinote naršyklės nustatyme, su tos versijos kontroline suma. Diegimo programa neskaito jokių naršyklės duomenų
- žurnalai su žingsniais, aplankų keliais ir kompiliavimo įrankių išvestimi. Aplankų keliuose gali būti jūsų Windows naudotojo vardas. Senesni nei 30 dienų žurnalai ištrinami kitą kartą paleidus diegimo programą.
- papildinio aplanko ir nustatymų failo, kuriame Vesktop arba Equibop saugo pasirinktą aplanką, atsarginės kopijos. Pagal numatytuosius nustatymus kiekvienam diegimui paliekama 10 naujausių papildinio kopijų.
- failų, kuriuos pakeitei Vencord arba Equicord aplanke, kopijos, sukurtos prieš to aplanko atnaujinimą. Pagal numatytuosius nustatymus saugoma 10 naujausių kiekvieno aplanko kopijų.
- kiekvieno keitimo įrašas: aplankas, commit ir keičiamų failų pavadinimai bei kontrolinės sumos. Kartu su ankstesnės versijos kopija jis naudojamas nutrauktam keitimui atšaukti. Versijos kopija ištrinama, kai keitimas baigtas arba atšauktas. Pagal numatytuosius nustatymus saugoma 20 naujausių baigtų keitimų įrašų.
- diagnostikos ataskaitos, tik jei jas išsaugote. Naudotojų vardai, aplankų keliai, adresai ir jūsų pakeistų failų pavadinimai praleidžiami. Diagnostika klausia GitHub naujausios versijos ir nieko daugiau nesiunčia.
- diegimo programos kopija, kad papildinys galėtų ją paleisti, ir privatūs kompiliavimo įrankiai

Žurnaluose ir atsarginėse kopijose nėra Discord žinučių, ir niekas iš to niekur neįkeliama.

## Kompiuteris ir naršyklė

Kompiuteryje medijos atsisiuntimas, PDF, paveikslėliai ir diegimo programa naudoja pagalbinį modulį, veikiantį už Discord puslapio ribų. Jis priima tik Discord medijos serverių ir GitHub adresus.

Naršyklėje tokio modulio nėra. Nustatymai ir paskutinis eksportas laikomi naršyklės saugykloje, skirtoje discord.com, arba plėtinyje, failai įrašomi kaip įprasti atsisiuntimai, o PDF, paveikslėlių kūrimas ir diegimo programa neprieinami. Išvalius discord.com naršyklės duomenis, ši saugykla ištrinama.

## Kiek laiko duomenys lieka ir kaip juos ištrinti

- „Privatumas ir duomenys“ papildinio nustatymuose rodo, kas saugoma. Ten galite ištrinti paskutinius eksportus, žurnalus, atsargines kopijas ir laikinuosius failus.
- „Privatumas ir duomenys“ diegimo programoje daro tą patį su žurnalais, atsarginėmis kopijomis, laikinaisiais failais ir privačiais kompiliavimo įrankiais.
- Keitimų įrašus ir diagnostikos ataskaitas taip pat galima ištrinti diegimo programoje. Nebaigto keitimo įrašai ir atsarginės kopijos lieka, kol nuspręsite.
- Eksportuoti failai, iškarpinė ir atsisiuntimai lieka, kol juos ištrinate.
- Pašalinant ištrinamas papildinio aplankas ir kliento modifikacija sukompiliuojama be jo. Papildinio nustatymai, paskutiniai eksportai, diegimo programos duomenys ir pirminio kodo aplankas lieka, kad galėtumėte grįžti. Po to galite ištrinti %APPDATA%\MultiMessageCopy ir %LOCALAPPDATA%\MultiMessageCopy.
- Jei Vencord arba Equicord įjungėte debesies sinchronizavimą, į jį gali patekti ir papildinio nustatymai. Tai valdote kliento modifikacijoje.

## Klausimai ir pakeitimai

Projektas negauna jūsų žinučių, nustatymų ar eksportų, todėl negali jų už jus surasti, pataisyti ar ištrinti. Dėl duomenų, kuriuos turi Discord, GitHub ar kiti, kreipkitės į juos.

Klausimus apie MultiMessageCopy galima užduoti projekto problemų puslapyje GitHub. Šis puslapis viešas, todėl neskelbkite ten privačių duomenų ar žinučių.

Šis dokumentas yra papildinio dalis ir keičiasi kartu su juo. Versija ir data nurodytos viršuje, o ankstesnes versijas galima skaityti saugyklos istorijoje.

---

Šis failas kuriamas iš `privacy/lt.json`. Tas pats tekstas yra papildinio ir diegimo programos dalis, todėl ten jį galima skaityti be interneto.
