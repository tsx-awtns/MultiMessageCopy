# MultiMessageCopy: Polityka prywatności

Wersja 1.7 · 2026-12-25

[English](../../PRIVACY.md)

Ten dokument wyjaśnia, z jakimi danymi pracuje MultiMessageCopy, dokąd one trafiają i jak je usunąć. Opisuje to, co robi opublikowany kod źródłowy.

## Czego dotyczy ten dokument

MultiMessageCopy to projekt open source opublikowany przez Eiris na GitHub. Składa się z dwóch części: wtyczki, która działa w Discord, Vesktop, Equibop lub w przeglądarce, oraz instalatora dla Windows ze skryptami PowerShell.

Discord, Vencord, Equicord, Vesktop, Equibop, GitHub, Node.js, Git i rejestr npm należą do innych podmiotów. Przetwarzają one dane według własnych zasad, a ten dokument nie wypowiada się w ich imieniu.

MultiMessageCopy nie ma własnego serwera ani konta. Nie zawiera reklam, analityki ani śledzenia i nie wysyła do projektu twoich wiadomości ani ustawień.

## Co wtyczka odczytuje w Discord

Wtyczka pracuje tylko z wiadomościami, które twoje konto Discord już może zobaczyć. Odczytuje je, gdy zaznaczasz, kopiujesz, zapisujesz jako obraz lub eksportujesz albo gdy otwierasz jedno z tych okien. Może to obejmować:

- treść wiadomości, ich czas, edycje, odpowiedzi, wiadomości przekazane, przypięte i linki
- nazwy, nazwy wyświetlane, pseudonimy na serwerze, identyfikatory użytkowników i awatary osób na czacie
- nazwy i identyfikatory czatu lub kanału, serwera i wspomnianych ról
- załączniki, obrazy, filmy, naklejki, emoji i podglądy linków
- reakcje z ich liczbą oraz ankiety z odpowiedziami i liczbą głosów. Wtyczka nie odczytuje, kto zareagował lub zagłosował.
- twój własny identyfikator użytkownika, aby oznaczyć twoje wiadomości w eksporcie

Starsze wiadomości są wczytywane przez aplikację Discord przy użyciu twojego zwykłego logowania do Discord. Wtyczka nie odczytuje ani nie zapisuje twojego hasła ani tokenu logowania.

Celem jest zawsze funkcja uruchomiona przez ciebie. Zaznaczone wiadomości pozostają w pamięci do wyjścia z zaznaczania, zamknięcia okna lub zakończenia aplikacji.

## Co jest zapisywane na twoim urządzeniu

- Ustawienia wtyczki: twoje wybory, na przykład format, kolory, język i ukrywanie nazw. Mod klienta, Vencord lub Equicord, zapisuje je razem ze swoimi innymi ustawieniami. Słowa wpisane w celu ukrycia nie są zapisywane.
- Ostatni eksport: dla każdego czatu wyeksportowanego w całości identyfikator kanału, identyfikator najnowszej wiadomości i czas. Dzięki temu działa „Nowe od”. Treść wiadomości nie jest tam zapisywana.
- Schowek: to, co kopiujesz, trafia do schowka systemu. Windows może przechowywać historię schowka lub ją synchronizować, jeśli ta funkcja jest włączona.
- Wyeksportowane pliki: są zapisywane w wybranym przez ciebie miejscu. MultiMessageCopy nie prowadzi ich listy i nigdy ich nie usuwa.
- Pliki tymczasowe na komputerze: każdy eksport jest najpierw zapisywany w folderze, którego nazwa zaczyna się od mmc-work-export. Może on zawierać wiadomości, multimedia i gotowe pliki tego eksportu w czytelnej postaci. Jest usuwany, gdy zamkniesz gotowy eksport, gdy go anulujesz i gdy eksport się nie powiedzie. Po awarii usuwa go następny eksport. Usunięte dane mogą pozostać na dysku, dopóki nie zostaną nadpisane. Starszy program aktualizujący PowerShell używa folderu, którego nazwa zaczyna się od mmc-update.

## Kiedy dane opuszczają twoje urządzenie

Nie wszystko odbywa się lokalnie. Istnieją te połączenia:

