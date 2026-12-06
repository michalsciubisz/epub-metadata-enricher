# Metadane do Calibre

Lokalna aplikacja przeglądarkowa, która pobiera metadane książki i porównuje je z bieżącym wpisem w Calibre. Podaj adres konkretnego wydania w Goodreads lub Lubimyczytać. Możesz też podać oba linki. Kliknij **Wczytaj metadane**, aby pobrać strony i zobaczyć pola do skopiowania. Podaj ścieżkę do `metadata.opf` lub folderu książki, aby pracować z wpisem w Calibre. Sama ścieżka wystarczy, żeby wczytać obecne dane bez pobierania stron.

Goodreads dostarcza m.in. tagi i identyfikator książki. Gdy podasz Lubimyczytać, dane wydania z tego źródła mają pierwszeństwo. Jeśli Goodreads zwróci ekran weryfikacji lub nie uda się odczytać danych książki, aplikacja pokaże dane z Lubimyczytać, o ile podasz działający link do wydania. Status Goodreads jest wyświetlany przy jego adresie. Po ekranie weryfikacji lub odpowiedzi HTTP 429 aplikacja wstrzymuje nowe zapytania do Goodreads na co najmniej 60 sekund. W tym czasie może nadal wczytać dane z Lubimyczytać. Wyniki można edytować i kopiować pojedynczo.

## Uruchomienie w Windows

Przy pierwszym uruchomieniu utwórz środowisko i zainstaluj zależności. W PowerShellu, w katalogu projektu, wykonaj:

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

Aby uruchomić aplikację, użyj:

```powershell
.\venv\Scripts\python.exe main.py
```

Formularz otworzy się w domyślnej przeglądarce. Możesz również użyć adresu wyświetlonego w terminalu. Aby zatrzymać aplikację, naciśnij `Ctrl+C` w PowerShellu.

## Odczyt otwartych kart w Chrome lub Edge

1. Otwórz `chrome://extensions` w Chrome lub `edge://extensions` w Edge.
2. Włącz **Tryb deweloperski**, wybierz **Załaduj rozpakowane** i wskaż folder `browser-extension` z tego projektu.
3. Uruchom aplikację lub odśwież jej kartę po zainstalowaniu rozszerzenia. Otwórz Goodreads i opcjonalnie Lubimyczytać w tym samym profilu. W formularzu podaj adresy tych kart i kliknij **Wczytaj metadane**.

Rozszerzenie przekazuje HTML otwartej karty do aplikacji lokalnej. Jeżeli nie znajdzie pasującej karty, aplikacja spróbuje pobrać stronę bezpośrednio. Jeżeli karta Goodreads nadal pokazuje ekran weryfikacji, ukończ weryfikację na tej karcie i ponów odczyt. Rozszerzenie nie potrzebuje dostępu do plików cookie. Gdy zaktualizujesz pliki rozszerzenia, przeładuj je na stronie rozszerzeń i odśwież kartę aplikacji.

## Raport braków metadanych

Zębatka obok przycisku motywu otwiera ustawienia folderu biblioteki używanego przez raport. Domyślna ścieżka to `C:\OtherStuff\Biblioteca`. Aplikacja zapisuje zmianę w lokalnym pliku `.metadata-filler-settings.json` w katalogu projektu. Raport pomija podfoldery zaczynające się od kropki, w tym `.caltrash` i `.calnotes`.

## Zapis wybranych metadanych w Calibre

W Calibre otwórz folder wybranej książki i skopiuj pełną ścieżkę do `metadata.opf` lub do folderu. Następnie zamknij Calibre, żeby zwolnić dostęp do biblioteki. Wklej ścieżkę w sekcji **Źródła danych**. Po kliknięciu **Wczytaj metadane** aplikacja pokaże bieżące dane i okładkę obok propozycji.

Porównanie pokazuje bieżące i proponowane wartości w grupach. Możesz zaznaczyć pojedyncze pola, wszystkie zmiany albo tylko brakujące wartości. Filtr ukrywa pola bez różnic. Puste i identyczne propozycje są wyłączone z zapisu. **Zapisz wybrane zmiany** aktualizuje zaznaczone, niepuste pola oraz wybraną do podmiany okładkę
w bibliotece. Puste pole pozostawia poprzednią wartość. W przypadku daty zawierającej
tylko miesiąc i rok aplikacja zapisuje pierwszy dzień tego miesiąca.
Po zmianie autora lub tytułu Calibre może przenieść folder książki. Do kolejnego
wczytania użyj wtedy aktualnej ścieżki do folderu książki.

Aplikacja używa polecenia `calibredb` dostarczanego przez Calibre. Powinno być
dostępne w `PATH`. Kolumny własne pojawiają się w podglądzie, jeśli istnieją w
bibliotece pod nazwami wyszukiwania `#originaltitle`, `#universe` lub `#pages`;
zapis dotyczy rekordu w bibliotece, a osadzanie metadanych w plikach EPUB pozostaje
oddzielną operacją.


Po wczytaniu metadanych link **Szukaj obrazów** w każdej karcie źródła otwiera wyniki dla
tytułu z tej strony. Po pobraniu okładki wybierz plik JPG lub WebP w sekcji **Zapis do
Calibre**, sprawdź podgląd, zaznacz **Nadpisz obecną okładkę** i kliknij **Zapisz wybrane zmiany**.
Przy zapisie aplikacja konwertuje WebP do JPEG. Dla animowanego WebP używa pierwszej klatki. Możesz zapisać tylko okładkę. Aplikacja używa do tego narzędzia `calibre-debug`,
dostarczanego razem z Calibre.
