# BS Spieleparadies

Private, werbefreie Spielesammlung für zwei Personen. Wird fast ausschließlich
auf dem Handy gespielt, oft nebenbei und mit einer Hand.

## Rahmen

Diese Punkte sind gesetzt. Wenn eine Aufgabe dagegen läuft, erst nachfragen.

- **Handy zuerst.** Jede Oberfläche wird für Touch auf einem schmalen Display
  entworfen. Desktop darf funktionieren, ist aber nie der Maßstab.
- **Keine Werbung, kein Tracking, keine Analytics.** Auch nicht "nur zum Testen".
- **Kostenlos hostbar.** Alles muss im kostenlosen Tarif von Cloudflare Workers
  und D1 laufen. Keine Dienste, die eine Kreditkarte oder ein Abo verlangen.
- **Wenige Abhängigkeiten.** Spiele werden selbst gebaut, nicht eingebunden.
  Eine neue Laufzeit-Abhängigkeit braucht einen Grund, der im Commit steht.
  Für Dinge wie Zustandsverwaltung, Routing oder UI-Bibliotheken gilt: nein.
- **Bestehende Spielstände bleiben lesbar.** Ändert sich das Format eines
  Spielstands, muss der alte Stand weiterhin sinnvoll geladen werden können.
  Niemand soll seine Serie verlieren, weil wir etwas umgebaut haben.

## Technik

| Teil      | Womit                                             |
| --------- | ------------------------------------------------- |
| Frontend  | React 18 + TypeScript, gebaut mit Vite            |
| Backend   | Cloudflare Worker unter `worker/`                 |
| Datenbank | Cloudflare D1 (SQLite)                            |

```bash
npm run dev        # Frontend; /api geht per Proxy an Wrangler auf Port 8787
npm run preview    # Wrangler mit Worker und lokaler D1
npm run typecheck  # prüft Frontend und Worker getrennt
npm run build
```

Voraussetzung ist **Node 22 oder neuer**: Wrangler verlangt >= 22, Vite >= 20.19.

`npm run typecheck` läuft über zwei getrennte Projekte: `tsconfig.json` für
`src/` mit DOM-Typen, `worker/tsconfig.json` für das Backend mit den
Workers-Typen. Beide zusammen in einem Projekt kollidieren bei `Request` und
`Response` – die Trennung bitte nicht zusammenführen.

## Backend-Routing

Statische Dateien liefert Cloudflare direkt aus `dist/` aus; nur `/api/*` geht
durch den Worker (`run_worker_first` in `wrangler.toml`). Eine dateibasierte
Weiterleitung wie bei Pages gibt es nicht: ein neuer Endpunkt braucht einen
Handler in `worker/routes/` **und** einen Eintrag in der `ROUTES`-Tabelle in
`worker/index.ts`. Fehlt der Eintrag, antwortet der Pfad mit 404.

## Konventionen

- **Sichtbare Texte und Kommentare auf Deutsch**, Bezeichner im Code auf
  Englisch (`function evaluate`, `const guesses`). So liest sich die
  Oberfläche natürlich, ohne dass der Code zum Mischmasch wird.
- Kommentare erklären das *Warum*, nicht das *Was*. Wenn eine Zeile nur
  wiederholt, was daneben steht, gehört sie weg.
- Kein CSS-Framework. Styling läuft über `src/styles.css` mit den dort oben
  definierten Variablen. Neue Farben werden dort ergänzt, nicht inline gesetzt.
- Touch-Ziele mindestens 44 px hoch. Eingabefelder mindestens 16 px Schriftgröße,
  sonst zoomt iOS beim Fokussieren hinein.
- Layouts benutzen `dvh` statt `vh` und berücksichtigen `env(safe-area-inset-*)`.

## Anmeldung und Profile

Es gibt **ein gemeinsames Passwort** für die ganze Seite (`SITE_PASSWORD`).
Nach dem Login setzt `worker/lib/auth.ts` ein signiertes HttpOnly-Cookie.

