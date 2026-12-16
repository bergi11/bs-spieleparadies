/**
 * Erzeugt die Rätsel für "Waudoku".
 *
 *   npm run puzzles:waudoku
 *
 * Der Weg zu einem Rätsel:
 *
 *   1. n Hunde so verteilen, dass jede Zeile und Spalte genau einen hat und
 *      sich keine zwei berühren – das ist die Lösung
 *   2. von jedem Hund aus einen Bereich wachsen lassen, bis das Gitter voll ist
 *   3. den Solver aus dem Spiel darauf ansetzen: Löst er es ohne Raten, ist die
 *      Lösung eindeutig, und der schwerste Kniff, den er brauchte, bestimmt die
 *      Schwierigkeit
 *
 * Anders als bei den älteren Rätselskripten steht der Solver hier nicht als
 * Kopie drin, sondern wird aus `src/games/waudoku/logic.ts` importiert. Darum
 * ist das Skript TypeScript und läuft wie die Prüfskripte über rolldown. So
 * gibt es nur eine Fassung der Regeln, die auseinanderlaufen könnte – keine.
 *
 * Die Rätsel kommen in Auflagen. Eine Auflage, die schon in `raetsel.json`
 * steht, wird von dort übernommen und nie neu gewürfelt: Spielstände merken
 * sich die Rätselnummer, und ein verbesserter Solver oder Erzeuger würde unter
 * derselben Nummer sonst ein anderes Gitter liefern. Für mehr Rätsel kommt
 * also eine neue Auflage hinten an `AUFLAGEN` – bestehende bleiben, wie sie sind.
 */
import { readFile, writeFile } from 'node:fs/promises';
import {
  loese,
  zaehleLoesungen,
  type Daten,
  type Raetsel,
  type Schwierigkeit,
  type Stufe,
} from '../src/games/waudoku/logic.ts';

const OUT = new URL('../src/games/waudoku/raetsel.json', import.meta.url);

type Plan = {
  schwierigkeit: Schwierigkeit;
  stufe: Stufe;
  groessen: number[];
  anzahl: number;
  minBereich: number;
  /** Ersetzt `MAX_VERSUCHE`, wo passende Gitter selten sind (Schwer in 10×10). */
  maxVersuche?: number;
}[];

/**
 * Was je Schwierigkeit gebaut wird. `stufe` ist der schwerste Kniff, den das
 * Rätsel verlangen muss – nicht nur erlauben (Stufen bei `loese` in
 * `logic.ts`). Rätsel, die allein mit "nur noch ein Feld frei" aufgehen, gibt
 * es nicht mehr: Im Test waren sie zu leicht. Leicht beginnt darum bei Stufe 2,
 * Schwer verlangt eine Annahme mit kurzer Kette.
 *
 * `minBereich` ist die kleinste erlaubte Bereichsgröße. Bereiche aus einem
 * einzigen Feld verraten ihren Hund sofort – genau das wirkte zu einfach.
 *
 * Innerhalb einer Auflage und Schwierigkeit kommen erst die kleinen Gitter,
 * dann die großen. Mehr als zehn Zeilen gehen nicht: Es gibt zehn
 * Bereichsfarben.
 */
const PLAN: Plan = [
  { schwierigkeit: 'leicht', stufe: 2, groessen: [6, 7, 8], anzahl: 30, minBereich: 2 },
  { schwierigkeit: 'mittel', stufe: 3, groessen: [8, 9, 10], anzahl: 30, minBereich: 2 },
  { schwierigkeit: 'schwer', stufe: 4, groessen: [9, 10], anzahl: 30, minBereich: 3 },
];

/**
 * Jede Auflage hat einen eigenen Nummernblock und einen festen Startwert. Die
 * erste Auflage hatte einmal die Nummern 1 bis 90, mit anderen Gittern und
 * anderer Einstufung; sie werden nie wieder vergeben, damit eine alte Nummer
 * in einem Spielstand nie auf ein fremdes Gitter zeigt – das Spiel fängt dann
 * einfach beim ersten Rätsel der Stufe an. Die heutige Zählung beginnt bei 101.
 *
 * Im Spiel stehen die Rätsel einer Schwierigkeit nach Auflagen hintereinander:
 * Neue Rätsel kommen hinten an, die Nummer "Rätsel 12" bleibt dasselbe Gitter.
 */
