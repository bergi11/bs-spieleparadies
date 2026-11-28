/**
 * Erzeugt die Rätsel für "Sudoku".
 *
 *   npm run puzzles:sudoku
 *
 * Der Weg zu einem Rätsel:
 *
 *   1. ein volles, gültiges Gitter würfeln – das ist die Lösung
 *   2. Ziffern paarweise herausnehmen, punktsymmetrisch zur Mitte, solange der
 *      Solver das Rätsel mit den Kniffen der Zielstufe noch ohne Raten löst
 *   3. nur behalten, wenn der schwerste nötige Kniff wirklich die Zielstufe ist
 *
 * Löst der Solver ein Rätsel ganz, ist die Lösung eindeutig – jeder Kniff
 * streicht nur, was sicher nicht geht. `npm run check:sudoku` zählt trotzdem
 * noch einmal stumpf nach.
 *
 * Wie bei Waudoku steht der Solver hier nicht als Kopie, sondern wird aus
 * `src/games/sudoku/logic.ts` importiert. Und wie dort kommen die Rätsel in
 * Auflagen: Eine Auflage, die schon in `raetsel.json` steht, wird übernommen
 * und nie neu gewürfelt, weil Spielstände sich die Rätselnummer merken. Für
 * mehr Rätsel kommt eine neue Auflage hinten an `AUFLAGEN`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import {
  FELDER,
  PARTNER,
  loese,
  zaehleLoesungen,
  type Daten,
  type Raetsel,
  type Schwierigkeit,
  type Stufe,
} from '../src/games/sudoku/logic.ts';

const OUT = new URL('../src/games/sudoku/raetsel.json', import.meta.url);

type Plan = {
  schwierigkeit: Schwierigkeit;
  /** Die Kniffe, die beim Herausnehmen erlaubt sind. */
  erlaubt: Stufe;
  /** Mindestens so schwer muss der schwerste nötige Kniff sein. */
  mindestens: Stufe;
  /** So viele Ziffern bleiben mindestens stehen. */
  minVorgabe: number;
  anzahl: number;
}[];

/**
 * Leicht kommt mit Einzelnen aus und lässt reichlich Ziffern stehen – das ist
 * das Sudoku für nebenbei. Mittel verlangt den Block-Zeilen-Kniff. Schwer
 * verlangt Paare und Dreier, gelegentlich einen X-Wing.
 */
const PLAN: Plan = [
  { schwierigkeit: 'leicht', erlaubt: 1, mindestens: 1, minVorgabe: 36, anzahl: 50 },
  { schwierigkeit: 'mittel', erlaubt: 2, mindestens: 2, minVorgabe: 28, anzahl: 50 },
  { schwierigkeit: 'schwer', erlaubt: 4, mindestens: 3, minVorgabe: 22, anzahl: 50 },
];

/** Jede Auflage hat einen eigenen Nummernblock und einen festen Startwert. */
const AUFLAGEN: { ersteId: number; seed: number; plan: Plan }[] = [
  { ersteId: 1, seed: 20261128, plan: PLAN },
];

/** Obergrenze an Versuchen je Schwierigkeit, damit das Skript nie hängt. */
const MAX_VERSUCHE = 20_000;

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

let rng = zufall(0);
const ganz = (bis: number) => Math.floor(rng() * bis);

function mische<T>(liste: T[]): T[] {
  const kopie = [...liste];
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = ganz(i + 1);
    [kopie[i], kopie[j]] = [kopie[j], kopie[i]];
  }
  return kopie;
}