Name, Icon und Farbe eines Profils lassen sich nachträglich ändern (✎ in der
Profilauswahl, `PATCH /api/users`); die ID bleibt, an ihr hängen die Spielstände.
Die Tier-Icons haben je eine kleine Animation (`src/components/Avatar.tsx`,
Keyframes `.tier-*` in `styles.css`). Sie spielt beim Auswählen des Icons und
für Platz 1 der Bestenliste. Ein neues Tier-Icon braucht einen Eintrag in
`TIER_ANIMATION` und eigene Keyframes.

Die Profile dahinter sind **reine Namensschilder, kein Sicherheitsmerkmal**.
Wer die Seite offen hat, kann jedes Profil auswählen und dessen Spielstände
ändern. Das ist so gewollt. Also: keine Funktion bauen, die sich darauf
verlässt, dass ein Profil "dem richtigen Menschen gehört" – kein Passwortschutz
pro Profil, keine privaten Inhalte, keine Zugriffsprüfung anhand des Profils.

## Ein Spiel hinzufügen

1. Ordner `src/games/<name>/` mit einer Komponente, die `GameProps`
   (`user`, `onExit`) entgegennimmt.
2. Spiellogik in eine eigene Datei ohne React (siehe `wordle/logic.ts`), damit
   sie für sich prüfbar bleibt.
3. Spielstand über `useGameSave(user.id, '<spiel-id>', startwert)`. Der Hook
   verzögert das Schreiben und schreibt erst, nachdem er geladen hat – ein
   leerer Startzustand darf nie einen echten Stand überschreiben.
4. Eintrag in `src/games/registry.ts`. Launchpad und Routing lesen von dort;
   sonst muss nichts angefasst werden.
   Kann ein Stand, der offline auf zwei Geräten weitergespielt wurde, mehr
   verlieren als ein paar Züge (Serien, Statistik), braucht der Eintrag eine
   `merge`-Funktion – siehe Wörtchen.
5. Ein Regelblatt hinter dem ? in der Kopfzeile: `RegelnKnopf` und
   `Spielregeln` aus `src/components/Spielregeln.tsx`, der Inhalt als
   `Regeln`-Komponente im Spiel. Hört das Spiel auf die Tastatur, muss es
   Tastendrücke ignorieren, solange das Blatt offen ist.

Die Spiel-ID ist der Schlüssel in der Datenbank. Einmal veröffentlicht, wird
sie nicht mehr umbenannt.
`einstellungen` ist vergeben: Darunter liegen die Einstellungen eines Profils
(Farbschema und Favoriten), siehe `src/lib/useEinstellungen.ts`.

## Farbschema

Jedes Profil wählt auf dem Launchpad (☀️/🌙) zwischen dunkel und hell. Die Wahl
liegt in `saves` unter `einstellungen` und zusätzlich im `localStorage`, damit
die Seite beim Start nicht erst dunkel aufblitzt. Das Schema hängt als
`data-farbschema` an `<html>`; `styles.css` überschreibt dafür im Block
`:root[data-farbschema='hell']` nur Variablen. Die Spielfarben selbst (Würfel,
Klötzchen, Bereiche, Treffer) bleiben in beiden Schemata gleich.

Für neue Spiele heißt das: Seitengrund, Flächen und Text nur über `--bg`,
`--surface`, `--surface-2`, `--border`, `--text` und `--muted`. Braucht ein
Spiel einen Ton, der vom Seitengrund abhängt, bekommt er eine eigene Variable
mit einem Wert für jedes Schema – nie einen festen dunklen Hexwert.

## Favoriten

Jede Kachel im Launchpad hat oben rechts einen Stern (☆/★). Markierte Spiele
stehen oben unter „Favoriten“, hervorgehoben, in der Reihenfolge, in der sie
markiert wurden; ein zweiter Tipp nimmt sie wieder heraus. Die Liste
(`favoriten`, Spiel-IDs) liegt je Profil unter `einstellungen` und wie das
Farbschema zusätzlich im `localStorage`. Eine Änderung, die den Server nicht
erreicht, merkt sich der Hook als offen und schickt sie beim nächsten Laden nach.

## Datenbank

Schema steht in `schema.sql` und ist idempotent (`CREATE TABLE IF NOT EXISTS`).
Änderungen werden dort ergänzt und mit `npm run db:local` sowie `npm run db:remote`
eingespielt. Es gibt kein Migrationswerkzeug – Spalten also nur hinzufügen,
nicht umbenennen oder entfernen.

