# MultiMessageCopy: Tietosuojaseloste

Versio 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Tämä asiakirja kertoo, mitä tietoja MultiMessageCopy käsittelee, minne ne menevät ja miten poistat ne. Se kuvaa, mitä julkaistu lähdekoodi tekee.

## Mitä tämä asiakirja koskee

MultiMessageCopy on avoimen lähdekoodin projekti, jonka Eiris on julkaissut GitHubissa. Siinä on kaksi osaa: liitännäinen, joka toimii Discordissa, Vesktopissa, Equibopissa tai selaimessasi, ja Windowsin asennusohjelma PowerShell-skripteineen.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git ja npm-rekisteri kuuluvat muille. Ne käsittelevät tietoja omien sääntöjensä mukaan, eikä tämä asiakirja puhu niiden puolesta.

MultiMessageCopylla ei ole omaa palvelinta eikä omaa tiliä. Siinä ei ole mainoksia, analytiikkaa eikä seurantaa, eikä se lähetä viestejäsi tai asetuksiasi projektille.

## Mitä liitännäinen lukee Discordissa

Liitännäinen käsittelee vain viestejä, jotka Discord-tilisi voi jo nähdä. Se lukee ne, kun valitset, kopioit, tallennat kuvana tai viet viestejä tai kun avaat jonkin näistä ikkunoista. Niihin voi kuulua:

- viestien teksti, aika, muokkaukset, vastaukset, välitetyt viestit, kiinnitetyt viestit ja linkit
- keskustelun henkilöiden nimet, näyttönimet, palvelinlempinimet, käyttäjätunnisteet ja avatarit
- keskustelun tai kanavan, palvelimen ja mainittujen roolien nimet ja tunnisteet
- liitteet, kuvat, videot, tarrat, emojit ja linkkien esikatselut
- reaktiot määrineen sekä kyselyt vastauksineen ja äänimäärineen. Liitännäinen ei lue, kuka reagoi tai äänesti.
- oma käyttäjätunnisteesi, jotta omat viestisi voidaan merkitä vientiin

Vanhemmat viestit ladataan Discord-sovelluksen kautta tavallisella Discord-kirjautumisellasi. Liitännäinen ei lue eikä tallenna salasanaasi tai kirjautumistunnustasi.

Tarkoitus on aina toiminto, jonka käynnistit. Valitut viestit pysyvät muistissa, kunnes poistut valinnasta, suljet ikkunan tai lopetat sovelluksen.

## Mitä laitteellesi tallennetaan

- Liitännäisen asetukset: valintasi, esimerkiksi muoto, värit, kieli ja se, piilotetaanko nimet. Asiakasmodi, Vencord tai Equicord, tallentaa ne muiden asetustensa kanssa. Piilotettaviksi kirjoittamiasi sanoja ei tallenneta.
- Viimeisin vienti: jokaisesta kokonaan viedystä keskustelusta kanavan tunniste, uusimman viestin tunniste ja aika. Tämä mahdollistaa toiminnon ”Uudet jälkeen”. Viestien tekstiä ei tallenneta sinne.
- Leikepöytä: kopioimasi sisältö menee järjestelmäsi leikepöydälle. Windows voi säilyttää leikepöydän historian tai synkronoida sen, jos olet ottanut sen käyttöön.
- Viedyt tiedostot: ne tallennetaan valitsemaasi paikkaan. MultiMessageCopy ei pidä niistä luetteloa eikä koskaan poista niitä.
- Väliaikaiset tiedostot tietokoneella: jokainen vienti kirjoitetaan ensin kansioon, jonka nimi alkaa mmc-work-export. Se voi sisältää viennin viestit, median ja valmiit tiedostot luettavassa muodossa. Se poistetaan, kun suljet valmiin viennin, kun peruutat ja kun vienti epäonnistuu. Kaatumisen jälkeen seuraava vienti poistaa sen. Poistetut tiedot voivat säilyä asemalla, kunnes niiden päälle kirjoitetaan. Vanhempi PowerShell-päivitysohjelma käyttää kansiota, joka alkaa mmc-update.

## Milloin tietoja lähtee laitteeltasi

Kaikki ei ole paikallista. Nämä yhteydet ovat olemassa:

- Discord (discord.com): vanhempien viestien lataaminen toimintoa ”Valitse kaikki” ja vientejä varten. Discord näkee, mitä kanavaa pyydetään, aivan kuten vierittäessäsi keskustelua ylöspäin.
- Discordin mediapalvelimet (cdn.discordapp.com, media.discordapp.net ja vastaavat): tiedostojen lataaminen, jos otat median lataamisen käyttöön, ja kuvien lataaminen PDF- ja kuvatiedostoja varten.
- GitHub (github.com, api.github.com, raw.githubusercontent.com ja sen latauspalvelimet): päivitysten tarkistus sovelluksen käynnistyessä, jos se on käytössä, ja aina kun avaat liitännäisen asetukset tai haet päivityksiä. Myös päivitykset ja asennusohjelma ladataan sieltä.

