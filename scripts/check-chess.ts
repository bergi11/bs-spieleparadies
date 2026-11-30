/**
 * Prüft den Regelkern von "Schachmatt" und die erzeugten Rätsel.
 *
 *   npm run check:chess
 *
 * Der Zuggenerator wird gegen bekannte Perft-Zählungen geprüft – Stellungen,
 * in denen Rochade, en passant und Umwandlung gern schiefgehen. Danach läuft
 * die Matt-Suche über jedes Rätsel, und jeder falsche erste Zug muss sich
 * erklären lassen, ohne dass das auf dem Handy zu lange dauert.
 */
import {
  LEBEN,
  MATT_IN,
  PUNKTE,
  aufgeben,
  besterZug,
  fehlerErklaerung,
  fenLesen,
  fenSchreiben,
  lernSchritt,
  lernwegFertig,
  lernwegStarten,
  mattErklaerung,
  neuePartie,
  partieLaden,
  punkte,
  raetselPruefen,
  san,
  startVon,
  status,
  stellungVon,
  tippKaufen,
  uci,
  zugAus,
  zugVersuchen,
  zuege,
  ziehen,
  zwingtMatt,
  type Daten,
  type Erklaerung,
  type Partie,
  type Raetsel,
  type Stellung,
} from '../src/games/chess/logic.ts';
import raetselJson from '../src/games/chess/raetsel.json' with { type: 'json' };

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

// ---------------------------------------------------------------- Zuggenerator

function perft(st: Stellung, tiefe: number): number {
  if (tiefe === 0) return 1;
  let n = 0;
  for (const z of zuege(st)) n += perft(ziehen(st, z), tiefe - 1);
  return n;
}