## Nicht ins Repo

`.dev.vars`, echte Passwörter, `SESSION_SECRET`. Secrets für die
veröffentlichte Seite gehören zu `wrangler secret put` – niemals unter
`[vars]` in die `wrangler.toml`, die liegt im Repo.

## Stand der Dinge

- Fertig: Login, Profile, Launchpad mit Favoriten, Spielstände, Wörtchen (deutsches Wordle)
  und Wortsalat (Buchstabenrad mit Kreuzworträtsel).
- Fertig, aber noch wenig gespielt: Clever 4Ever (Würfelspiel, Solo-Variante).
  Regeln, Blattdaten und die getroffenen Annahmen: `docs/clever-4ever.md`.
  Dazu Galgenmännchen (klassisches Hangman, elf Fehlversuche).
- Die Clever-Spiele teilen sich Rundenablauf und Oberflächenbausteine über
  `src/games/clever-shared/` (Würfel, Zugstand, Würfelbühne, Tisch, Füchse).
  Was ein Blatt besonders macht – Farben, Bereiche, Zielsuche –, bleibt im
  Ordner des Spiels. Ein weiteres Spiel der Reihe setzt dort an.
  Clever 4Ever färbt Blau und Pink anders als Clever hoch drei; das
  überschreibt `.clever3` in `styles.css`, die gemeinsamen Klassen bleiben.