const AUFLAGEN: { ersteId: number; seed: number; plan: Plan }[] = [
  { ersteId: 101, seed: 20261128, plan: PLAN },
  { ersteId: 191, seed: 20261205, plan: PLAN },
  // Nachschub nur für Mittel, in denselben Größen.
  {
    ersteId: 281,
    seed: 20261211,
    plan: PLAN.filter((p) => p.schwierigkeit === 'mittel').map((p) => ({ ...p, anzahl: 60 })),
  },
  // Noch einmal Mittel, damit es insgesamt 500 sind.
  {
    ersteId: 341,
    seed: 20261212,
    plan: PLAN.filter((p) => p.schwierigkeit === 'mittel').map((p) => ({ ...p, anzahl: 380 })),
  },
  // Nachschub für Schwer, damit es insgesamt 200 sind.
  {
    ersteId: 721,
    seed: 20261216,
    plan: PLAN.filter((p) => p.schwierigkeit === 'schwer').map((p) => ({ ...p, anzahl: 140, maxVersuche: 30_000 })),
  },
];

/** Obergrenze an Versuchen je Gittergröße, damit das Skript nie hängt. */
const MAX_VERSUCHE = 5_000;

/** So viele Grenzänderungen bekommt ein Gitter, bevor es aufgegeben wird. */
const NACHBESSERN = 600;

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

// Wird je Auflage neu gesetzt: derselbe Startwert ergibt dieselbe Auflage.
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

/**
 * Je Zeile eine Spalte, keine doppelt, und zwei Zeilen untereinander nie in
 * benachbarten Spalten – dann berührt sich auch über Eck nichts.
 */
function hundeVerteilen(n: number): number[] {
  const spalten: number[] = [];
  const belegt = Array<boolean>(n).fill(false);

  const setzen = (r: number): boolean => {
    if (r === n) return true;
    for (const c of mische(Array.from({ length: n }, (_, i) => i))) {
      if (belegt[c] || (r > 0 && Math.abs(c - spalten[r - 1]) <= 1)) continue;
      belegt[c] = true;
      spalten.push(c);
      if (setzen(r + 1)) return true;
      spalten.pop();
      belegt[c] = false;
    }
    return false;
  };

  setzen(0);
  return spalten;
}

/** Die bis zu vier Felder, die eine Kante mit `feld` teilen. */
function daneben(feld: number, n: number): number[] {
  const r = Math.floor(feld / n);
  const c = feld % n;
  return [
    r > 0 ? feld - n : -1,
    r < n - 1 ? feld + n : -1,
    c > 0 ? feld - 1 : -1,
    c < n - 1 ? feld + 1 : -1,
  ].filter((f) => f >= 0);
}

/**
 * Lässt von jedem Hund aus einen Bereich wachsen. Jeder Bereich bekommt ein
 * zufälliges Gewicht, wie gierig er wächst – sonst würden alle Bereiche gleich
 * groß und rund, und die Rätsel sähen einander zum Verwechseln ähnlich. Kleine,
 * schmale Bereiche sind es, die den Einstieg geben.
 */
function bereicheWachsen(n: number, loesung: number[], minBereich: number): number[] | null {
  const bereiche = Array<number>(n * n).fill(-1);
  loesung.forEach((c, r) => (bereiche[r * n + c] = r));
  const gier = Array.from({ length: n }, () => 0.15 + rng() ** 2 * 3);

  const randVon = (b: number) => {
    const rand: number[] = [];
    for (let feld = 0; feld < n * n; feld++) {
      if (bereiche[feld] === b) {
        for (const f of daneben(feld, n)) if (bereiche[f] === -1) rand.push(f);
      }
    }
    return rand;
  };

  // Erst bekommt jeder Bereich seine Mindestgröße, reihum – sonst schnappen
  // die gierigen den kleinen den Platz weg, bevor die überhaupt wachsen.
  for (let groesse = 2; groesse <= minBereich; groesse++) {
    for (let b = 0; b < n; b++) {
      const rand = randVon(b);
      if (rand.length === 0) return null;
      bereiche[rand[ganz(rand.length)]] = b;
    }
  }

  let offen = bereiche.filter((b) => b === -1).length;
  while (offen > 0) {
    // Erst den Bereich auslosen, dann eines seiner freien Randfelder.
    const summe = gier.reduce((a, b) => a + b, 0);
    let wurf = rng() * summe;
    let b = 0;
    while (wurf > gier[b] && b < n - 1) wurf -= gier[b++];

    const rand = randVon(b);
    if (rand.length === 0) {
      // Eingeschlossen – dieser Bereich wächst nicht weiter.
      gier[b] = 0;
      continue;
    }
    bereiche[rand[ganz(rand.length)]] = b;
    offen--;
  }

  return bereiche;
}