/** Ein volles Gitter, Feld für Feld mit gemischten Ziffern aufgefüllt. */
function vollesGitter(): number[] {
  const werte = Array<number>(FELDER).fill(0);
  const fuellen = (feld: number): boolean => {
    if (feld === FELDER) return true;
    for (const z of mische([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
      if (PARTNER[feld].some((p) => werte[p] === z)) continue;
      werte[feld] = z;
      if (fuellen(feld + 1)) return true;
    }
    werte[feld] = 0;
    return false;
  };
  fuellen(0);
  return werte;
}

function raetselBauen(p: Plan[number]): { vorgabe: number[]; loesung: number[]; kniffe: number } | null {
  const loesung = vollesGitter();
  const vorgabe = [...loesung];
  let stehen = FELDER;

  // Paare aus Feld und Gegenfeld; die Mitte ist ihr eigenes Gegenfeld.
  const paare = mische(Array.from({ length: 41 }, (_, f) => f));
  for (const feld of paare) {
    const gegen = FELDER - 1 - feld;
    const weg = feld === gegen ? 1 : 2;
    if (stehen - weg < p.minVorgabe) continue;
    const merken = [vorgabe[feld], vorgabe[gegen]];
    vorgabe[feld] = 0;
    vorgabe[gegen] = 0;
    if (loese(vorgabe, p.erlaubt).art === 'geloest') stehen -= weg;
    else [vorgabe[feld], vorgabe[gegen]] = merken;
  }

  const ergebnis = loese(vorgabe, p.erlaubt);
  if (ergebnis.art !== 'geloest' || ergebnis.stufe < p.mindestens) return null;
  return { vorgabe, loesung, kniffe: ergebnis.kniffe };
}

const text = (werte: number[]) => werte.join('');

function auflageBauen(plan: Plan, gesehen: Set<string>): Omit<Raetsel, 'id'>[] {
  const fertige: Omit<Raetsel, 'id'>[] = [];

  for (const p of plan) {
    const block: { vorgabe: string; loesung: string; kniffe: number; stehen: number }[] = [];
    let versuche = 0;
    while (block.length < p.anzahl && versuche < MAX_VERSUCHE) {
      versuche++;
      const gebaut = raetselBauen(p);
      if (!gebaut) continue;
      const vorgabe = text(gebaut.vorgabe);
      if (gesehen.has(vorgabe)) continue;
      // Die Gegenprobe gleich hier: Ein Solverfehler soll nicht erst im
      // Prüfskript auffallen.
      if (zaehleLoesungen(gebaut.vorgabe, 2) !== 1) {
        throw new Error(`Solver meldet gelöst, aber es gibt mehrere Lösungen: ${vorgabe}`);
      }
      gesehen.add(vorgabe);
      block.push({
        vorgabe,
        loesung: text(gebaut.loesung),
        kniffe: gebaut.kniffe,
        stehen: gebaut.vorgabe.filter(Boolean).length,
      });
    }
    if (block.length < p.anzahl) {
      console.warn(`Nur ${block.length} von ${p.anzahl} Rätseln (${p.schwierigkeit}).`);
    }

    // Innerhalb der Stufe sanft beginnen: viele Vorgaben und wenige Kniffe zuerst.
    block.sort((a, b) => b.stehen - a.stehen || a.kniffe - b.kniffe);
    fertige.push(
      ...block.map(({ vorgabe, loesung }) => ({ schwierigkeit: p.schwierigkeit, vorgabe, loesung })),
    );

    const schnitt = (wert: (e: (typeof block)[number]) => number) =>
      block.length ? (block.reduce((a, e) => a + wert(e), 0) / block.length).toFixed(1) : '–';
    console.log(
      `  ${p.schwierigkeit.padEnd(6)}: ${block.length} Rätsel aus ${versuche} Versuchen, ` +
        `im Schnitt ${schnitt((e) => e.stehen)} Vorgaben, ${schnitt((e) => e.kniffe)} Kniffe ab Stufe 2`,
    );
  }
  return fertige;
}

const bisher: Raetsel[] = await readFile(OUT, 'utf8').then(
  (inhalt) => (JSON.parse(inhalt) as Daten).raetsel,
  () => [],
);
const bisherNachId = new Map(bisher.map((r) => [r.id, r]));
const gesehen = new Set(bisher.map((r) => r.vorgabe));
const raetsel: Raetsel[] = [];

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
  rng = zufall(seed);
  const neu = auflageBauen(plan, gesehen);
  if (neu.length !== anzahl) {
    throw new Error(`Auflage ${nr + 1}: nur ${neu.length} von ${anzahl} Rätseln gefunden.`);
  }
  raetsel.push(...neu.map((eintrag, i) => ({ id: ersteId + i, ...eintrag })));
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
