# Clever hoch drei – ausgelesene Regeln und Blattdaten

Grundlage für das Spiel `clever3` in `src/games/clever3/`. Zusammengetragen
aus einer inoffiziellen englischen Übersetzung der Anleitung (12 Seiten, als
PDF vorgelegt). Ein eigenes Blatt lag nicht vor: Zahlen, Boni und Punkte
stammen aus der Blattabbildung auf Seite 9 der Anleitung, bei 300 dpi
gerendert (`pdftoppm -r 300`) und ausschnittweise vergrößert. Das Beispiel
für Blau (Seite 7) bestätigt Punkte und Lesart.

> Nachgebaut wird die **Solo-Variante**, wie bei Clever 4Ever. Punktstände
> sollen mit dem Papierspiel übereinstimmen; die Optik folgt unserem Stil.

## Gemeinsamer Kern

Ablauf und Oberfläche teilen sich beide Clever-Spiele über
`src/games/clever-shared/`:

- `wuerfel.ts` – Würfel, Zugstand, aktive und passive Phase, Neuwurf,
  Rundenwechsel, Endtitel und Fuchswertung. Farben, Rundenzahl und „passt der
  Würfel irgendwo?“ kommen als Parameter herein.
- `ui.tsx` – Kopfzeile, Start- und Endkarte, Fuchsleiste, Tisch, Würfelbühne
  samt Ablauf (`useWurfBuehne`), Wischen zwischen Bereichen (`useWischen`),
  Joker-Popup und Rückfrage beim Aufgeben.

`clever/wuerfel.ts` bindet den Kern an die Farben von Clever 4Ever und
behält dabei alle bisherigen Namen und Signaturen. `check:clever` läuft
unverändert und liefert dieselben Ergebnisse wie vor der Auslagerung,
einschließlich des Komplettdurchlaufs mit festem Zufall.

## Ablauf (Solo)

6 Runden, je aktive und passive Phase – genau wie bei Clever 4Ever:

1. **Aktiv** – bis zu 3 Würfe. Ein Würfel kommt aufs nächste Würfelfeld
   (I, II, III), alle **niedrigeren** aufs Silbertablett.
2. **Passiv** – alle 6 werfen, die 3 niedrigsten aufs Tablett, davon einen
   nehmen. Passt dort keiner, darf einer der anderen drei genommen werden.

Rundenboni: Runde 1 Neuwurf, 2 Extrawürfel (+1), 3 Beliebige Zahl, 4
schwarzes ?. Der weiße Würfel ist Joker für jede Farbe; in Blau zählt er
zusammen mit dem blauen.

## Die fünf Bereiche

### Gelb – ankreuzen

3 Reihen mit den Zahlen 1–6. Als **aktiver** Spieler nur in der Reihe des
Wurfs (1. Wurf Reihe I usw., die Reihe hängt am Würfelfeld), als **passiver**
nur graue Felder.

Graue Felder: Reihe I die 5 und 6, Reihe II die 3 und 4, Reihe III die 1 und 2.

Boni liegen **zwischen** zwei Reihen und kommen, sobald das Feld darüber und
darunter angekreuzt ist:

| Zahl | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | --- | --- | --- | --- | --- | --- |
| I/II | Neuwurf | Beliebig | pinkes ? | +1 | türkises ? | **Fuchs** |
| II/III | Beliebig | türkises ? | blaues ? | braunes ? | gelbes ? | +1 |

Wertung je Reihe nach Anzahl Kreuze: 2, 6, 12, 20, 30, 42.

### Türkis – ankreuzen

5 Reihen mit 1–6. Ein Kreuz in irgendeinem freien Feld der gewürfelten Zahl.
**Gleiche Würfel** geben weitere Kreuze in derselben Spalte: aktiv je Würfel
mit gleicher Zahl auf den eigenen Würfelfeldern, passiv je weiterem Würfel mit
gleicher Zahl auf dem Tablett.

Türkis hinterlegt sind je Reihe die ersten 6 / 5 / 3 / 2 / 1 Felder. Sind alle
türkisen Felder einer Reihe oder Spalte gekreuzt, gibt es den Bonus:

