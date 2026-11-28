/**
 * Prüft die erzeugten Rätsel von "Waudoku" gegen den Regelkern des Spiels.
 *
 *   npm run check:waudoku
 *
 * Der Erzeuger benutzt denselben Solver wie das Spiel. Was der Solver falsch
 * macht, würde der Erzeuger also gutgläubig übernehmen – darum zählt hier
 * zusätzlich eine stumpfe Suche die Lösungen nach, ohne einen einzigen Kniff.
 * Erst wenn beide auf genau die mitgelieferte Lösung kommen, gilt ein Rätsel.
 */
import {
  HUND,
  KREUZ,
  LEBEN,
  bereicheZusammenhaengend,
  blockiert,
  hundTippen,
  kreuzTippen,
  loese,
  loesungsFelder,
  nachbarn,
  neuePartie,
  partieLaden,
  status,
  tippen,
  zaehleLoesungen,
  type Daten,
  type Partie,
  type Raetsel,
} from '../src/games/waudoku/logic.ts';
import raetselJson from '../src/games/waudoku/raetsel.json' with { type: 'json' };

const DATEN = raetselJson as Daten;

let fehler = 0;

function pruefe(name: string, ist: unknown, soll: unknown) {
  const gleich = JSON.stringify(ist) === JSON.stringify(soll);
  if (!gleich) fehler++;
  console.log(
    `${gleich ? '  ok  ' : 'FEHLER'}  ${name}` +
      `${gleich ? '' : `  ist=${JSON.stringify(ist)} soll=${JSON.stringify(soll)}`}`,
  );
}

const ids = (liste: Raetsel[]) => liste.map((r) => r.id);

// ---------------------------------------------------------------- Aufbau

pruefe(
  'Die Nummern laufen lückenlos',
  ids(DATEN.raetsel),
  DATEN.raetsel.map((_, i) => i + 1),
);

pruefe(
  'Alle Rätsel haben passende Feldzahlen',
  ids(
    DATEN.raetsel.filter(
      (r) => r.n < 5 || r.n > 10 || r.bereiche.length !== r.n * r.n || r.loesung.length !== r.n,
    ),
  ),
  [],
);

pruefe(
  'Jedes Rätsel hat genau n Bereiche',
  ids(
    DATEN.raetsel.filter((r) => {
      const benutzt = new Set(r.bereiche);
      return benutzt.size !== r.n || r.bereiche.some((b) => b < 0 || b >= r.n);
    }),
  ),
  [],
);

pruefe(
  'Jeder Bereich hängt in sich zusammen',
  ids(DATEN.raetsel.filter((r) => !bereicheZusammenhaengend(r.n, r.bereiche))),
  [],
);

const STUFEN = ['leicht', 'mittel', 'schwer'];
pruefe(
  'Die Schwierigkeiten stehen in aufsteigender Reihenfolge',
  DATEN.raetsel.every(
    (r, i) =>
      i === 0 || STUFEN.indexOf(r.schwierigkeit) >= STUFEN.indexOf(DATEN.raetsel[i - 1].schwierigkeit),
  ),
  true,
);

// ---------------------------------------------------------------- Lösung

function regelwidrig(r: Raetsel): boolean {
  const felder = loesungsFelder(r);
  if (new Set(r.loesung).size !== r.n) return true;
  if (r.loesung.some((c) => c < 0 || c >= r.n)) return true;
  if (new Set(felder.map((f) => r.bereiche[f])).size !== r.n) return true;
  const hunde = new Set(felder);
  return felder.some((f) => nachbarn(f, r.n).some((x) => hunde.has(x)));
}

pruefe(
  'Die Lösung hält alle Regeln ein',
  ids(DATEN.raetsel.filter(regelwidrig)),
  [],
);

pruefe(
  'Die stumpfe Suche findet genau eine Lösung',
  ids(DATEN.raetsel.filter((r) => zaehleLoesungen(r.n, r.bereiche, 2) !== 1)),
  [],
);

const nichtLoesbar: number[] = [];
const andereLoesung: number[] = [];
const falscheStufe: number[] = [];
const STUFE_ZU = { leicht: 1, mittel: 2, schwer: 3 } as const;

for (const r of DATEN.raetsel) {
  const ergebnis = loese(r.n, r.bereiche);
  if (ergebnis.art !== 'geloest') {
    nichtLoesbar.push(r.id);
    continue;
  }
  if (ergebnis.hunde.join(',') !== loesungsFelder(r).join(',')) andereLoesung.push(r.id);
  if (ergebnis.stufe !== STUFE_ZU[r.schwierigkeit]) falscheStufe.push(r.id);
}

pruefe('Jedes Rätsel geht ohne Raten auf', nichtLoesbar, []);
pruefe('Es kommt die mitgelieferte Lösung heraus', andereLoesung, []);
pruefe('Die Schwierigkeit passt zum schwersten nötigen Kniff', falscheStufe, []);

// Die Gegenrichtung: Ein Rätsel einer Stufe darf mit den Kniffen darunter
// nicht aufgehen – sonst wäre es falsch einsortiert.
pruefe(
  'Mittlere und schwere Rätsel gehen mit weniger Kniffen nicht auf',
  ids(
    DATEN.raetsel.filter(
      (r) =>
        r.schwierigkeit !== 'leicht' &&
        loese(r.n, r.bereiche, (STUFE_ZU[r.schwierigkeit] - 1) as 1 | 2).art === 'geloest',
    ),
  ),
  [],
);

