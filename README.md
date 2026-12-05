# Metadane do Calibre

Lokalna aplikacja przeglądarkowa, która przygotowuje metadane do ręcznego wklejenia w Calibre. Wklej adres i HTML strony konkretnego wydania z Goodreads oraz opcjonalnie z Lubimyczytać, a następnie kliknij **Wyciągnij dane**. Wyniki można edytować i kopiować pojedynczo.

Aplikacja odczytuje m.in. autorów, serię, wydawcę, opis i identyfikatory (`isbn:`, `url:`, `goodreads:`, `asin:`). Tagi pochodzą z Goodreads, a dane wydania z Lubimyczytać mają pierwszeństwo, jeśli podasz to źródło. Analiza odbywa się lokalnie na wklejonym HTML.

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

## Zapis wybranych metadanych w Calibre

W Calibre otwórz folder wybranej książki i skopiuj pełną ścieżkę do folderu. Następnie zamknij Calibre, żeby zwolnić dostęp do biblioteki.
W aplikacji wklej ścieżkę w sekcji **Zapis do Calibre** i kliknij **Wczytaj z Calibre**.
Aplikacja odczyta `metadata.opf` i wskazaną w nim okładkę JPG z tego folderu.

Porównaj obecne dane z propozycjami, popraw je w razie potrzeby i zaznacz pola do
aktualizacji. **Zapisz wybrane zmiany** aktualizuje zaznaczone, niepuste pola oraz wybraną do podmiany okładkę
w bibliotece. Puste pole pozostawia poprzednią wartość. W przypadku daty zawierającej
tylko miesiąc i rok aplikacja zapisuje pierwszy dzień tego miesiąca.
Po zmianie autora lub tytułu Calibre może przenieść folder książki. Do kolejnego
wczytania użyj wtedy aktualnej ścieżki do folderu książki.

Aplikacja używa polecenia `calibredb` dostarczanego przez Calibre. Powinno być
dostępne w `PATH`. Kolumny własne pojawiają się w podglądzie, jeśli istnieją w
bibliotece pod nazwami wyszukiwania `#originaltitle`, `#universe` lub `#pages`;
zapis dotyczy rekordu w bibliotece, a osadzanie metadanych w plikach EPUB pozostaje
oddzielną operacją.


Po analizie HTML link **Szukaj obrazów** w każdej karcie źródła otwiera wyniki dla
tytułu z tej strony. Po pobraniu okładki wybierz plik JPG w sekcji **Zapis do
Calibre**, sprawdź podgląd obok obecnej okładki i kliknij **Zapisz wybrane zmiany**.
Możesz zapisać tylko okładkę. Aplikacja używa do tego narzędzia `calibre-debug`,
dostarczanego razem z Calibre.