- Reihen: **Fuchs**, +1, braunes ?, türkises ?, (keiner)
- Spalten 1–6: braunes ?, pinkes ?, gelbes ?, Beliebig, blaues ?, Neuwurf

Wertung je Reihe nach Anzahl Kreuze: 1, 3, 6, 10, 15, 21.

### Blau – eintragen

Eingetragen wird immer die **Summe aus blauem und weißem Würfel**, egal wo der
andere gerade liegt. Vom vorgedruckten Mittelfeld (7) aus je 6 Felder nach
links und rechts: links genau 1 weniger als das Feld davor, rechts genau 1
mehr. Eine 7 geht immer und setzt die Folge neu an.

Punkte über den Feldern, von innen nach außen: 3, 6, 9, 13, 17, 22.
Boni darunter, von innen nach außen:

- links: –, Beliebig, gelbes ?, –, pinkes ?, +1
- rechts: –, Neuwurf, braunes ?, –, türkises ?, **Fuchs**

Wertung: Punkte über dem äußersten Feld je Seite, dazu **+4 für jede
eingetragene Zahl bis 4 und ab 10**. Beispiel der Anleitung: links 6, 7, 6
(9), rechts 8, 9, 10, 11 (13), +8 → 30.

### Braun – ankreuzen

12 Felder in vier Dreiergruppen: `1 5 3 | 4 2 6 | 4 5 2 | 1 6 3`. Nur rechts
vom letzten Kreuz, Überspringen erlaubt, Übersprungenes ist verloren.

Boni liegen zwischen zwei Feldern und kommen, wenn beide gekreuzt sind:
1·5 Beliebig, 5·3 pinkes ?, 4·2 Neuwurf, 2·6 türkises ?, 4·5 +1,
5·2 blaues ?, 1·6 gelbes ?, 6·3 **Fuchs**.

Wertung nach Anzahl Kreuze: 2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 90.

### Pink – eintragen

12 Felder von links, ohne Lücke. Im **ersten** immer der halbe Wert
(aufgerundet), ohne Bonus. Danach je Feld die Wahl:

- **halber Wert** (aufgerundet) und der Bonus darunter, oder
- **Wert × Faktor** ohne Bonus.

Faktoren Feld 2–12: ×1, ×2, ×2, ×1, ×2, ×2, ×1, ×3, ×2, ×2, ×3.
Boni Feld 2–12: Neuwurf, blaues ?, +1, Beliebig, gelbes ?, braunes ?,
Neuwurf, **Fuchs**, blaues ?, türkises ?, schwarzes ?.

Wertung: Summe aller Einträge.

## Aktionen

Je Leiste 7 Felder, von links eingekreist. Am Ende jeder Leiste ein Bonus.

| Leiste | Felder | Endbonus |
| --- | --- | --- |
| Neuwurf | 7 | **Fuchs** |
| Beliebige Zahl | 3, 4, 5, 6, ?, ?, ? | pinkes ? |
| Extrawürfel (+1) | 7 | braunes ? |

- **Neuwurf** – nur aktiv: die eben geworfenen Würfel neu werfen.
- **Beliebige Zahl** – aktiv und passiv: der gewählte Würfel zählt als andere
  Zahl. Ein Zahlenfeld gilt nur für genau diese Zahl, ein „?“ für jede. Der
  Würfel selbst ändert sich nicht – Tablett und gleiche Würfel richten sich
  weiter nach der gewürfelten Zahl.
- **Extrawürfel** – am Zugende einen beliebigen Würfel der Runde noch einmal
  nehmen, jeden höchstens einmal pro Runde. Die Lage zählt: ein gelber auf
  dem eigenen Würfelfeld II geht nur in Reihe II, einer vom Tablett nur auf
  graue Felder.

## Füchse und Endwertung

Sechs Fuchsquellen: Gelb I/II bei der 6, Türkis Reihe 1, Blau rechts außen,
Braun 6·3, Pink Feld 9 (nur mit Bonus), Ende der Neuwurf-Leiste. Jeder Fuchs
zählt so viel wie der schwächste Bereich.

