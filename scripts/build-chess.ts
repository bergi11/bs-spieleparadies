/**
 * Erzeugt die Rätsel für "Schachmatt" aus der Rätsel-Datenbank von Lichess.
 *
 *   npm run puzzles:chess -- pfad/zu/lichess_db_puzzle.csv
 *
 * Die Datenbank steht unter CC0 auf https://database.lichess.org/#puzzles
 * (rund 300 MB als .csv.zst). Sie liegt nicht im Repo; entpackt wird sie
 * vorher mit `zstd -d`. Ohne Pfad übernimmt das Skript nur die Auflagen, die
 * schon in `raetsel.json` stehen – die CSV braucht man erst für eine neue.
 *
 * Bei Lichess steht in jeder Zeile die Stellung *vor* dem letzten Zug des
 * Gegners; der erste Zug der Lösung ist seiner. Das Skript spielt ihn vorab,
 * damit das Spiel gleich mit dem Spieler am Zug beginnt.
 *
 * Aufgenommen wird nur, was die Matt-Suche aus `src/games/chess/logic.ts`
 * selbst als Matt in genau N bestätigt – die Themen-Tags von Lichess allein
 * reichen nicht. Wie bei Sudoku kommen die Rätsel in Auflagen: Eine Auflage,
 * die schon in `raetsel.json` steht, wird nie neu gezogen, weil Spielstände
 * sich die Rätselnummer merken und die Datenbank sich monatlich ändert.
 */
import { createReadStream } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import {
  MATT_IN,
  fenLesen,
  fenSchreiben,
  raetselPruefen,
  uci,
  zugAus,
  ziehen,
  type Daten,
  type Raetsel,
  type Schwierigkeit,
} from '../src/games/chess/logic.ts';

const OUT = new URL('../src/games/chess/raetsel.json', import.meta.url);

type Plan = {
  schwierigkeit: Schwierigkeit;
  /** Wertungsband bei Lichess. */
  von: number;
  bis: number;
  anzahl: number;
}[];

/**
 * Nur gut erprobte Rätsel: oft gespielt, beliebt und mit sicherer Wertung.
 * Ein Rätsel, das viele unfair finden, hat bei Lichess eine niedrige
 * Beliebtheit – genau die sollen hier nicht landen.
 */
const FILTER = { beliebtheit: 90, gespielt: 1000, abweichung: 80 };

const PLAN: Plan = [
  { schwierigkeit: 'leicht', von: 600, bis: 1600, anzahl: 150 },
  { schwierigkeit: 'mittel', von: 900, bis: 1800, anzahl: 150 },
  { schwierigkeit: 'schwer', von: 1100, bis: 2000, anzahl: 150 },
];

/** Jede Auflage hat einen eigenen Nummernblock und einen festen Startwert. */
const AUFLAGEN: { ersteId: number; seed: number; plan: Plan }[] = [
  { ersteId: 1, seed: 20261128, plan: PLAN },
];

