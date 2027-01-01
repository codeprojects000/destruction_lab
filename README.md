# DESTRUCTION LAB

**Kod, AI i reszta** · [kodaiireszta.pl](https://kodaiireszta.pl) · [YouTube](https://www.youtube.com/@kodaiireszta)

![DESTRUCTION LAB](obrazy/okladka.jpg)

Symulator zniszczeń 3D w przeglądarce. Wieżowiec, parking, most, halę i wieżę stalową można zburzyć meteorytem, kulą na dźwigu albo trzęsieniem ziemi. Kod napisał Claude według opisów autora kanału.

> Symulator rozrywkowy z uproszczoną fizyką. Nie służy do analiz inżynierskich.

## Uruchomienie

**W przeglądarce:** otwórz adres z GitHub Pages (Chrome lub Edge na komputerze). Pierwsze wczytanie pobiera ponad 55 MB.

**Na Windowsie bez internetu:** kliknij **Code > Download ZIP**, rozpakuj i uruchom `URUCHOM.bat`.

Pierwszy start trwa najdłużej, bo karta graficzna kompiluje shadery. Na ekranie widać postęp. Zalecana jest osobna karta graficzna.

## Co potrafi

- własny solver naprężeń, który decyduje, co pęka i kiedy
- pokazy: noc i burza, meteoryt, dźwig z kulą, trzęsienie ziemi
- ekstremalne zwolnienie tempa, powtórki i reżyser kamery
- tryb laboratoryjny z mapą naprężeń
- nagrywanie 30-sekundowego filmu
- benchmark od 100 do 5000 elementów

## Sterowanie

| Klawisz | Działanie |
|---|---|
| Enter | uruchom demo |
| Spacja | pauza |
| R | przywróć konstrukcję |
| B | ekstremalne zwolnienie |
| C | reżyser kamery |
| H | ukryj interfejs |
| F | pełny ekran |
| 1–5 | scenariusze |
| Mysz, W A S D, Q E | kamera |

Pełna lista jest w pliku [CZYTAJ-MNIE.txt](CZYTAJ-MNIE.txt).

![Meteoryt uderza w parking](obrazy/parking.jpg)
![Wieżowiec rozpada się, widok z ulicy](obrazy/z-ulicy.jpg)

## Technologie

JavaScript, [Three.js](https://threejs.org) (WebGL 2), [Rapier](https://rapier.rs), mp4-muxer i własny solver konstrukcji.

## Budowanie ze źródeł

Wymaga Node.js 20 lub nowszego.

```bash
cd kod-zrodlowy
npm install
node build.mjs
```

Wynik trafia do `kod-zrodlowy/dist`. Aby zaktualizować stronę, skopiuj stamtąd `index.html` i folder `assets` do głównego folderu.

## Licencje

Modele pojazdów (CC BY 4.0), tekstury, niebo i drzewa: [LICENCJE.txt](LICENCJE.txt). Biblioteki: [LICENCJE-BIBLIOTEK.txt](LICENCJE-BIBLIOTEK.txt).