| Punkte | Titel |
| --- | --- |
| ≥ 450 | Clever hoch drei! |
| 420–449 | Schön UND schlau! |
| 390–419 | Hallo, Mr. Hawking! |
| 360–389 | Nach den Sternen greifen. |
| 330–359 | Ganz schön clever! |
| 300–329 | Du bist ein Wunderkind. |
| 270–299 | Es geht aufwärts. |
| 240–269 | Gar nicht so übel. |
| 210–239 | Da geht noch was. |
| 180–209 | Einfach Pech gehabt. |
| darunter | Reden wir über etwas anderes… |

## Annahmen

Wo die Anleitung offen lässt, gilt:

- **?-Boni in Gelb** dürfen in jede Reihe, weiß wie grau – es gibt keinen
  Würfel und damit kein Würfelfeld, an dem die Reihe hängen könnte.
- **?-Boni in Türkis** geben genau ein Kreuz, ohne weitere für gleiche Würfel.
- **?-Boni in Blau** wählen direkt die Summe; angeboten werden nur Summen, die
  gerade irgendwo passen.
- **Weitere türkise Kreuze** sind optional („Auslassen“). Hat die Spalte keinen
  Platz mehr, fallen sie weg.
- **Gleiche Würfel beim Extrawürfel** zählen wie im normalen Zug: aktiv die
  Würfelfelder, passiv das Tablett.
- **Extrawürfel als passiver Spieler** geht in der ganzen Tablettphase, nicht
  erst nach dem genommenen Würfel – die Reihenfolge ändert am Ergebnis nichts.
- **Passiver Spieler ohne passenden Tablettwürfel**: ob ein Würfel passt, wird
  ohne „Beliebige Zahl“ geprüft.
- Das Symbol unter der Blau-7 lesen wir als Hinweis auf den Neuanfang mit 7,
  nicht als Bonus.
- Das Mittelfeld in Blau (7) zählt nicht zu den Randzahlen und hat keinen
  Punktwert.

## Stand der Umsetzung

- `sheet.ts` – Blattdaten, keine Regeln.
- `logic.ts` – Regelkern: Zugprüfung je Bereich, Eintragen, Verbuchen der
  Boni auf den Aktionsleisten (samt Endbonus), Aktionen benutzen, Füchse,
  Wertung. Anders als bei 4Ever stehen die Aktionsleisten im Blatt, weil am
  Ende der Neuwurf-Leiste ein Fuchs wartet.
- `wuerfel.ts` – Herkunft eines Würfels (`kontextFuer`) und Zielsuche
  (`moeglicheZiele`, `zieleImStand`).
- `bereiche.tsx`, `CleverHochDrei.tsx` – Oberfläche. Pink zeigt bei der Wahl
  zwei große Knöpfe statt eines winzigen Feldes; Braun und Pink stehen in zwei
  Zeilen, damit die Felder auf dem Handy antippbar bleiben. Die Punkte von
  Braun stehen als eigene Skala über den Feldern (Kreuze → Punkte), nicht über
  den einzelnen Feldern wie auf dem Blatt – zweizeilig sähen sie sonst wie
  Feldwerte aus. Übersprungene Felder sind durchgestrichen, Boni an ihnen blass.
  Allgemeine Wertungs- und Regelhinweise stehen in allen Bereichen in einem
  Kasten (Punkte je Reihe in Gelb und Türkis, Skala in Braun, Regeln und
  Randpunkte in Blau). Frei stehen nur Werte, die zu dem Feld oder der Reihe
  daneben gehören: Reihenpunkte rechts, Punkte über den blauen Feldern,
  Faktoren in Pink.

`npm run check:clever3` prüft die Beispiele der Anleitung (Gelb 24, Türkis 15,
Blau 30), die Zugregeln je Bereich, die Aktionsleisten, die Herkunft der
Würfel und eine ganze Partie mit festem Zufall.

### Was noch fehlen könnte

- Die Aktionsleisten sind nicht als Ganzes zu sehen, nur die einsetzbaren
  Aktionen. Bei „Beliebige Zahl“ zeigt der Knopf, welche Zahlen gehen.

Die Regeln stehen im Spiel hinter dem ? in der Kopfzeile (`regeln.tsx`).
Ändert sich eine Regel, gehört das Regelblatt mit angepasst.