- Neu und noch ungespielt:
  - Clever hoch drei – das dritte Spiel der Reihe, Solo-Variante, Spiel-ID
    `clever3`. Regeln, Blattdaten und Annahmen: `docs/clever-hoch-drei.md`.
  - Schnittpunkte – 4x4-Gitter aus Kategorien und Schreibweise-Eigenschaften,
    Lösungen tippt man selbst ein.
  - Wolkenkratzer – Höhen 1..n, Sichthinweise am Rand, 4x4 bis 6x6.
  - Bildgitter – Nonogramm, Bilder von Hand gezeichnet, 5x5 bis 10x10.
  - Brücken – Hashiwokakero, Inseln zu einem Netz verbinden, 7x7 und 9x9.
  - Kreuzchen – Mini-Kreuzworträtsel 5x5. Wörter und Hinweise stehen von Hand
    im Erzeugerskript; die Gitter sucht es sich daraus zusammen.
  - Klötzchen – Formen auf ein 8x8-Brett legen, volle Reihen und Spalten
    räumen (nach dem Vorbild von Block Blast). Jede Form wird nach einem
    festen Gewicht und ohne Blick aufs Brett gezogen – kleine Formen öfter,
    große seltener; die Gewichte stehen bei `GRUNDFORMEN` in `logic.ts`.
    `npm run check:blocks` zählt die Verteilung nach. Daran nichts
    "Hilfreiches" drehen, das aufs Brett schaut. Wer zwei Linien auf einmal
    räumt, bekommt ein Neu-Ziehen; drei Linien oder jede dritte Kombo-Stufe
    bringen eine Bombe (räumt 3x3).
  - Waudoku – nach dem Vorbild von Meowdoku, mit Hunden: je Zeile, Spalte
    und farbigem Bereich genau ein Hund, keine zwei berühren sich (auch nicht
    über Eck). Tippen setzt ein ✕, Wischen kreuzt mehrere Felder auf einmal
    (das Startfeld entscheidet, ob der Wisch setzt oder löscht; er beginnt erst
    außerhalb des Startfelds, damit Tipp und Doppeltipp unberührt bleiben).
    Ein Doppeltipp merkt einen Hund nur vor –
    gesetzt wird er erst mit dem Knopf unter dem Brett, weil man sich mit dem
    Daumen sonst zu leicht vertippt. Vormerken lassen sich mehrere Hunde als
    Gedankenstütze; der Knopf setzt alle zusammen, „Abbrechen“ verwirft alle.
    Die Vormerkungen sind reiner Oberflächenzustand, nicht im Spielstand.
    Vorgemerkte Hunde ziehen bewusst keine automatischen ✕: Damit ließ sich
    jede Annahme gratis ausprobieren und Schwer wurde zum Hinschauen – das
    nicht wieder einbauen.
    Tipps, die von einem gedachten Hund ausgehen (Annahme, „fegt leer“),
    zeigen ihn blass und gestrichelt auf dem Brett, Ketten nummeriert wie im
    Text (`gedachteHunde`, `GEDACHT_NR`). Felder, die ein Hund sperrt, zeigt das
    Spiel als blasses ✕; sie werden abgeleitet, nicht gespeichert. Drei Leckerlis;
    jeder Fehler und jeder Tipp kostet eins und ein Viertel der Punkte
    (100/200/400 je Schwierigkeit, aufsummiert für die Bestenliste). Erst ein
    Fehler ohne Leckerli beendet das Rätsel – dann, wie beim Aufgeben, ohne
    Punkte. Danach wählt man: Lösung auf einmal aufdecken oder Schritt für
    Schritt mit erklärten Schlüssen (`loesungsweg`, `lernSchritt`) – zum
    Dazulernen. Ein Tipp zeigt den
    nächsten einfachsten Schluss des Solvers mit Erklärung (`naechsterHinweis`,
    `hinweisText`). Alte Partien ohne `ende`-Feld mit null Leckerlis gelten als
    verloren – so war die Regel, als sie gespeichert wurden. Leicht, Mittel
    und Schwer merken sich je ihr eigenes Rätsel im Spielstand. Die Schwierigkeit ist der
    schwerste Kniff, den der Solver braucht (Stufen in `loese` in `logic.ts`):
    Leicht Stufe 2, Mittel Stufe 3, Schwer Stufe 4 (Annahme mit kurzer Kette).
    Rätsel nur mit Stufe 1 und Bereiche aus einem Feld gibt es nicht mehr –
    das war im Test zu leicht. Die Rätselnummern beginnen bei 101; 1 bis 90
    gehörten der ersten Auflage und werden nie wieder vergeben. Rätsel kommen
    in Auflagen (`AUFLAGEN` im Erzeuger): Was schon in `raetsel.json` steht,
    übernimmt der Erzeuger unverändert. Für mehr Rätsel eine neue Auflage mit
    eigenem Nummernblock und Startwert anhängen – sie landen im Spiel hinten
    an jeder Schwierigkeit (Auflagen 3 und 4 bringen nur Mittel, Nummern 281–720,
    Auflage 5 nur Schwer, Nummern 721–860; Mittel hat damit 500 Rätsel,
    Schwer 200, Leicht 60).
    Gespielte Rätsel stehen je Schwierigkeit unter `erledigt` im Spielstand;
    „Nächstes Rätsel“ nimmt das nächste ungespielte. Sind alle gespielt,
    zeigt das Spiel das an, statt von vorn zu beginnen. Alte Stände ohne
    `erledigt` gelten bis zum aktuellen Rätsel als gespielt (`erledigtVon`);
    wer Mittel schon gespielt hatte, hat dort die alten 60 Rätsel durch und
    macht mit Rätsel 61 weiter.
    Die Fußzeile unter dem Brett hat eine feste Höhe, damit Bestätigen-Knopf
    und Tipp das Brett nicht schrumpfen lassen.
    Der Erzeuger ist hier TypeScript und importiert den Solver direkt, statt
    ihn zu kopieren.
    Ein selbst gesetzter, richtiger Hund freut sich: Nach dem Plopp hüpft er
    zweimal und kläfft mit offenem Maul (`wau-maul` im Hundekopf, sonst zu).
    Eine Sprechblase „Wau!“ gab es kurz, sie ist wieder raus. Hunde vom Tipp
    kläffen nicht. Einen Ton
    gibt es bewusst nicht – ein erzeugtes Bellen klang im Test nicht gut.
    Ein Tutorial („Kniffe lernen“, Knopf im Regelblatt) erklärt die Kniffe
    Lektion für Lektion an kleinen Beispielbrettern (`kniffe.ts`,
    `Tutorial.tsx`). Von Hand stehen dort nur Bretter, Einleitungen und
    „Merke“; die Schlüsse und ihre Texte kommen vom Solver, und
    `check:waudoku` prüft, dass jede Lektion noch ihren Kniff zeigt. Wer den
    Solver ändert, sieht dort, ob ein Beispiel nicht mehr passt.

    Statt des Hundes lassen sich Katze, Kuh, Hahn oder Frosch setzen (runder
    Knopf neben den Punkten). Die Wahl liegt als `tier` im Spielstand, fehlt sie,
    ist es der Hund; am Rätsel ändert sie nichts, im Regelkern heißt jedes Tier
    `HUND`. Namen und Beugung stehen in `tiere.ts`, Zeichnungen in
    `tierbilder.tsx`. Texte, in denen das Tier vorkommt, werden mit `mitTier`
    gebaut (`{ein|eine} {Tier}`) – nie „Hund“ fest hineinschreiben;
    `check:waudoku` prüft das für Tipps und Tutorial. Statt zu kläffen miaut,
    muht, kräht oder quakt das Tier (Keyframes bei `.wau-hund-freut`), auch
    das ohne Ton.

  - Sudoku – klassisch 9×9, Spiel-ID `sudoku`. Leicht, Mittel und Schwer mit
    derselben Stufenwahl wie Waudoku (`src/components/StufenWahl.tsx`); auch
    Tippkasten (`TippBox`) und Rückfrage-Knopf (`src/lib/useRueckfrage.ts`)
    teilen sich beide. Jede Ziffer hat ihre Farbe (`--sdk-1` bis `--sdk-9`,
    mit eigenen Werten fürs helle Schema). Ein Druck auf ein leeres Feld öffnet
    ringsum ein Zahlenrad: antippen, oder halten und in Richtung der Ziffer
    wischen – gewählt wird nach der Richtung. Blass sind nur Ziffern, die
    schon alle neunmal auf dem Brett stehen (`fertigeZiffern`). Ziffern aus
    Zeile, Spalte oder Block abzublenden, machte das Spiel im Test zu leicht –
    das nicht wieder einbauen.
    Umschalter Zahl/Notiz; eine Zahl wird erst nach Bestätigung unter dem
    Brett eingetragen, Notizen sofort. Leben, Tipps, Punkte (100/200/400) und
    der Lernweg nach Aufgeben oder Verlieren laufen wie bei Waudoku. Eine
    falsche Zahl kostet ein Leben, wird nicht eingetragen und verrät nicht die
    richtige; sie gilt danach in dem Feld als gestrichen (`gestrichen` in der
    Partie, das Gedächtnis für Tipps und Fehler). Der Solver in `logic.ts`
    rechnet mit Kandidaten, Stufen: 1 Einzelne, 2 Block/Zeile, 3 Paare und
    Dreier, 4 X-Wing und Schwertfisch. Leicht ist Stufe 1, Mittel Stufe 2,
    Schwer Stufe 3 oder 4. Die Notizen des Spielers zählen für Tipps nicht als
    Wissen – nur eine fehlende richtige Ziffer darin wird zuerst korrigiert.
    Rätsel in Auflagen wie bei Waudoku, Nummern ab 1.
    Ein Tutorial wie bei Waudoku (`kniffe.ts`, `Tutorial.tsx`) zeigt jeden
    Kniff an einer echten Stellung; Notizen stehen dort nur, wo der Kniff sie
    braucht (bei Linien und Kreuz nur die Plätze der einen Ziffer).
    `check:sudoku` prüft die Lektionen. Den Rahmen – Übersicht, Seiten,
    Knöpfe – teilen sich beide über `src/components/Tutorial.tsx`.

  - Schachmatt – Matt-Rätsel, Spiel-ID `chess`. Matt in 1, 2 und 3 als
    Leicht, Mittel und Schwer. Die Stellungen kommen aus der Rätsel-Datenbank
    von Lichess (CC0), Einzelheiten in `docs/schachmatt.md`. Statt einer
    Engine gibt es in `logic.ts` einen vollständigen Zuggenerator (Perft-geprüft)
    und eine Matt-Suche, die bei so kurzen Matts einfach alles durchprobiert.
    Daraus kommt alles Weitere: Jeder Zug, der das Matt rechtzeitig erzwingt,
    zählt, nicht nur der von Lichess; ein falscher wird mit seiner Widerlegung
    erklärt (`fehlerErklaerung`), ein Matt mit Fluchtfeldern und Deckern
    (`mattErklaerung`); der Gegner spielt die zäheste Verteidigung. Züge,
    Schachgeber, Decker und Felder in den Erklärungen sind Verweise: Die
    Texte werden mit `⟦Text|Code⟧` gebaut und von `erklaerung` in `teile`
    zerlegt; ein Tipp darauf zeigt nur diesen Zug oder Schlag auf dem Brett,
    ein zweiter wieder die ganze Erklärung. Gezogen
    wird erst nach Bestätigung unter dem Brett. Leben, Punkte und Lernweg wie
    bei Sudoku; ein Tipp verrät erst die Figur, der zweite spielt den Zug.
    Derselbe Fehler kostet nur einmal (`falsch` in der Partie). Die Figuren
    sind eigene SVGs (`figuren.tsx`), keine Unicode-Zeichen.

  Die Logikspiele folgen demselben Muster: Der Erzeuger nimmt nur Rätsel
  auf, die ein Solver ohne Raten löst. Derselbe Solver steht im Regelkern des
  Spiels, und das Prüfskript schickt ihn über die fertigen Daten – so können
  Erzeuger und Spiel nicht auseinanderlaufen.