const PERFT: [string, string, number[]][] = [
  ['Grundstellung', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
  ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['Endspiel mit en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['Umwandlungen', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['Rochade nach Schach', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
for (const [name, fen, soll] of PERFT) {
  pruefe(`Perft ${name}`, soll.map((_, i) => perft(fenLesen(fen), i + 1)), soll);
}

pruefe(
  'FEN hin und zurück',
  fenSchreiben(fenLesen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b Kq e3 0 1')),
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b Kq e3',
);

// ---------------------------------------------------------------- Notation

function sanVon(fen: string, text: string): string {
  const st = fenLesen(fen);
  const z = zugAus(st, text);
  return z ? san(st, z) : `(${text} nicht legal)`;
}

pruefe('Bauernzug', sanVon('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 'e2e4'), 'e4');
pruefe('Springer', sanVon('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 'g1f3'), 'Sf3');
pruefe('kurze Rochade', sanVon('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -', 'e1g1'), 'O-O');
pruefe('lange Rochade', sanVon('r3k2r/8/8/8/8/8/8/R3K2R b KQkq -', 'e8c8'), 'O-O-O');
pruefe('Mehrdeutig nach Linie', sanVon('6k1/8/8/8/8/8/8/R4RK1 w - -', 'a1d1'), 'Tad1');
pruefe('Mehrdeutig nach Reihe', sanVon('6k1/R7/8/8/8/8/8/R5K1 w - -', 'a1a4'), 'T1a4');
pruefe('Umwandlung mit Schach', sanVon('6k1/P7/8/8/8/8/8/6K1 w - -', 'a7a8q'), 'a8=D+');
pruefe('Grundreihenmatt', sanVon('6k1/5ppp/8/8/8/8/8/R5K1 w - -', 'a1a8'), 'Ta8#');
pruefe('Bauer schlägt en passant', sanVon('4k3/8/8/3pP3/8/8/8/4K3 w - d6', 'e5d6'), 'exd6');

// ---------------------------------------------------------------- Erklärungen

pruefe(
  'Matt erklärt: Grundreihe',
  mattErklaerung(fenLesen('R5k1/5ppp/8/8/8/8/8/6K1 b - -')),
  'Der Turm auf a8 gibt Schach. Der Turm deckt dabei auch f8 und h8. f7, g7 und h7 sind von eigenen Figuren zugestellt. Den Turm kann niemand schlagen. Und dazwischenziehen geht auch nicht.',
);
pruefe(
  'Matt erklärt: gedeckte Dame',
  mattErklaerung(fenLesen('6k1/5pQp/6pB/8/8/8/8/6K1 b - -')),
  'Die Dame auf g7 gibt Schach. Die Dame deckt dabei auch f8 und h8. f7 und h7 sind von eigenen Figuren zugestellt. Schlagen darf der König die Dame nicht – der Läufer auf h6 deckt.',
);
{
  const st = fenLesen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - -');
  const z = zugAus(st, 'a1a7')!;
  const text = fehlerErklaerung(st, z, 1).text;
  pruefe('Fehler: kein Schach', text.startsWith('Ta7 gibt kein Schach'), true);
}
{
  const st = fenLesen('6k1/6pp/8/8/8/8/5PPP/R5K1 w - -');
  const z = zugAus(st, 'a1a8')!;
  pruefe('Fehler: König entkommt', fehlerErklaerung(st, z, 1).text, 'Ta8+ ist Schach, aber kein Matt: der König entkommt nach f7.');
}
{
  const st = fenLesen('7k/5Q2/8/8/8/8/8/6K1 w - -');
  const z = zugAus(st, 'f7f8')!;
  pruefe('Fehler: Patt erkannt', fehlerErklaerung(st, z, 1).text.includes('wäre Patt'), false);
  const patt = zugAus(st, 'f7g6')!;
  pruefe('Fehler: Patt', fehlerErklaerung(st, patt, 1).text.startsWith('Dg6 wäre Patt'), true);
}

// ---------------------------------------------------------------- Rätseldaten

const ids = DATEN.raetsel.map((r) => r.id);
pruefe('IDs eindeutig', new Set(ids).size, ids.length);
pruefe('IDs lückenlos ab 1', ids.slice().sort((a, b) => a - b).every((id, i) => id === i + 1), true);
pruefe('Lichess-Kennungen eindeutig', new Set(DATEN.raetsel.map((r) => r.lichess)).size, ids.length);
for (const s of ['leicht', 'mittel', 'schwer'] as const) {
  pruefe(`Rätsel auf ${s}`, DATEN.raetsel.filter((r) => r.schwierigkeit === s).length >= 50, true);
}

let kaputt = 0;
let langsam = 0;
let schlimmste = { ms: 0, id: 0 };
const leer = new Set<string>();
for (const r of DATEN.raetsel) {
  const grund = raetselPruefen(r);
  if (grund) {
    kaputt++;
    console.log(`FEHLER  Rätsel ${r.id} (${r.lichess}): ${grund}`);
    continue;
  }
  // Jeden ersten Zug bewerten und erklären, wie es das Spiel beim Ziehen tut.
  const start = startVon(r);
  const n = MATT_IN[r.schwierigkeit];
  const t = performance.now();
  for (const z of zuege(start)) {
    const gut = zwingtMatt(ziehen(start, z), n - 1);
    const text = gut ? '' : fehlerErklaerung(start, z, n).text;
    if (!gut && (!text || /undefined|NaN/.test(text))) leer.add(`${r.id}:${uci(z)}`);
  }
  const ms = performance.now() - t;
  if (ms > schlimmste.ms) schlimmste = { ms, id: r.id };
  if (ms > 2000) langsam++;
}
pruefe('Alle Rätsel sind Matt in genau N und passen zur Lösung', kaputt, 0);
pruefe('Jeder falsche erste Zug hat eine Erklärung', [...leer], []);
pruefe('Kein Rätsel braucht für alle ersten Züge über 2 s', langsam, 0);
console.log(`        langsamstes Rätsel: ${schlimmste.id} mit ${Math.round(schlimmste.ms)} ms für alle ersten Züge`);

// ---------------------------------------------------------------- Verweise

/** Ein Verweis muss auf echte Felder zeigen und der Text ohne Klammern bleiben. */
function verweisFehler(e: Erklaerung): string | null {
  if (e.teile.map((t) => t.text).join('') !== e.text) return 'Teile ergeben nicht den Text';
  if (/[⟦⟧]/.test(e.text)) return 'Klammern im Text';
  for (const t of e.teile) {
    if (!t.zeigt) continue;
    if (!t.text) return 'leerer Verweis';
    if (!t.zeigt.pfeile.length && !t.zeigt.felder.length) return `Verweis „${t.text}“ zeigt nichts`;
    const felder = [...t.zeigt.felder, ...t.zeigt.pfeile.flatMap((p) => [p.von, p.nach])];
    if (felder.some((f) => !Number.isInteger(f) || f < 0 || f > 63)) return `Verweis „${t.text}“ zeigt ins Leere`;
  }
  return null;
}

const verweisProbleme: string[] = [];
let verweise = 0;
for (const r of DATEN.raetsel) {
  const start = startVon(r);
  const n = MATT_IN[r.schwierigkeit];
  const erklaerungen: Erklaerung[] = zuege(start)
    .filter((z) => !zwingtMatt(ziehen(start, z), n - 1))
    .slice(0, 3)
    .map((z) => fehlerErklaerung(start, z, n));
  let p = neuePartie();
  const tipp = tippKaufen(r, p);
  if (tipp) erklaerungen.push(tipp.erklaerung);
  for (let i = 0; i < r.loesung.length; i += 2) {
    const v = zugVersuchen(r, p, r.loesung[i]);
    if (v.erklaerung) erklaerungen.push(v.erklaerung);
    p = v.partie;
  }
  for (const e of erklaerungen) {
    verweise += e.teile.filter((t) => t.zeigt).length;
    const grund = verweisFehler(e);
    if (grund) verweisProbleme.push(`${r.id}: ${grund}`);
  }
}
pruefe('Verweise in allen Erklärungen gültig', verweisProbleme.slice(0, 5), []);
console.log(`        ${verweise} Verweise geprüft`);
{
  const st = fenLesen('6k1/5p1p/6pB/8/8/8/8/6KQ w - -');
  const z = zugAus(st, 'h1h2')!;
  const verweisTexte = fehlerErklaerung(st, z, 1)
    .teile.filter((t) => t.zeigt)
    .map((t) => t.text);
  pruefe('Der falsche Zug ist ein Verweis', verweisTexte, ['Dh2']);
  const matt = zugVersuchen(
    { id: 0, schwierigkeit: 'leicht', fen: '6k1/5p1p/6pB/8/8/8/8/6KQ w - -', zuletzt: 'g2g1', loesung: ['h1a8'], lichess: '', wertung: 0 },
    neuePartie(),
    'h1a8',
  ).erklaerung!;
  pruefe(
    'Matt: Schachgeber, Decker und Felder sind Verweise',
    matt.teile.filter((t) => t.zeigt).map((t) => t.text),
    ['Da8#', 'Die Dame auf a8', 'f8', 'h8', 'g7', 'f7', 'h7'],
  );
}

// ---------------------------------------------------------------- Partie

const spielen = (r: Raetsel, p: Partie, text: string) => zugVersuchen(r, p, text).partie;

for (const r of DATEN.raetsel.filter((_, i) => i % 15 === 0)) {
  let p = neuePartie();
  for (let i = 0; i < r.loesung.length; i += 2) p = spielen(r, p, r.loesung[i]);
  if (status(r, p) !== 'gewonnen' || punkte(r, p) !== PUNKTE[r.schwierigkeit]) {
    fehler++;
    console.log(`FEHLER  Rätsel ${r.id}: Lösung von Lichess gewinnt nicht (${p.zuege.join(' ')})`);
  }
}
console.log('  ok    Lösung von Lichess gewinnt jedes geprüfte Rätsel');

{
  const r = DATEN.raetsel.find((x) => x.schwierigkeit === 'mittel')!;
  const start = startVon(r);
  const falsch = zuege(start).find((z) => !zwingtMatt(ziehen(start, z), 1))!;
  let p = neuePartie();
  const v = zugVersuchen(r, p, uci(falsch));
  pruefe('Falscher Zug kostet ein Leben', [v.ergebnis, v.partie.leben, v.partie.zuege.length], ['fehler', LEBEN - 1, 0]);
  const nochmal = zugVersuchen(r, v.partie, uci(falsch));
  pruefe('Derselbe Fehler kostet nicht noch einmal', [nochmal.ergebnis, nochmal.partie.leben], ['bekannt', LEBEN - 1]);

  p = { ...neuePartie(), leben: 0 };
  pruefe('Fehler ohne Leben beendet das Rätsel', status(r, zugVersuchen(r, p, uci(falsch)).partie), 'verloren');

  p = neuePartie();
  const t1 = tippKaufen(r, p)!;
  pruefe('Erster Tipp verrät die Figur', [t1.gespielt, t1.partie.leben, t1.erklaerung.felder], [false, LEBEN - 1, [besterZug(r, p)!.von]]);
  const t2 = tippKaufen(r, t1.partie)!;
  pruefe('Zweiter Tipp spielt den Zug', [t2.gespielt, t2.partie.zuege.length, t2.partie.leben], [true, 2, LEBEN - 2]);

  const weg = lernwegStarten(aufgeben(r, neuePartie()));
  let schritt = weg;
  for (let i = 0; i < 5 && !lernwegFertig(r, schritt); i++) schritt = lernSchritt(r, schritt)!.partie;
  pruefe('Lernweg endet im Matt, ohne Punkte', [lernwegFertig(r, schritt), punkte(r, schritt)], [true, 0]);

  const geladen = partieLaden(r, { ...t2.partie, zuege: [...t2.partie.zuege, 'a1a1'] });
  pruefe('Kaputter Zug im Spielstand wird abgeschnitten', geladen.zuege, t2.partie.zuege);
  pruefe('Unsinn lädt als neue Partie', partieLaden(r, 'quatsch'), neuePartie());
  const fremd = partieLaden(r, { zuege: [uci(falsch), 'e7e5'] });
  pruefe('Falscher Zug im Spielstand zählt nicht', fremd.zuege, []);
  pruefe('Stellung nach geladenem Stand', fenSchreiben(stellungVon(r, geladen)), fenSchreiben(stellungVon(r, t2.partie)));
}

if (fehler) {
  console.log(`\n${fehler} Fehler.`);
  process.exit(1);
}
console.log('\nAlles in Ordnung.');
