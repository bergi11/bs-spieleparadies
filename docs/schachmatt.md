# Schachmatt

Matt-Rätsel: Matt in 1 (Leicht), in 2 (Mittel) und in 3 (Schwer). Spiel-ID `chess`.

## Woher die Rätsel kommen

Aus der Rätsel-Datenbank von Lichess, <https://database.lichess.org/#puzzles>.
Die Exporte stehen laut Lichess unter **Creative Commons CC0** – frei nutzbar,
ohne Namensnennung. Das Regelblatt nennt die Quelle trotzdem.

Jede Zeile dort enthält die Stellung, die Lösung in UCI, eine Wertung,
Beliebtheit, Anzahl der Spiele und Themen-Tags (`mateIn1`, `mateIn2`, …). Bei
Lichess ist der erste Zug der Lösung der des Gegners; der Erzeuger spielt ihn
vorab und merkt ihn sich als `zuletzt`, damit das Brett ihn markiert.

Erklärungen in Sätzen hat die Datenbank nicht. Es gibt auch sonst keinen
brauchbaren Datensatz mit Erklärungen (die bekannten sind englisch, für
KI-Training gebaut und ohne klare Lizenz). Darum erzeugt das Spiel sie selbst,
siehe unten.

## Neue Rätsel erzeugen

```bash
curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst   # ~300 MB
zstd -d lichess_db_puzzle.csv.zst                                 # ~1 GB
npm run puzzles:chess -- lichess_db_puzzle.csv
```

Die CSV gehört nicht ins Repo. Ohne Pfad übernimmt das Skript nur, was schon
in `raetsel.json` steht. Die Datenbank ändert sich jeden Monat – darum gilt wie
bei Sudoku: Eine Auflage, die einmal in `raetsel.json` steht, wird nie neu
gezogen. Für mehr Rätsel eine neue Auflage mit eigenem Nummernblock und
Startwert an `AUFLAGEN` in `scripts/build-chess.ts` hängen.

Ausgewählt wird nur, was bei Lichess gut erprobt ist (Beliebtheit ≥ 90,
mindestens 1000-mal gespielt, Wertungsabweichung ≤ 80), in einem Wertungsband
je Stufe. Innerhalb einer Stufe sind die Rätsel nach Wertung geordnet.
Jedes Rätsel muss die eigene Matt-Suche als Matt in **genau** N bestätigen,
und die Lösung von Lichess muss legal im Matt enden.

## Wie das Spiel ohne Engine auskommt

`src/games/chess/logic.ts` hat einen vollständigen Zuggenerator mit Rochade,
en passant und Umwandlung. `npm run check:chess` prüft ihn gegen bekannte
Perft-Zählungen. Darauf sitzt eine Matt-Suche (`mattIn`, `zwingtMatt`), die
nichts bewertet, sondern bei höchstens drei Zügen schlicht alle Antworten
durchprobiert, mit Zwischenspeicher. Alle ersten Züge eines Matt in 3 zu
prüfen und zu erklären dauert im Prüfskript (Node, Desktop) unter einer halben
Sekunde; ein einzelner Zug geht entsprechend schneller. Auf einem echten Handy
ist das noch nicht gemessen.

Daraus folgt:

- **Richtig ist jeder Zug, der das Matt rechtzeitig erzwingt**, nicht nur der
  von Lichess. Bei Lichess zählen Alternativen nur im letzten Zug.
- **Der Gegner** spielt die zäheste Verteidigung (das Matt dauert danach am
  längsten); unter gleich zähen nimmt er die von Lichess.
- **Falsche Züge** erklärt `fehlerErklaerung` an der Widerlegung: Patt, kein
  Schach, König entkommt, Figur wird geschlagen, Gegenschach. Ein Pfeil zeigt
  den Zug und die Antwort darauf.
- **Matt** erklärt `mattErklaerung`: wer Schach gibt, was die Fluchtfelder
  deckt oder zustellt, warum niemand schlagen oder dazwischenziehen kann.
- **Richtige Zwischenzüge** nennen, wie viele Antworten bleiben, oder bei einem
  stillen Zug die Drohung (der Zug, der matt setzte, dürfte der Gegner
  aussetzen).

## Verweise im Text

Züge, schachgebende und deckende Figuren sowie Fluchtfelder sind in jeder
Erklärung antippbar. Ein Tipp darauf zeigt auf dem Brett nur diesen einen Zug
oder Schlag als Pfeil (bei Feldern den Pfeil vom Decker aufs Feld) und rahmt
das Feld ein; ein zweiter Tipp zeigt wieder die ganze Erklärung. Die Farbe der
Unterstreichung folgt dem Pfeil: grün eigene Züge, rot der falsche Zug, orange
die Antwort des Gegners, blau reine Felder.

Ein gelöstes Brett zeigt von sich aus die Schläge aller schachgebenden Figuren
auf den König (`schachAnzeige`) – auch ohne Meldung, etwa nach dem Neuladen.
Den Mattzug selbst zeigt der Verweis darauf.

Gebaut werden die Sätze mit Markierungen `⟦Text|Code⟧`; `erklaerung` in
`logic.ts` zerlegt sie in `teile` und liefert den Klartext daneben.
`npm run check:chess` prüft, dass jeder Verweis auf echte Felder zeigt und die
Teile zusammen genau den Klartext ergeben.

Die Verweise stehen mitten im Satz und erreichen nicht die sonst üblichen 44 px
Höhe; ein Polster vergrößert die Trefferfläche, so weit es ohne größere
Zeilenabstände geht.

## Annahmen

- Der Spieler spielt immer von unten; das Brett dreht sich für Schwarz.
- Drei Leben, Punkte 100/200/400 mit einem Viertel Abzug je Leben – wie Sudoku
  und Waudoku. Ein Tipp kostet ein Leben: der erste verrät die Figur, der
  zweite spielt den Zug.
- Ein falscher Zug wird nicht ausgeführt. Derselbe Fehler an derselben Stelle
  kostet nur einmal; das Ziel ist danach rot markiert.
- Gespeichert werden die gespielten Halbzüge (UCI). Beim Laden wird jeder Zug
  nachgespielt; was nicht mehr passt, wird abgeschnitten.