- Es gibt **kein Testframework**. Wird eins gebraucht, vorher kurz abstimmen.
  Einzelne Regelkerne werden stattdessen mit einem einfachen Prüfskript
  abgesichert, das Node direkt ausführt – siehe `npm run check:clever`,
  `npm run check:clever3`,
  `npm run check:intersections`, `npm run check:skyscrapers`,
  `npm run check:nonograms`, `npm run check:bridges`,
  `npm run check:crossword`, `npm run check:blocks`, `npm run check:waudoku`,
  `npm run check:sudoku` und `npm run check:chess`.
- Die JSON-Dateien unter `src/games/*/` sind erzeugt, nicht handgepflegt:
  `npm run words` für Wörtchen, `npm run words:puzzle` für die Level von
  Wortsalat, `npm run words:hangman` für die Rätselwörter des Galgenmännchens,
  `npm run words:intersections` für Wortlisten, Regeln und Rätsel der
  Schnittpunkte, `npm run puzzles:skyscrapers` für die Rätsel der Wolkenkratzer,
  `npm run puzzles:nonograms` für die Bilder des Bildgitters – die Zeichnungen
  selbst stehen im Skript – und `npm run puzzles:bridges` für die Inselkarten,
  `npm run puzzles:crossword` für die Kreuzwortgitter,
  `npm run puzzles:waudoku` für die Bereichsgitter von Waudoku,
  `npm run puzzles:sudoku` für die Sudoku-Rätsel,
  `npm run puzzles:chess` für die Schachrätsel (braucht für eine neue Auflage
  die Lichess-CSV, siehe `docs/schachmatt.md`).
  Nie direkt bearbeiten – Änderungen gehören ins jeweilige Skript unter
  `scripts/`. Das gilt genauso für die PNG-Icons unter `public/`:
  `npm run icons` zeichnet sie aus derselben Geometrie wie `icon.svg`.
- Die Seite lässt sich auf dem Handy als App auf den Homebildschirm legen.
  Dafür hängen `index.html`, `public/manifest.webmanifest` und die Icons
  zusammen – iOS nimmt für das Symbol nur das `apple-touch-icon` als PNG.
- **Offline-Modus**, Einzelheiten in `docs/offline.md`. Ein Service Worker
  (`public/sw.js`) lässt die App ohne Netz starten. Er ist bewusst schlicht
  gehalten, weil ein hängender Cache auf dem Handy schwer wieder loszuwerden
  ist: `index.html` immer zuerst aus dem Netz, nur `/assets/*` aus dem Cache,
  `/api` nie. Dazu gibt es einen Notausschalter. Spielstände liegen zuerst im
  `localStorage` und werden nachgeliefert (`src/lib/sync.ts`). Konflikte
  zwischen Geräten erkennt der Server über `baseUpdatedAt`; ohne `merge` in
  der Registry gewinnt der zuletzt gespielte Stand.