// Ein Gitter mit zwei Lösungen: Zwei Bereiche teilen sich die Felder so, dass
// der Solver nichts festmachen kann. Er muss "offen" melden, nicht raten.
{
  const n = 4;
  // Zwei senkrechte Hälften links und rechts, je zwei Bereiche – beide
  // Spiegelungen der Lösung 1,3,0,2 / 2,0,3,1 passen hinein.
  const bereiche = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
  pruefe('Die stumpfe Suche sieht beide Lösungen', zaehleLoesungen(n, bereiche, 5), 2);
  pruefe('Der Solver rät bei zwei Lösungen nicht', loese(n, bereiche).art, 'offen');
}

// ------------------------------------------------------- Spielen

const probe = DATEN.raetsel[0];
const richtig = loesungsFelder(probe);
const falsch = Array.from({ length: probe.n * probe.n }, (_, f) => f).filter(
  (f) => !richtig.includes(f),
);

let partie: Partie = neuePartie(probe);
pruefe('Eine neue Partie hat volle Leben', partie.leben, LEBEN);
pruefe('Eine neue Partie läuft', status(probe, partie), 'laeuft');

let zug = hundTippen(probe, partie, falsch[0]);
pruefe('Ein falscher Hund kostet ein Leben', zug.partie.leben, LEBEN - 1);
pruefe('Ein falscher Hund hinterlässt ein ✕', zug.partie.zellen[falsch[0]], KREUZ);
pruefe('Ein falscher Hund meldet einen Fehler', zug.ergebnis, 'fehler');

zug = hundTippen(probe, zug.partie, richtig[0]);
pruefe('Ein richtiger Hund bleibt sitzen', zug.partie.zellen[richtig[0]], HUND);
pruefe('Ein richtiger Hund kostet nichts', zug.partie.leben, LEBEN - 1);

const gesperrt = blockiert(probe, zug.partie.zellen);
pruefe(
  'Rund um einen Hund ist alles gesperrt',
  nachbarn(richtig[0], probe.n).every((f) => gesperrt[f]),
  true,
);
pruefe('Andere Lösungsfelder bleiben frei', richtig.slice(1).some((f) => gesperrt[f]), false);

zug = hundTippen(probe, zug.partie, richtig[0]);
pruefe('Nochmal tippen nimmt den Hund weg', zug.ergebnis, 'entfernt');

zug = kreuzTippen(probe, zug.partie, falsch[1]);
pruefe('Ein ✕ lässt sich setzen', zug.partie.zellen[falsch[1]], KREUZ);
zug = kreuzTippen(probe, zug.partie, falsch[1]);
pruefe('… und wieder wegnehmen', zug.ergebnis, 'geleert');

partie = zug.partie;
for (const f of richtig) partie = hundTippen(probe, partie, f).partie;
pruefe('Alle Hunde gesetzt heißt gewonnen', status(probe, partie), 'gewonnen');
pruefe(
  'Nach dem Sieg passiert beim Tippen nichts mehr',
  hundTippen(probe, partie, falsch[2]).ergebnis,
  'nichts',
);

partie = neuePartie(probe);
for (let i = 0; i < LEBEN; i++) partie = hundTippen(probe, partie, falsch[i]).partie;
pruefe('Ohne Leben ist die Partie verloren', status(probe, partie), 'verloren');

partie = tippen(probe, neuePartie(probe)).partie;
pruefe('Ein Tipp setzt den ersten fehlenden Hund', partie.zellen[richtig[0]], HUND);
pruefe('Mehr Tipps als erlaubt gibt es nicht', tippen(probe, partie).ergebnis, 'nichts');

// ------------------------------------------------------- Laden

pruefe('Kaputter Stand ergibt eine neue Partie', partieLaden(probe, { zellen: [1, 2] }), neuePartie(probe));
pruefe('Gar kein Stand ergibt eine neue Partie', partieLaden(probe, null), neuePartie(probe));

const geschummelt = neuePartie(probe);
geschummelt.zellen[falsch[0]] = HUND;
geschummelt.zellen[richtig[0]] = HUND;
const geladen = partieLaden(probe, { ...geschummelt, leben: 99 });
pruefe('Ein falscher Hund im Stand wird nicht übernommen', geladen.zellen[falsch[0]], 0);
pruefe('Ein richtiger Hund im Stand bleibt', geladen.zellen[richtig[0]], HUND);
pruefe('Leben werden auf das Erlaubte begrenzt', geladen.leben, LEBEN);

// ------------------------------------------------------------------ Fazit

const zaehlung = new Map<string, number>();
for (const r of DATEN.raetsel) {
  const schluessel = `${r.schwierigkeit} ${r.n}×${r.n}`;
  zaehlung.set(schluessel, (zaehlung.get(schluessel) ?? 0) + 1);
}
console.log(
  `\n${DATEN.raetsel.length} Rätsel geprüft: ` +
    [...zaehlung.entries()].map(([k, anzahl]) => `${anzahl}× ${k}`).join(', '),
);
console.log(fehler === 0 ? 'Alle Prüfungen bestanden.' : `${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