- Discord (discord.com): wczytywanie starszych wiadomości dla „Zaznacz wszystko” i dla eksportów. Discord widzi, o który kanał chodzi, tak jak przy przewijaniu czatu w górę.
- Serwery multimediów Discord (cdn.discordapp.com, media.discordapp.net i podobne): pobieranie plików, jeśli włączysz pobieranie multimediów, oraz obrazów do tworzenia plików PDF i obrazów.
- GitHub (github.com, api.github.com, raw.githubusercontent.com i jego serwery pobierania): sprawdzanie aktualizacji przy starcie aplikacji, jeśli jest włączone, oraz zawsze po otwarciu ustawień wtyczki lub wyszukaniu aktualizacji. Stamtąd są też pobierane aktualizacje i instalator.

Każdy serwer, z którym się łączysz, widzi twój adres IP, czas i szczegóły techniczne, takie jak nazwa programu. MultiMessageCopy nie dodaje do zapytań do GitHub nazw, treści wiadomości ani własnego identyfikatora. GitHub pokazuje projektowi, ile razy plik został pobrany, ale nie przez kogo.

Wyeksportowany plik HTML także może połączyć się z Discord: jeśli multimedia nie zostały pobrane, przeglądarka wczytuje obrazy z serwerów Discord, gdy ktoś otworzy plik. Pliki PDF, Word i Excel oraz eksporty z pobranymi multimediami zawierają swoje obrazy albo tylko linki.

## Wiadomości innych osób

Eksport lub kopia zwykle zawiera dane osobowe innych osób. To ty decydujesz, co zapisujesz, gdzie to przechowujesz i komu przekazujesz, i to ty za to odpowiadasz. W zależności od miejsca zamieszkania i celu mogą obowiązywać przepisy o ochronie danych, prawo autorskie, poufność i warunki Discord.

- Eksportuj tylko to, czego potrzebujesz, i usuń to, gdy nie będzie już potrzebne.
- Zapytaj osoby, których to dotyczy, zanim przekażesz lub opublikujesz ich wiadomości.
- Eksporty nie są chronione hasłem. Pliki HTML są zaszyfrowane, aby zmiany były zauważalne, ale klucz znajduje się w pliku. Każdy, kto ma plik, może go przeczytać.

## Ukrywanie nazw

„Ukryj nazwy” zastępuje znane nazwy, identyfikatory, awatary, linki Discord i nazwy plików oraz słowa dodane przez ciebie. Działa na twoim urządzeniu, zanim cokolwiek zostanie skopiowane lub zapisane.

To pomoc, a nie gwarancja anonimowości. Pseudonimy nieznane wtyczce, bardzo krótkie nazwy, styl pisania, godziny, obrazy, inne linki i sama treść nadal mogą zdradzić, kim ktoś jest. Zawsze sprawdź wynik przed udostępnieniem.

## Instalator i aktualizacje

Instalator i skrypty nie odczytują wiadomości z Discord. Szukają na komputerze Discord, Vesktop, Equibop, przeglądarek, folderów z kodem źródłowym i narzędzi do kompilacji: w znanych folderach, wśród uruchomionych programów i na liście zainstalowanych programów Windows. Wynik pozostaje na twoim komputerze.

- GitHub: najnowsza wersja MultiMessageCopy i jej pliki, kod źródłowy Vencord lub Equicord, także gdy instalator ma pobrać ich najnowszą wersję, oraz program, którym te projekty łączą Discord ze swoją kompilacją.
- Rejestr npm (registry.npmjs.org): pnpm i pakiety potrzebne Vencord lub Equicord do kompilacji. Sama kompilacja może pobrać kolejne pliki, o które proszą te projekty.
- nodejs.org i GitHub: prywatne kopie Node.js i Git, tylko jeśli ich brakuje lub nie pasują i tylko po twojej zgodzie.
- GitHub i nodejs.org: najnowsze wersje Vencord, Equicord, Vesktop, Equibop, Git i Node.js przy uruchomieniu instalatora, przy ponownym wyszukiwaniu lub dodaniu folderu oraz po zakończeniu zadania, na przykład po udanej aktualizacji. Sprawdza on tylko to, co znalazł na tym komputerze.

Instalator przechowuje swoje dane w folderze MultiMessageCopy w %APPDATA% i %LOCALAPPDATA%:

- foldery źródłowe, miejsca docelowe i wersje, które zainstalował, oraz twoje ustawienia instalatora
- przeglądarka, którą potwierdzasz w konfiguracji przeglądarki, z sumą kontrolną tej wersji. Instalator nie czyta żadnych danych przeglądarki
- dzienniki z krokami, ścieżkami folderów i komunikatami narzędzi do kompilacji. Ścieżki mogą zawierać twoją nazwę użytkownika Windows. Dzienniki starsze niż 30 dni są usuwane przy następnym uruchomieniu instalatora.
- kopie zapasowe folderu wtyczki i pliku ustawień, w którym Vesktop lub Equibop przechowują wybrany folder. Domyślnie dla każdej instalacji zachowywanych jest 10 najnowszych kopii wtyczki.
- kopie plików, które samodzielnie zmieniono w folderze Vencord lub Equicord, tworzone przed aktualizacją tego folderu. Domyślnie zachowywanych jest 10 najnowszych kopii każdego folderu.
- zapis każdej zmiany: folder, commity oraz nazwy i sumy kontrolne zmienianych plików. Razem z kopią poprzedniej kompilacji służy do cofnięcia przerwanej zmiany. Kopia kompilacji jest usuwana, gdy zmiana zostanie ukończona lub cofnięta. Z ukończonych zmian domyślnie zachowywanych jest 20 najnowszych zapisów.
- raporty diagnostyczne, tylko jeśli je zapiszesz. Nazwy użytkowników, ścieżki folderów, adresy i nazwy zmienionych przez ciebie plików są pomijane. Diagnostyka pyta GitHub o najnowszą wersję i nie wysyła nic więcej.
- kopia instalatora, aby wtyczka mogła go uruchomić, oraz prywatne narzędzia do kompilacji

Dzienniki i kopie zapasowe nie zawierają wiadomości z Discord i nic z tego nie jest nigdzie wysyłane.

## Komputer i przeglądarka

Na komputerze pobieranie multimediów, pliki PDF, obrazy i instalator korzystają z modułu pomocniczego, który działa poza stroną Discord. Przyjmuje on jako adresy tylko serwery multimediów Discord i GitHub.

W przeglądarce nie ma takiego modułu. Ustawienia i ostatni eksport są przechowywane w pamięci przeglądarki dla discord.com lub przez rozszerzenie, pliki są zapisywane jako zwykłe pobrania, a PDF, tworzenie obrazów i instalator nie są dostępne. Wyczyszczenie danych przeglądarki dla discord.com usuwa tę pamięć.

## Jak długo dane pozostają i jak je usunąć

- „Prywatność i dane” w ustawieniach wtyczki pokazuje, co jest zapisane. Możesz tam usunąć ostatnie eksporty, dzienniki, kopie zapasowe i pliki tymczasowe.
- „Prywatność i dane” w instalatorze robi to samo z dziennikami, kopiami zapasowymi, plikami tymczasowymi i prywatnymi narzędziami do kompilacji.
- Zapisy zmian i raporty diagnostyczne można też usunąć w instalatorze. Zapisy i kopie zapasowe nieukończonej zmiany pozostają, dopóki nie zdecydujesz.
- Wyeksportowane pliki, schowek i pobrane pliki pozostają, dopóki ich nie usuniesz.
- Odinstalowanie usuwa folder wtyczki i kompiluje mod klienta bez niej. Ustawienia wtyczki, ostatnie eksporty, dane instalatora i folder źródłowy pozostają, aby można było wrócić. Potem możesz usunąć %APPDATA%\MultiMessageCopy i %LOCALAPPDATA%\MultiMessageCopy.
- Jeśli w Vencord lub Equicord włączono synchronizację w chmurze, ustawienia wtyczki mogą być jej częścią. Zarządzasz tym w modzie klienta.

## Pytania i zmiany

Projekt nie otrzymuje twoich wiadomości, ustawień ani eksportów, więc nie może ich dla ciebie wyszukać, poprawić ani usunąć. W sprawie danych, które mają Discord, GitHub lub inni, skontaktuj się z nimi.

Pytania o MultiMessageCopy można zadać na stronie zgłoszeń projektu na GitHub. Ta strona jest publiczna, więc nie publikuj tam prywatnych danych ani wiadomości.

Ten dokument jest częścią wtyczki i zmienia się razem z nią. Wersja i data są podane na górze, a wcześniejsze wersje można przeczytać w historii repozytorium.

---

Ten plik jest tworzony z `privacy/pl.json`. Ten sam tekst jest częścią wtyczki i instalatora i można go tam przeczytać bez internetu.