Jokainen palvelin, johon yhdistät, näkee IP-osoitteesi, ajan ja teknisiä tietoja, kuten ohjelman nimen. MultiMessageCopy ei lisää GitHubille lähetettäviin pyyntöihin nimiä, viestien sisältöä eikä omaa tunnistetta. GitHub näyttää projektille, kuinka monta kertaa tiedosto on ladattu, mutta ei sitä, kuka sen latasi.

Myös viety HTML-tiedosto voi ottaa yhteyttä Discordiin: jos et ladannut mediaa, selain lataa kuvat Discordin palvelimilta, kun joku avaa tiedoston. PDF-, Word- ja Excel-tiedostot sekä viennit, joiden media on ladattu, sisältävät kuvansa tai vain linkkejä.

## Muiden ihmisten viestit

Vienti tai kopio sisältää yleensä muiden ihmisten henkilötietoja. Sinä päätät, mitä tallennat, missä säilytät sen ja kenelle annat sen, ja olet siitä vastuussa. Asuinpaikastasi ja käyttötarkoituksesta riippuen tietosuojalainsäädäntö, tekijänoikeus, luottamuksellisuus ja Discordin ehdot voivat koskea sitä.

- Vie vain se, mitä tarvitset, ja poista se, kun et enää tarvitse sitä.
- Kysy asianomaisilta ennen kuin annat eteenpäin tai julkaiset heidän viestejään.
- Vientejä ei ole suojattu salasanalla. HTML-tiedostot on salattu niin, että muutokset huomataan, mutta avain on tiedostossa. Kuka tahansa, jolla on tiedosto, voi lukea sen.

## Nimien piilottaminen

”Piilota nimet” korvaa tunnetut nimet, tunnisteet, avatarit, Discord-linkit ja tiedostonimet sekä lisäämäsi sanat. Se toimii laitteellasi, ennen kuin mitään kopioidaan tai tallennetaan.

Se on apuväline, ei tae nimettömyydestä. Lempinimet, joita liitännäinen ei tunne, hyvin lyhyet nimet, kirjoitustyyli, ajat, kuvat, muut linkit ja itse sisältö voivat silti paljastaa, kuka joku on. Tarkista tulos aina ennen kuin jaat sen.

## Asennusohjelma ja päivitykset

Asennusohjelma ja skriptit eivät lue Discord-viestejä. Ne etsivät tietokoneeltasi Discordia, Vesktopia, Equibopia, selaimia, lähdekoodikansioita ja koontityökaluja: tunnetuista kansioista, käynnissä olevista ohjelmista ja Windowsin asennettujen ohjelmien luettelosta. Tulos pysyy tietokoneellasi.

- GitHub: MultiMessageCopyn uusin versio ja sen tiedostot, Vencordin tai Equicordin lähdekoodi, myös kun annat asennusohjelman hakea niiden uusimman version, sekä ohjelma, jolla nämä projektit yhdistävät Discordin koontiinsa.
- npm-rekisteri (registry.npmjs.org): pnpm ja paketit, joita Vencord tai Equicord tarvitsee koontiinsa. Koonti voi itse ladata muita tiedostoja, joita nämä projektit pyytävät.
- nodejs.org ja GitHub: yksityiset kopiot ohjelmista Node.js ja Git, vain jos ne puuttuvat tai eivät sovi ja vain suostumuksesi jälkeen.
- GitHub ja nodejs.org: ohjelmien Vencord, Equicord, Vesktop, Equibop, Git ja Node.js uusimmat versiot kun asennusohjelma käynnistyy, kun haet uudelleen tai lisäät kansion ja kun jokin tehtävä on valmis, esimerkiksi onnistuneen päivityksen jälkeen. Se tarkistaa vain sen, minkä se löysi tältä tietokoneelta.

Asennusohjelma säilyttää tietonsa kansiossa MultiMessageCopy sijainneissa %APPDATA% ja %LOCALAPPDATA%:

- sen asentamat lähdekoodikansiot, kohteet ja versiot sekä asennusohjelman asetuksesi
- selain, jonka vahvistit selaimen käyttöönotossa, sekä kyseisen koosteen tarkistussumma. Asennusohjelma ei lue selaimen tietoja
- lokit, joissa ovat vaiheet, kansiopolut ja koontityökalujen tulosteet. Kansiopoluissa voi olla Windows-käyttäjänimesi. Yli 30 päivää vanhat lokit poistetaan, kun asennusohjelma seuraavan kerran käynnistyy.
- varmuuskopiot liitännäisen kansiosta ja asetustiedostosta, jossa Vesktop tai Equibop säilyttää valitun kansion. Oletuksena jokaisesta asennuksesta säilytetään 10 uusinta liitännäisen varmuuskopiota.
- kopiot tiedostoista, joita olet itse muuttanut Vencord- tai Equicord-kansiossa. Ne tehdään ennen kansion päivitystä. Oletuksena kunkin kansion 10 uusinta kopiota säilytetään.
- tieto jokaisesta muutoksesta: kansio, commitit sekä muutettavien tiedostojen nimet ja tarkistussummat. Yhdessä edellisen koosteen kopion kanssa sillä kumotaan keskeytynyt muutos. Koosteen kopio poistetaan, kun muutos on valmis tai kumottu. Valmiista muutoksista säilytetään oletuksena 20 uusinta tietoa.
- diagnoosiraportit, vain jos tallennat sellaisen. Käyttäjänimet, kansiopolut, osoitteet ja muuttamiesi tiedostojen nimet jätetään pois. Diagnoosi kysyy GitHub-palvelusta uusinta versiota eikä lähetä muuta.
- kopio asennusohjelmasta, jotta liitännäinen voi käynnistää sen, sekä yksityiset koontityökalut

Lokeissa ja varmuuskopioissa ei ole Discord-viestejä, eikä mitään tästä lähetetä verkkoon.

## Tietokone ja selain

Tietokoneella median lataus, PDF, kuvat ja asennusohjelma käyttävät apuosaa, joka toimii Discord-sivun ulkopuolella. Se hyväksyy osoitteiksi vain Discordin mediapalvelimet ja GitHubin.

Selaimessa tällaista apuosaa ei ole. Asetukset ja viimeisin vienti säilytetään sivuston discord.com selaintallennustilassa tai selainlaajennuksessa, tiedostot tallennetaan tavallisina latauksina, eivätkä PDF, kuvien luonti ja asennusohjelma ole käytettävissä. Sivuston discord.com selaintietojen tyhjentäminen poistaa tämän tallennustilan.

## Kuinka kauan tiedot säilyvät ja miten poistat ne

- ”Tietosuoja ja tiedot” liitännäisen asetuksissa näyttää, mitä on tallennettu. Siellä voit poistaa viimeisimmät viennit, lokit, varmuuskopiot ja väliaikaiset tiedostot.
- ”Tietosuoja ja tiedot” asennusohjelmassa tekee saman lokeille, varmuuskopioille, väliaikaisille tiedostoille ja yksityisille koontityökaluille.
- Muutostiedot ja diagnoosiraportit voi myös poistaa asennusohjelmassa. Keskeneräisen muutoksen tiedot ja varmuuskopiot säilyvät, kunnes päätät asiasta.
- Viedyt tiedostot, leikepöytä ja lataukset säilyvät, kunnes poistat ne.
- Asennuksen poisto poistaa liitännäisen kansion ja koostaa asiakasmodin ilman sitä. Liitännäisen asetukset, viimeisimmät viennit, asennusohjelman tiedot ja lähdekoodikansio säilyvät, jotta voit palata takaisin. Sen jälkeen voit poistaa kansiot %APPDATA%\MultiMessageCopy ja %LOCALAPPDATA%\MultiMessageCopy.
- Jos olet ottanut pilvisynkronoinnin käyttöön Vencordissa tai Equicordissa, liitännäisen asetukset voivat kuulua siihen. Hallitset tätä asiakasmodissa.

## Kysymykset ja muutokset

Projekti ei saa viestejäsi, asetuksiasi tai vientejäsi, joten se ei voi etsiä, korjata tai poistaa niitä puolestasi. Ota Discordin, GitHubin tai muiden hallussa olevista tiedoista yhteyttä niihin.

MultiMessageCopya koskevia kysymyksiä voi esittää projektin issue-sivulla GitHubissa. Sivu on julkinen, joten älä julkaise siellä yksityisiä tietoja tai viestejä.

Tämä asiakirja on osa liitännäistä ja muuttuu sen mukana. Versio ja päivämäärä näkyvät ylhäällä, ja aiemmat versiot voi lukea koodivaraston historiasta.

---

Tämä tiedosto luodaan tiedostosta `privacy/fi.json`. Sama teksti on osa liitännäistä ja asennusohjelmaa, ja sen voi lukea niissä ilman internetiä.