/** Hängt Bereich `b` noch in sich zusammen? */
function bereichZusammen(n: number, bereiche: number[], b: number): boolean {
  const felder = bereiche.flatMap((x, feld) => (x === b ? [feld] : []));
  if (felder.length === 0) return false;
  const erreicht = new Set([felder[0]]);
  const stapel = [felder[0]];
  while (stapel.length) {
    for (const f of daneben(stapel.pop()!, n)) {
      if (bereiche[f] === b && !erreicht.has(f)) {
        erreicht.add(f);
        stapel.push(f);
      }
    }
  }
  return erreicht.size === felder.length;
}

/**
 * Wie weit ein Gitter noch vom gesuchten Rätsel entfernt ist. Kleiner ist
 * besser:
 *
 *   0     eindeutig, und `stufe` ist genau der schwerste nötige Kniff
 *   1     eindeutig, aber schon mit leichteren Kniffen lösbar
 *   2     eindeutig, aber mit den erlaubten Kniffen nicht ohne Raten
 *   1000+ mehrere Lösungen (gezählt bis 50)
 */
function abstand(n: number, bereiche: number[], stufe: Stufe): number {
  const loesungen = zaehleLoesungen(n, bereiche, 50);
  if (loesungen !== 1) return 1000 + loesungen;
  if (loese(n, bereiche, stufe).art !== 'geloest') return 2;
  if (stufe > 1 && loese(n, bereiche, (stufe - 1) as Stufe).art === 'geloest') return 1;
  return 0;
}

/**
 * Frisch gewachsene Bereiche lassen ab 7×7 fast immer mehrere Lösungen zu. Statt
 * sie wegzuwerfen, werden die Grenzen nachgebessert: ein Randfeld wechselt zum
 * Nachbarbereich, und der Wechsel bleibt nur, wenn das Gitter dadurch nicht
 * schlechter wird. Die Felder der Hunde wechseln nie – die Lösung steht fest.
 */
function nachbessern(
  n: number,
  loesung: number[],
  bereiche: number[],
  stufe: Stufe,
  minBereich: number,
): boolean {
  const hunde = new Set(loesung.map((c, r) => r * n + c));
  const groesse = Array<number>(n).fill(0);
  for (const b of bereiche) groesse[b]++;
  let jetzt = abstand(n, bereiche, stufe);

  for (let schritt = 0; schritt < NACHBESSERN && jetzt > 0; schritt++) {
    const feld = ganz(n * n);
    if (hunde.has(feld)) continue;
    const fremde = daneben(feld, n).filter((f) => bereiche[f] !== bereiche[feld]);
    if (fremde.length === 0) continue;

    const vorher = bereiche[feld];
    if (groesse[vorher] <= minBereich) continue;
    const neu = bereiche[fremde[ganz(fremde.length)]];
    bereiche[feld] = neu;
    if (!bereichZusammen(n, bereiche, vorher)) {
      bereiche[feld] = vorher;
      continue;
    }
    const danach = abstand(n, bereiche, stufe);
    if (danach <= jetzt) {
      jetzt = danach;
      groesse[vorher]--;
      groesse[neu]++;
    } else bereiche[feld] = vorher;
  }

  return jetzt === 0;
}

/**
 * Bereich i ist bis hierher der Bereich des Hundes in Zeile i. Das würde die
 * Lösung verraten, wenn jemand ins JSON schaut – also neu durchnummerieren, in
 * der Reihenfolge, in der die Bereiche von oben links her auftauchen.
 */