/** Kleiner, wiederholbarer Zufallsgenerator (mulberry32). */
function zufall(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Zeile {
  id: string;
  fen: string;
  zuege: string[];
  wertung: number;
  themen: string[];
}

/** Liest die Kandidaten aller Pläne in einem Durchgang durch die große Datei. */
async function kandidatenLesen(pfad: string, plaene: Plan[]): Promise<Map<Schwierigkeit, Zeile[]>> {
  const gesucht = new Map<string, Schwierigkeit>(
    (['leicht', 'mittel', 'schwer'] as const).map((s) => [`mateIn${MATT_IN[s]}`, s]),
  );
  const baender = plaene.flat();
  const ergebnis = new Map<Schwierigkeit, Zeile[]>();
  const zeilen = createInterface({ input: createReadStream(pfad, 'utf8'), crlfDelay: Infinity });
  let kopf: string[] | null = null;
  for await (const zeile of zeilen) {
    const felder = zeile.split(',');
    if (!kopf) {
      kopf = felder;
      continue;
    }
    const wert = (name: string) => felder[kopf!.indexOf(name)];
    const themen = wert('Themes').split(' ');
    const schwierigkeit = themen.map((t) => gesucht.get(t)).find(Boolean);
    if (!schwierigkeit) continue;
    if (Number(wert('Popularity')) < FILTER.beliebtheit) continue;
    if (Number(wert('NbPlays')) < FILTER.gespielt) continue;
    if (Number(wert('RatingDeviation')) > FILTER.abweichung) continue;
    const wertung = Number(wert('Rating'));
    if (!baender.some((b) => b.schwierigkeit === schwierigkeit && wertung >= b.von && wertung <= b.bis)) continue;
    const liste = ergebnis.get(schwierigkeit) ?? [];
    liste.push({ id: wert('PuzzleId'), fen: wert('FEN'), zuege: wert('Moves').split(' '), wertung, themen });
    ergebnis.set(schwierigkeit, liste);
  }
  if (!kopf) throw new Error(`${pfad} ist leer.`);
  return ergebnis;
}

/** Macht aus einer Lichess-Zeile ein Rätsel mit dem Spieler am Zug – oder `null`. */
function umwandeln(zeile: Zeile, schwierigkeit: Schwierigkeit): Omit<Raetsel, 'id'> | null {
  const vorher = fenLesen(zeile.fen);
  const erster = zugAus(vorher, zeile.zuege[0]);
  if (!erster) return null;
  const start = ziehen(vorher, erster);
  const raetsel: Omit<Raetsel, 'id'> = {
    schwierigkeit,
    fen: fenSchreiben(start),
    zuletzt: uci(erster),
    loesung: zeile.zuege.slice(1),
    lichess: zeile.id,
    wertung: zeile.wertung,
  };
  return raetselPruefen({ id: 0, ...raetsel }) === null ? raetsel : null;
}

function mische<T>(liste: T[], rng: () => number): T[] {
  const kopie = [...liste];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

const bisher: Raetsel[] = await readFile(OUT, 'utf8').then(
  (inhalt) => (JSON.parse(inhalt) as Daten).raetsel,
  () => [],
);
const bisherNachId = new Map(bisher.map((r) => [r.id, r]));
const gesehen = new Set(bisher.map((r) => r.lichess));
const raetsel: Raetsel[] = [];

const fehlend = AUFLAGEN.filter(({ ersteId, plan }) => {
  const anzahl = plan.reduce((summe, p) => summe + p.anzahl, 0);
  return Array.from({ length: anzahl }, (_, i) => bisherNachId.get(ersteId + i)).some((r) => !r);
});
const pfad = process.argv[2];
if (fehlend.length && !pfad) {
  throw new Error(
    'Für eine neue Auflage braucht das Skript die entpackte Lichess-CSV: ' +
      'npm run puzzles:chess -- pfad/zu/lichess_db_puzzle.csv',
  );
}
const kandidaten = fehlend.length ? await kandidatenLesen(pfad!, fehlend.map((a) => a.plan)) : new Map();

for (const [nr, { ersteId, seed, plan }] of AUFLAGEN.entries()) {
  const anzahl = plan.reduce((summe, p) => summe + p.anzahl, 0);
  const vorhanden = Array.from({ length: anzahl }, (_, i) => bisherNachId.get(ersteId + i));

  if (vorhanden.every((r) => r !== undefined)) {
    console.log(`Auflage ${nr + 1}: ${anzahl} Rätsel übernommen (${ersteId}–${ersteId + anzahl - 1})`);
    raetsel.push(...(vorhanden as Raetsel[]));
    continue;
  }
  if (vorhanden.some((r) => r !== undefined)) {
    throw new Error(
      `Auflage ${nr + 1} steht nur teilweise in raetsel.json – ` +
        `bestehende Auflagen nicht ändern, sondern eine neue anhängen.`,
    );
  }

  console.log(`Auflage ${nr + 1}: wird erzeugt`);
  const rng = zufall(seed);
  let id = ersteId;
  for (const p of plan) {
    const pool = (kandidaten.get(p.schwierigkeit) ?? [])
      .filter((z: Zeile) => z.wertung >= p.von && z.wertung <= p.bis && !gesehen.has(z.id))
      // Feste Reihenfolge vor dem Mischen, damit derselbe Startwert dasselbe zieht.
      .sort((a: Zeile, b: Zeile) => (a.id < b.id ? -1 : 1));
    const block: Omit<Raetsel, 'id'>[] = [];
    let verworfen = 0;
    for (const zeile of mische(pool, rng)) {
      if (block.length === p.anzahl) break;
      const neu = umwandeln(zeile, p.schwierigkeit);
      if (!neu) {
        verworfen++;
        continue;
      }
      gesehen.add(zeile.id);
      block.push(neu);
    }
    if (block.length < p.anzahl) {
      throw new Error(`Auflage ${nr + 1}: nur ${block.length} von ${p.anzahl} Rätseln (${p.schwierigkeit}).`);
    }
    // Innerhalb der Stufe sanft beginnen: nach Wertung bei Lichess.
    block.sort((a, b) => a.wertung - b.wertung);
    raetsel.push(...block.map((r) => ({ id: id++, ...r })));
    console.log(
      `  ${p.schwierigkeit.padEnd(6)}: ${block.length} Rätsel aus ${pool.length} Kandidaten, ` +
        `${verworfen} verworfen, Wertung ${block[0].wertung}–${block[block.length - 1].wertung}`,
    );
  }
}

const verwaist = bisher.filter((r) => !raetsel.some((x) => x.id === r.id));
if (verwaist.length) {
  throw new Error(`Rätsel ohne Auflage in raetsel.json: ${verwaist.map((r) => r.id).join(', ')}`);
}

const STUFEN: Schwierigkeit[] = ['leicht', 'mittel', 'schwer'];
raetsel.sort(
  (a, b) => STUFEN.indexOf(a.schwierigkeit) - STUFEN.indexOf(b.schwierigkeit) || a.id - b.id,
);

await writeFile(OUT, `${JSON.stringify({ raetsel })}\n`, 'utf8');
console.log(`${raetsel.length} Rätsel geschrieben nach ${OUT.pathname}`);
