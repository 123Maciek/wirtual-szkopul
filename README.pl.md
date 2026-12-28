# Wirtual Szkopuł dla Chrome i Opery

## Instalacja

1. Rozpakuj ZIP do folderu, który zostawisz w stałym miejscu.
2. Otwórz `chrome://extensions` w Chrome albo `opera://extensions` w Operze i Operze GX. Włącz **Tryb dewelopera**.
3. Kliknij **Wczytaj rozpakowane**, wskaż folder z `manifest.json` i odśwież karty Szkopuła.

Dodatek pozostaje wczytany po restarcie przeglądarki. Przy aktualizacji podmień pliki w dotychczasowym folderze i kliknij **↻** przy dodatku. Zachowasz zapis rund w tym profilu.

## Działanie

Na stronie **Zadania** kliknij zielone **Zacznij wirtuala** przy wybranej rundzie i potwierdź start. Każda runda ma jeden start i trwa do **5 godzin**. Żeby zakończyć wcześniej, kliknij **Zakończ** pod zegarem na stronie Szkopuła i potwierdź. Jednocześnie trwa jeden wirtual w profilu przeglądarki.

Jasny zegar **pod menu po lewej** pokazuje pozostały czas i pasek wykorzystanego czasu ze skalą godzin. Gdy boczne menu jest schowane, zegar pojawia się w lewym dolnym rogu. Ostatnia godzina jest bursztynowa, ostatnie 15 minut czerwone. Czas biegnie także po zamknięciu przeglądarki.

Pliki PDF otwierają się w podglądzie przeglądarki. Na karcie PDF czas możesz sprawdzić w okienku rozszerzenia.

Podczas wirtuala w konkursie, w którym go rozpoczęto, lista **Zadania** i formularz **Wyślij** pokazują zadania wybranej rundy. Menu aktywnego konkursu pokazuje tylko **Zadania**, **Pliki i testy**, **Wyślij** oraz **Moje zgłoszenia**. Bezpośrednie adresy rankingu i pozostałych zakładek prowadzą do listy zadań. Z innych konkursów Szkopuła możesz korzystać normalnie. W zgłoszeniach wirtuala końcowa punktacja i raport są osłonięte. W DOM rozpoznane wyniki mają wartość `-1`. Oryginalne odpowiedzi Szkopuła nadal można odczytać w panelu **Sieć**. Wstępne testy, status i przycisk **Pokaż kod** są dostępne. Podczas wirtuala komórki w kolumnie **Wynik** w tabeli **Zadania** są puste. Rozszerzenie może działać obok „Szkopuła — trybu olimpijskiego”.

Po końcu czasu karta wyniku pokazuje sumę najlepszych rezultatów zadań, liczbę zgłoszeń i czas osiągnięcia najlepszego wyniku. Liczy tylko zwykłe zgłoszenia wysłane od startu do końca wirtuala. Ocenianie w toku daje wynik częściowy; przy problemie z odczytem historii użyj **Odśwież wynik**. Do karty wrócisz przez **Zobacz wynik** przy zakończonej rundzie albo okienko rozszerzenia. Powtórny start rundy jest zablokowany.

Rozszerzenie działa lokalnie na `https://szkopul.edu.pl/`, z uprawnieniami **storage** i **alarms** oraz dostępem do Szkopuła. Reguły nawigacji działają tylko dla adresów konkursu z aktywnym wirtualem. Odczytuje strony tego serwisu przy bieżącym zalogowaniu, bez backendu i wysyłania danych do innych usług. Pobiera kod najlepszych własnych zgłoszeń wyłącznie do ponownej wysyłki na Szkopuł. Kod nie jest zapisywany przez rozszerzenie. ZIP zawiera wyłącznie pliki rozszerzenia i ten README, bez historii użytkownika, testów i danych komputera.

Szkopuł musi pozwalać na wysyłanie do wybranych zadań. Blokada powtórki jest lokalna dla profilu przeglądarki; odinstalowanie lub usunięcie danych rozszerzenia usuwa jej zapis.

## Automatyczna ponowna wysyłka

Gdy Szkopuł zakończy ocenianie, rozszerzenie automatycznie wyśle po jednym najlepszym rozwiązaniu do każdego zadania, do którego wysłano zgłoszenie podczas wirtuala. Przy remisie wybiera najwcześniejsze zgłoszenie. Każde przyjęte ponowne zgłoszenie zużywa jedną próbę. Szkopuł musi nadal przyjmować rozwiązania do zadania.

Przeglądarka musi działać, dodatek musi być wczytany, a użytkownik zalogowany na konto z rundy. Rozszerzenie może otworzyć na czas wysyłki kartę Szkopuła w tle. Karta wyniku pokazuje stan wysyłki. Jeśli nie da się ustalić, czy serwer przyjął kod, rozszerzenie zapisuje brak potwierdzenia. Wtedy sprawdź historię zgłoszeń na Szkopule.

Funkcja obejmuje nowe wirtuale i rundę trwającą w momencie aktualizacji. Zapisane wcześniej zakończone rundy pozostają w historii bez automatycznej wysyłki.