function umnummerieren(bereiche: number[]): number[] {
  const neu = new Map<number, number>();
  return bereiche.map((b) => {
    if (!neu.has(b)) neu.set(b, neu.size);
    return neu.get(b)!;
  });
}

/** Erkennungszeichen, damit dasselbe Rätsel nicht zweimal auftaucht. */
const signatur = (n: number, bereiche: number[]) => `${n}|${bereiche.join('')}`;

/** Erzeugt eine ganze Auflage, ohne Gitter aus `gesehen` zu wiederholen. */
function auflageBauen(plan: Plan, gesehen: Set<string>): Omit<Raetsel, 'id'>[] {
  const fertige: Omit<Raetsel, 'id'>[] = [];

  for (const { schwierigkeit, stufe, groessen, anzahl, minBereich, maxVersuche } of plan) {
    // Die Anzahl verteilt sich gleichmäßig auf die Größen; der Rest geht an die
    // kleinsten, damit der Einstieg in jede Schwierigkeit sanft bleibt.
    const jeGroesse = groessen.map((_, i) =>
      Math.floor(anzahl / groessen.length) + (i < anzahl % groessen.length ? 1 : 0),
    );

    for (const [g, n] of groessen.entries()) {
      const block: (Omit<Raetsel, 'id'> & { kniffe: number })[] = [];
      let versuche = 0;

      while (block.length < jeGroesse[g] && versuche < (maxVersuche ?? MAX_VERSUCHE)) {
        versuche++;

        const loesung = hundeVerteilen(n);
        const roh = bereicheWachsen(n, loesung, minBereich);
        if (!roh || !nachbessern(n, loesung, roh, stufe, minBereich)) continue;

        const bereiche = umnummerieren(roh);
        const kennung = signatur(n, bereiche);
        if (gesehen.has(kennung)) continue;

        const ergebnis = loese(n, bereiche);
        if (ergebnis.art !== 'geloest' || ergebnis.stufe !== stufe) continue;

        gesehen.add(kennung);
        block.push({ n, schwierigkeit, bereiche, loesung, kniffe: ergebnis.kniffe });
      }

      if (block.length < jeGroesse[g]) {
        console.warn(
          `Nur ${block.length} von ${jeGroesse[g]} Rätseln (${schwierigkeit}, ${n}×${n}) ` +
            `nach ${versuche} Versuchen.`,
        );
      }

      block.sort((a, b) => a.kniffe - b.kniffe);
      fertige.push(...block.map(({ kniffe: _, ...rest }) => rest));

      const schnitt = block.length
        ? (block.reduce((a, e) => a + e.kniffe, 0) / block.length).toFixed(1)
        : '–';
      console.log(
        `  ${schwierigkeit.padEnd(6)} ${n}×${n}: ${block.length} Rätsel aus ${versuche} Versuchen, ` +
          `im Schnitt ${schnitt} Kniffe ab Stufe 2`,
      );
    }
  }

  return fertige;
}

const bisher: Raetsel[] = await readFile(OUT, 'utf8').then(
  (text) => (JSON.parse(text) as Daten).raetsel,
  () => [],
);
const bisherNachId = new Map(bisher.map((r) => [r.id, r]));
const gesehen = new Set(bisher.map((r) => signatur(r.n, r.bereiche)));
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
    // Halb vorhanden heißt: Plan oder Nummern wurden nachträglich geändert.
    // Neu würfeln würde Gitter unter bestehenden Nummern austauschen.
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

// In der Datei – und damit im Spiel – stehen die Schwierigkeiten
// hintereinander, in jeder die Auflagen in ihrer Reihenfolge.
const STUFEN: Schwierigkeit[] = ['leicht', 'mittel', 'schwer'];
raetsel.sort(
  (a, b) => STUFEN.indexOf(a.schwierigkeit) - STUFEN.indexOf(b.schwierigkeit) || a.id - b.id,
);

await writeFile(OUT, `${JSON.stringify({ raetsel })}\n`, 'utf8');

console.log(`${raetsel.length} Rätsel geschrieben nach ${OUT.pathname}`);
