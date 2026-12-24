/**
 * Regelkern von "Waudoku".
 *
 * Ein Rätsel ist ein n×n-Gitter, aufgeteilt in n farbige Bereiche. Gesucht sind
 * n Hunde, so dass
 *
 *   - in jedem Bereich genau ein Hund sitzt,
 *   - in jeder Zeile und jeder Spalte genau einer,
 *   - sich keine zwei Hunde berühren, auch nicht über Eck.
 *
 * Der Solver arbeitet nur mit Ausschluss und probiert nie etwas durch. Seine
 * Kniffe sind in drei Stufen sortiert; die höchste Stufe, die ein Rätsel
 * verlangt, ist seine Schwierigkeit. Weil jeder Kniff nur Felder streicht, die
 * in keiner Lösung einen Hund tragen können, beweist ein vollständig gelöstes
 * Gitter zugleich, dass die Lösung eindeutig ist.
 *
 * Das Erzeugerskript `scripts/build-waudoku.ts` importiert diesen Solver
 * direkt, statt eine Kopie mitzuführen; `npm run check:waudoku` prüft die
 * fertige Datei zusätzlich mit einer stumpfen Suche, die von den Kniffen
 * nichts weiß.
 */
import { HUND_TIER, mitTier, type Tier } from './tiere';

export type Schwierigkeit = 'leicht' | 'mittel' | 'schwer';

export interface Raetsel {
  id: number;
  /** Kantenlänge des Gitters und zugleich Zahl der Bereiche. */
  n: number;
  schwierigkeit: Schwierigkeit;
  /** Bereichsnummer 0..n-1 je Feld, zeilenweise. */
  bereiche: number[];
  /** Die Lösung: je Zeile die Spalte, in der der Hund sitzt. */
  loesung: number[];
}

export interface Daten {
  raetsel: Raetsel[];
}

/**
 * So viele Leckerlis hat man pro Rätsel. Jeder Fehler und jeder Tipp kostet
 * eins; erst ein Fehler ohne Leckerli beendet das Rätsel.
 */
export const LEBEN = 3;

export const zeileVon = (feld: number, n: number): number => Math.floor(feld / n);
export const spalteVon = (feld: number, n: number): number => feld % n;

/** Die bis zu acht Felder rund um ein Feld. */
export function nachbarn(feld: number, n: number): number[] {
  const r = zeileVon(feld, n);
  const c = spalteVon(feld, n);
  const liste: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) liste.push(rr * n + cc);
    }
  }
  return liste;
}

/**
 * Alle Felder, die ein Hund auf `feld` für weitere Hunde sperrt: seine Zeile,
 * seine Spalte, sein Bereich und die acht Nachbarn. Das Feld selbst gehört
 * nicht dazu.
 */
export function gesperrtDurch(feld: number, n: number, bereiche: number[]): number[] {
  const r = zeileVon(feld, n);
  const c = spalteVon(feld, n);
  const b = bereiche[feld];
  const menge = new Set<number>(nachbarn(feld, n));
  for (let i = 0; i < n * n; i++) {
    if (i !== feld && (zeileVon(i, n) === r || spalteVon(i, n) === c || bereiche[i] === b)) {
      menge.add(i);
    }
  }
  return [...menge];
}

/** Die Lösung als Feldnummern statt als Spalte je Zeile. */
export const loesungsFelder = (raetsel: Raetsel): number[] =>
  raetsel.loesung.map((c, r) => r * raetsel.n + c);

/* ------------------------------------------------------------------ *
 * Solver                                                              *
 * ------------------------------------------------------------------ */

/**
 * Die drei Einteilungen des Gitters, in denen je Teil genau ein Hund sitzt.
 * Eine Einheit ist eine Zeile, eine Spalte oder ein Bereich.
 */
export type Art = 'zeile' | 'spalte' | 'bereich';

export interface Einheit {
  art: Art;
  index: number;
}

/**
 * Ein einzelner Schluss, wie ihn auch ein Mensch zieht. Der Solver reiht sie
 * aneinander, und ein gekaufter Tipp zeigt genau einen davon.
 *
 * `quelle` sind die Felder, aus denen der Schluss folgt – das Spiel hebt sie
 * hervor, damit man die Erklärung auf dem Brett nachvollziehen kann.
 */
export type Schritt =
  /** Stufe 1: Eine Einheit hat nur noch ein freies Feld. */
  | { art: 'einzeln'; stufe: 1; einheit: Einheit; hund: number; quelle: number[] }
  /**
   * Abzählen: Die freien Felder der Einheiten `von` liegen alle in den
   * Einheiten `nach`, und es sind gleich viele. Dann gehören die Hunde von
   * `nach` ganz `von`, und der Rest von `nach` fällt weg. Mit einer Einheit
   * ist das Stufe 2, mit mehreren Stufe 3.
   */
  | {
      art: 'liegtIn';
      stufe: 2 | 3;
      von: Einheit[];
      nach: Einheit[];
      weg: number[];
      quelle: number[];
    }
  /** Stufe 2: Ein Hund auf `weg` würde jedes freie Feld von `ziel` sperren. */
  | { art: 'fegtLeer'; stufe: 2; ziel: Einheit; weg: number[]; quelle: number[] }
  /**
   * Stufe 4: Ein Hund auf `feld` zöge über eine kurze Kette erzwungener Hunde
   * (`kette`, je mit der Einheit, die ihn erzwingt) eine Einheit leer.
   */
  | {
      art: 'annahme';
      stufe: 4;
      feld: number;
      kette: { hund: number; einheit: Einheit }[];
      leer: Einheit;
      weg: number[];
      quelle: number[];
    };

/** Was der Solver höchstens einsetzen darf. */
export type Stufe = 1 | 2 | 3 | 4;

/**
 * So viele erzwungene Hunde darf eine Annahme nach sich ziehen, bis der
 * Widerspruch da ist. Länger kann man im Kopf kaum noch nachhalten – dann
 * wäre es Probieren, nicht Schließen.
 */
const KETTE_MAX = 3;

/** Was der Solver über ein Gitter weiß, während er daran arbeitet. */
interface Lage {
  n: number;
  bereiche: number[];
  einheiten: Record<Art, number[][]>;
  sperren: number[][];
  /** Felder, auf denen noch ein Hund sitzen kann. */
  frei: boolean[];
  hund: boolean[];
}

function lageVon(n: number, bereiche: number[]): Lage {
  const leer = () => Array.from({ length: n }, () => [] as number[]);
  const einheiten = { zeile: leer(), spalte: leer(), bereich: leer() };
  for (let feld = 0; feld < n * n; feld++) {
    einheiten.zeile[zeileVon(feld, n)].push(feld);
    einheiten.spalte[spalteVon(feld, n)].push(feld);
    einheiten.bereich[bereiche[feld]].push(feld);
  }
  return {
    n,
    bereiche,
    einheiten,
    sperren: Array.from({ length: n * n }, (_, feld) => gesperrtDurch(feld, n, bereiche)),
    frei: Array<boolean>(n * n).fill(true),
    hund: Array<boolean>(n * n).fill(false),
  };
}

function hundSetzen(lage: Lage, feld: number) {
  lage.hund[feld] = true;
  lage.frei[feld] = false;
  for (const f of lage.sperren[feld]) lage.frei[f] = false;
}

function anwenden(lage: Lage, schritt: Schritt) {
  if (schritt.art === 'einzeln') hundSetzen(lage, schritt.hund);
  else for (const f of schritt.weg) lage.frei[f] = false;
}

function kopieVon(lage: Lage): Lage {
  return { ...lage, frei: [...lage.frei], hund: [...lage.hund] };
}

/** Bereiche zuerst: Sie sind auf dem Brett am auffälligsten. */
const ARTEN: Art[] = ['bereich', 'zeile', 'spalte'];

/** Für das Abzählen mit einer Einheit; Zeile in Spalte ergäbe nur ein Feld. */
const PAARE_EINZELN: [Art, Art][] = [
  ['bereich', 'zeile'],
  ['bereich', 'spalte'],
  ['zeile', 'bereich'],
  ['spalte', 'bereich'],
];

const PAARE_MEHRERE: [Art, Art][] = [
  ...PAARE_EINZELN,
  ['zeile', 'spalte'],
  ['spalte', 'zeile'],
];

const freieFelder = (lage: Lage, einheit: number[]) => einheit.filter((f) => lage.frei[f]);
const besetzt = (lage: Lage, einheit: number[]) => einheit.some((f) => lage.hund[f]);

function indexIn(lage: Lage, art: Art, feld: number): number {
  if (art === 'zeile') return zeileVon(feld, lage.n);
  if (art === 'spalte') return spalteVon(feld, lage.n);
  return lage.bereiche[feld];
}

/** Abzählen mit genau `groesse` Einheiten aus `von`. */
function abzaehlen(lage: Lage, von: Art, nach: Art, groesse: number): Schritt | null {
  const offen = lage.einheiten[von]
    .map((felder, index) => ({ index, frei: freieFelder(lage, felder), felder }))
    .filter(({ felder }) => !besetzt(lage, felder));
  const m = offen.length;
  if (groesse >= m) return null;

  // Je offener Einheit: Bitmaske der Einheiten aus `nach`, die sie berührt.
  const beruehrt = offen.map(({ frei }) =>
    frei.reduce((maske, f) => maske | (1 << indexIn(lage, nach, f)), 0),
  );

  for (let auswahl = 1; auswahl < 1 << m; auswahl++) {
    if (popcount(auswahl) !== groesse) continue;

    let ziel = 0;
    const gewaehlt: typeof offen = [];
    for (let j = 0; j < m; j++) {
      if (auswahl & (1 << j)) {
        ziel |= beruehrt[j];
        gewaehlt.push(offen[j]);
      }
    }
    if (popcount(ziel) !== groesse) continue;

    const eigene = new Set(gewaehlt.flatMap(({ felder }) => felder));
    const nachIndizes = Array.from({ length: lage.n }, (_, t) => t).filter((t) => ziel & (1 << t));
    const weg = nachIndizes.flatMap((t) =>
      freieFelder(lage, lage.einheiten[nach][t]).filter((f) => !eigene.has(f)),
    );
    if (weg.length === 0) continue;

    return {
      art: 'liegtIn',
      stufe: groesse === 1 ? 2 : 3,
      von: gewaehlt.map(({ index }) => ({ art: von, index })),
      nach: nachIndizes.map((index) => ({ art: nach, index })),
      weg,
      quelle: gewaehlt.flatMap(({ frei }) => frei),
    };
  }
  return null;
}

/** Felder, deren Hund eine andere Einheit leerfegen würde – je Einheit gesammelt. */
function vorausschauen(lage: Lage): Schritt | null {
  for (const art of ARTEN) {
    for (const [index, felder] of lage.einheiten[art].entries()) {
      if (besetzt(lage, felder)) continue;
      const frei = freieFelder(lage, felder);
      const eigene = new Set(felder);
      const weg: number[] = [];
      for (let feld = 0; feld < lage.n * lage.n; feld++) {
        if (!lage.frei[feld] || eigene.has(feld)) continue;
        const gesperrt = new Set(lage.sperren[feld]);
        if (frei.every((f) => gesperrt.has(f))) weg.push(feld);
      }
      if (weg.length > 0) {
        return { art: 'fegtLeer', stufe: 2, ziel: { art, index }, weg, quelle: frei };
      }
    }
  }
  return null;
}

/**
 * Stufe 4: Was folgt, wenn auf `feld` ein Hund säße? Es werden nur Einzelne
 * nachgezogen, und das höchstens `KETTE_MAX`-mal. Hat dann eine Einheit keinen
 * Platz mehr, kann auf `feld` kein Hund sitzen.
 */
function annehmen(lage: Lage, feld: number): Schritt | null {
  const probe = kopieVon(lage);
  hundSetzen(probe, feld);
  const kette: { hund: number; einheit: Einheit }[] = [];

  for (;;) {
    let einzeln: { hund: number; einheit: Einheit } | null = null;
    for (const art of ARTEN) {
      for (const [index, felder] of probe.einheiten[art].entries()) {
        if (besetzt(probe, felder)) continue;
        const frei = freieFelder(probe, felder);
        if (frei.length === 0) {
          return {
            art: 'annahme',
            stufe: 4,
            feld,
            kette,
            leer: { art, index },
            weg: [feld],
            quelle: [feld, ...kette.map((k) => k.hund), ...felder],
          };
        }
        if (frei.length === 1 && !einzeln) einzeln = { hund: frei[0], einheit: { art, index } };
      }
    }
    if (!einzeln || kette.length >= KETTE_MAX) return null;
    hundSetzen(probe, einzeln.hund);
    kette.push(einzeln);
  }
}

/** Die kürzeste Kette zuerst – sie ist am leichtesten nachzuvollziehen. */
function annahmen(lage: Lage): Schritt | null {
  let beste: Schritt | null = null;
  for (let feld = 0; feld < lage.n * lage.n; feld++) {
    if (!lage.frei[feld]) continue;
    const gefunden = annehmen(lage, feld);
    if (gefunden?.art !== 'annahme') continue;
    if (!beste || (beste.art === 'annahme' && gefunden.kette.length < beste.kette.length)) {
      beste = gefunden;
      if (gefunden.kette.length === 0) break;
    }
  }
  return beste;
}

/**
 * Der einfachste Schluss, der gerade möglich ist. `widerspruch` heißt: Eine
 * Einheit hat keinen Platz mehr für ihren Hund.
 */
function schritt(lage: Lage, hoechsteStufe: Stufe): Schritt | 'widerspruch' | null {
  let einzeln: Schritt | null = null;
  for (const art of ARTEN) {
    for (const [index, felder] of lage.einheiten[art].entries()) {
      if (besetzt(lage, felder)) continue;
      const frei = freieFelder(lage, felder);
      if (frei.length === 0) return 'widerspruch';
      if (frei.length === 1 && !einzeln) {
        einzeln = { art: 'einzeln', stufe: 1, einheit: { art, index }, hund: frei[0], quelle: felder };
      }
    }
  }
  if (einzeln || hoechsteStufe < 2) return einzeln;

  for (const [von, nach] of PAARE_EINZELN) {
    const gefunden = abzaehlen(lage, von, nach, 1);
    if (gefunden) return gefunden;
  }
  const voraus = vorausschauen(lage);
  if (voraus || hoechsteStufe < 3) return voraus;

  for (let groesse = 2; groesse < lage.n; groesse++) {
    for (const [von, nach] of PAARE_MEHRERE) {
      const gefunden = abzaehlen(lage, von, nach, groesse);
      if (gefunden) return gefunden;
    }
  }
  return hoechsteStufe >= 4 ? annahmen(lage) : null;
}

export type Loesungsstand =
  /**
   * Eindeutig und ohne Raten lösbar. `stufe` ist der schwerste Kniff, der
   * gebraucht wurde; `kniffe` zählt die Schritte ab Stufe 2 – ein
   * grobes Maß dafür, wie zäh das Rätsel innerhalb seiner Stufe ist.
   */
  | { art: 'geloest'; hunde: number[]; stufe: Stufe; kniffe: number }
  /** Mit den erlaubten Kniffen geht es nicht weiter – hier müsste man raten. */
  | { art: 'offen' }
  /** Die Bereiche lassen keine Lösung zu. */
  | { art: 'leer' };

/**
 * Löst ein Rätsel durch Ausschluss. `hoechsteStufe` begrenzt, welche Kniffe
 * erlaubt sind:
 *
 *   1. Hat eine Zeile, Spalte oder ein Bereich nur noch ein freies Feld, sitzt
 *      der Hund dort. Jeder Hund sperrt Zeile, Spalte, Bereich und Nachbarn.
 *   2. Liegt ein Bereich ganz in einer Zeile (oder Spalte), gehört deren Hund
 *      ihm – der Rest der Zeile fällt weg. Ebenso umgekehrt. Dazu: Ein Feld,
 *      dessen Hund alle freien Felder einer anderen Einheit sperren würde,
 *      fällt weg.
 *   3. Dasselbe Abzählen für mehrere auf einmal: Passen k Bereiche zusammen in
 *      k Zeilen, gehören diese Zeilen ganz ihnen.
 *   4. Annahme mit kurzer Kette: Säße auf einem Feld ein Hund, und zögen die
 *      dadurch erzwungenen Hunde (höchstens drei) eine Einheit leer, fällt das
 *      Feld weg.
 *
 * Es wird immer der einfachste mögliche Schritt genommen. Weil jeder Schritt
 * nur streicht und nie etwas zurücknimmt, hängt die erreichte Stufe nicht von
 * der Reihenfolge ab – `stufe` misst also wirklich, was nötig war.
 */
export function loese(n: number, bereiche: number[], hoechsteStufe: Stufe = 4): Loesungsstand {
  const lage = lageVon(n, bereiche);
  let stufe: Stufe = 1;
  let kniffe = 0;

  while (lage.hund.filter(Boolean).length < n) {
    const naechster = schritt(lage, hoechsteStufe);
    if (naechster === 'widerspruch') return { art: 'leer' };
    if (!naechster) return { art: 'offen' };
    anwenden(lage, naechster);
    if (naechster.stufe > stufe) stufe = naechster.stufe;
    if (naechster.stufe >= 2) kniffe++;
  }

  const hunde = lage.hund.flatMap((h, feld) => (h ? [feld] : []));
  return { art: 'geloest', hunde, stufe, kniffe };
}

function popcount(x: number): number {
  let anzahl = 0;
  for (; x; x &= x - 1) anzahl++;
  return anzahl;
}

/**
 * Zählt die Lösungen durch stumpfes Durchsuchen, Zeile für Zeile – höchstens
 * bis `grenze`. Das ist kein Werkzeug fürs Spiel, sondern die Gegenprobe für
 * das Prüfskript: Sie weiß nichts von den Kniffen und kann ihnen darum nicht
 * dieselben Fehler nachmachen.
 */
export function zaehleLoesungen(n: number, bereiche: number[], grenze = 2): number {
  const spalteFrei = Array<boolean>(n).fill(true);
  const bereichFrei = Array<boolean>(n).fill(true);
  let anzahl = 0;

  const suche = (r: number, vorige: number) => {
    if (anzahl >= grenze) return;
    if (r === n) {
      anzahl++;
      return;
    }
    for (let c = 0; c < n; c++) {
      const b = bereiche[r * n + c];
      if (!spalteFrei[c] || !bereichFrei[b] || Math.abs(c - vorige) <= 1) continue;
      spalteFrei[c] = bereichFrei[b] = false;
      suche(r + 1, c);
      spalteFrei[c] = bereichFrei[b] = true;
    }
  };

  suche(0, -2);
  return anzahl;
}

/** Hängt jeder Bereich in sich zusammen (über Kanten, nicht über Ecken)? */
export function bereicheZusammenhaengend(n: number, bereiche: number[]): boolean {
  for (let b = 0; b < n; b++) {
    const felder = bereiche.flatMap((x, feld) => (x === b ? [feld] : []));
    if (felder.length === 0) return false;
    const erreicht = new Set([felder[0]]);
    const stapel = [felder[0]];
    while (stapel.length) {
      const feld = stapel.pop()!;
      const r = zeileVon(feld, n);
      const c = spalteVon(feld, n);
      const daneben = [
        r > 0 ? feld - n : -1,
        r < n - 1 ? feld + n : -1,
        c > 0 ? feld - 1 : -1,
        c < n - 1 ? feld + 1 : -1,
      ];
      for (const f of daneben) {
        if (f >= 0 && bereiche[f] === b && !erreicht.has(f)) {
          erreicht.add(f);
          stapel.push(f);
        }
      }
    }
    if (erreicht.size !== felder.length) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ *
 * Was das Spiel beim Spielen braucht                                  *
 * ------------------------------------------------------------------ */

export const LEER = 0;
export const KREUZ = 1;
export const HUND = 2;
export type Zelle = typeof LEER | typeof KREUZ | typeof HUND;

/**
 * Wie ein Rätsel ohne Sieg zu Ende ging. Verloren ist es erst beim Fehler
 * nach dem letzten Leckerli – mit null Leckerlis darf man noch weiterspielen.
 */
export type Ende = 'verloren' | 'aufgegeben';

/** Der Stand eines einzelnen Rätsels, so wie er gespeichert wird. */
export interface Partie {
  zellen: Zelle[];
  leben: number;
  /** Wie viele Tipps gekauft wurden. */
  tipps: number;
  /**
   * Steht in jedem neuen Stand, notfalls als `null`. Fehlt das Feld ganz, ist
   * der Stand älter als die Regel "erst der vierte Fehler beendet das Spiel" –
   * siehe `partieLaden`.
   */
  ende: Ende | null;
  /**
   * Wie nach einem Ende ohne Sieg die Lösung gezeigt wird: alles auf einmal
   * oder Schritt für Schritt mit Erklärung. `null`, solange der Spieler noch
   * nicht gewählt hat. Stände von vor dieser Wahl haben das Feld nicht – sie
   * wurden damals ganz aufgedeckt, siehe `partieLaden`.
   */
  loesungsweg: Loesungsweg | null;
}

export type Loesungsweg = 'alles' | 'schritte';

/** Die volle Punktzahl je Schwierigkeit – so viel bringt ein Rätsel ohne Fehler. */
export const PUNKTE: Record<Schwierigkeit, number> = { leicht: 100, mittel: 200, schwer: 400 };

/** Jedes verlorene Leckerli kostet ein Viertel der vollen Punktzahl. */
export const abzugJeLeben = (schwierigkeit: Schwierigkeit): number => PUNKTE[schwierigkeit] / 4;

/** Was das Rätsel beim Stand der Leckerlis gerade noch wert ist. */
export const moeglichePunkte = (raetsel: Raetsel, partie: Partie): number =>
  Math.max(0, PUNKTE[raetsel.schwierigkeit] - (LEBEN - partie.leben) * abzugJeLeben(raetsel.schwierigkeit));

export const neuePartie = (raetsel: Raetsel): Partie => ({
  zellen: Array<Zelle>(raetsel.n * raetsel.n).fill(LEER),
  leben: LEBEN,
  tipps: 0,
  ende: null,
  loesungsweg: null,
});

/**
 * Macht aus einem geladenen Stand eine gültige Partie. Passt er nicht zum
 * Rätsel (falsche Feldzahl, kaputte Werte), wird neu angefangen statt
 * abzustürzen; einzelne unbekannte Zellwerte werden zu leeren Feldern.
 */
export function partieLaden(raetsel: Raetsel, roh: unknown): Partie {
  const p = roh as (Partial<Partie> & Record<string, unknown>) | null;
  if (!p || !Array.isArray(p.zellen) || p.zellen.length !== raetsel.n * raetsel.n) {
    return neuePartie(raetsel);
  }
  const loesung = new Set(loesungsFelder(raetsel));
  const zellen = p.zellen.map((z, feld): Zelle => {
    if (z === KREUZ) return KREUZ;
    // Ein Hund kann nur liegen, wo er hingehört – falsche werden nie gesetzt.
    if (z === HUND && loesung.has(feld)) return HUND;
    return LEER;
  });
  const zahl = (wert: unknown, standard: number, max: number) =>
    typeof wert === 'number' && Number.isInteger(wert) ? Math.min(Math.max(wert, 0), max) : standard;
  const leben = zahl(p.leben, LEBEN, LEBEN);

  let ende: Ende | null = null;
  if (p.ende === 'verloren' || p.ende === 'aufgegeben') ende = p.ende;
  // Früher war mit dem letzten Leckerli Schluss. Ein alter Stand ohne `ende`
  // und ohne Leckerli war also verloren und soll es bleiben.
  else if (!('ende' in p) && leben === 0) ende = 'verloren';

  let loesungsweg: Loesungsweg | null = null;
  if (p.loesungsweg === 'alles' || p.loesungsweg === 'schritte') loesungsweg = p.loesungsweg;
  // Vor der Wahl wurde jedes verlorene Rätsel sofort ganz aufgedeckt.
  else if (ende && !('loesungsweg' in p)) loesungsweg = 'alles';

  return { zellen, leben, tipps: zahl(p.tipps, 0, Number.MAX_SAFE_INTEGER), ende, loesungsweg };
}

export type Status = 'laeuft' | 'gewonnen' | Ende;

export function status(raetsel: Raetsel, partie: Partie): Status {
  if (partie.ende) return partie.ende;
  const hunde = partie.zellen.filter((z) => z === HUND).length;
  return hunde === raetsel.n ? 'gewonnen' : 'laeuft';
}

/** Die Punkte, die ein beendetes Rätsel einbringt. Nur ein Sieg zählt. */
export const punkte = (raetsel: Raetsel, partie: Partie): number =>
  status(raetsel, partie) === 'gewonnen' ? moeglichePunkte(raetsel, partie) : 0;

export type Ergebnis =
  | 'gesetzt'
  | 'entfernt'
  /** Dort gehört kein Hund hin: ein Leckerli weg, das Feld bekommt ein ✕. */
  | 'fehler'
  | 'gekreuzt'
  | 'geleert'
  /** Nichts zu tun, etwa weil das Rätsel schon vorbei ist. */
  | 'nichts';

export interface Zug {
  partie: Partie;
  ergebnis: Ergebnis;
}

/**
 * Tippen im Hundemodus: setzt einen Hund oder nimmt ihn wieder weg.
 *
 * Geprüft wird gegen die Lösung, nicht nur gegen die Regeln. Weil es genau eine
 * Lösung gibt, ist ein Hund an falscher Stelle sicher falsch – auch wenn er
 * gerade noch niemanden berührt. Wer rät, zahlt dafür ein Leckerli; wer keins
 * mehr hat, verliert das Rätsel.
 */
export function hundTippen(raetsel: Raetsel, partie: Partie, feld: number): Zug {
  if (status(raetsel, partie) !== 'laeuft') return { partie, ergebnis: 'nichts' };
  const zellen = [...partie.zellen];

  if (zellen[feld] === HUND) {
    zellen[feld] = LEER;
    return { partie: { ...partie, zellen }, ergebnis: 'entfernt' };
  }

  const richtig = raetsel.loesung[zeileVon(feld, raetsel.n)] === spalteVon(feld, raetsel.n);
  if (!richtig) {
    // Das ✕ ist bezahlt: Der Spieler weiß jetzt, dass hier keiner sitzt.
    zellen[feld] = KREUZ;
    const neu =
      partie.leben > 0
        ? { ...partie, zellen, leben: partie.leben - 1 }
        : { ...partie, zellen, ende: 'verloren' as const };
    return { partie: neu, ergebnis: 'fehler' };
  }

  zellen[feld] = HUND;
  return { partie: { ...partie, zellen }, ergebnis: 'gesetzt' };
}

/** Tippen im Kreuzmodus: ✕ setzen oder wegnehmen. Auf Hunden passiert nichts. */
export function kreuzTippen(raetsel: Raetsel, partie: Partie, feld: number): Zug {
  if (status(raetsel, partie) !== 'laeuft') return { partie, ergebnis: 'nichts' };
  const zelle = partie.zellen[feld];
  if (zelle === HUND) return { partie, ergebnis: 'nichts' };

  const zellen = [...partie.zellen];
  zellen[feld] = zelle === KREUZ ? LEER : KREUZ;
  return { partie: { ...partie, zellen }, ergebnis: zelle === KREUZ ? 'geleert' : 'gekreuzt' };
}

/**
 * Setzt oder löscht ein ✕, statt es umzuschalten – für das Wischen über
 * mehrere Felder, bei dem ein Zug überall dasselbe tun soll. Hunde bleiben,
 * wie sie sind.
 */
export function kreuzSetzen(raetsel: Raetsel, partie: Partie, feld: number, kreuz: boolean): Partie {
  if (status(raetsel, partie) !== 'laeuft') return partie;
  const zelle = partie.zellen[feld];
  const ziel = kreuz ? KREUZ : LEER;
  if (zelle === HUND || zelle === ziel) return partie;

  const zellen = [...partie.zellen];
  zellen[feld] = ziel;
  return { ...partie, zellen };
}

export function aufgeben(raetsel: Raetsel, partie: Partie): Partie {
  return status(raetsel, partie) === 'laeuft' ? { ...partie, ende: 'aufgegeben' } : partie;
}

/**
 * Die Hunde, die nach Aufgeben oder Verlieren auf einmal aufgedeckt werden:
 * alle, die noch fehlen, von oben nach unten. Im Lernweg kommen sie einzeln
 * über `lernSchritt` aufs Brett; wer dort abbricht, wählt "alles" und sieht
 * den Rest.
 */
export function aufgedeckt(raetsel: Raetsel, partie: Partie): number[] {
  if (!partie.ende || partie.loesungsweg !== 'alles') return [];
  return loesungsFelder(raetsel).filter((feld) => partie.zellen[feld] !== HUND);
}

/**
 * Felder, die durch die schon gesetzten Hunde ohnehin ausscheiden: gleiche
 * Zeile, Spalte, gleicher Bereich oder direkt daneben. Das Spiel kann sie
 * abblenden – es verrät nichts, was nicht schon auf dem Brett steht.
 */
export function blockiert(raetsel: Raetsel, zellen: Zelle[]): boolean[] {
  const { n, bereiche } = raetsel;
  const treffer = Array<boolean>(n * n).fill(false);
  zellen.forEach((z, feld) => {
    if (z !== HUND) return;
    for (const f of gesperrtDurch(feld, n, bereiche)) treffer[f] = true;
  });
  return treffer;
}

/* ------------------------------------------------------------------ *
 * Tipps                                                               *
 * ------------------------------------------------------------------ */

export type Hinweis =
  | Schritt
  /** Ein ✕ steht dort, wo ein Hund hingehört. Ohne diese Korrektur führte
   *  jeder weitere Schluss in die Irre. */
  | { art: 'falschesKreuz'; stufe: 0; feld: number; quelle: number[] }
  /** Notnagel, falls die Kniffe nichts finden. Sollte nie vorkommen. */
  | { art: 'verraten'; stufe: 0; hund: number; quelle: number[] };

/**
 * Der nächste Schluss vom Stand des Spielers aus – der einfachste, den der
 * Solver kennt. Als bekannt gilt, was auf dem Brett zu sehen ist: Hunde, die
 * von ihnen gesperrten Felder (das Spiel kreuzt sie selbst an) und die ✕ des
 * Spielers.
 */
export function naechsterHinweis(raetsel: Raetsel, zellen: Zelle[]): Hinweis {
  const { n, bereiche } = raetsel;
  const loesung = loesungsFelder(raetsel);

  const falsch = loesung.find((feld) => zellen[feld] === KREUZ);
  if (falsch !== undefined) return { art: 'falschesKreuz', stufe: 0, feld: falsch, quelle: [falsch] };

  const lage = lageVon(n, bereiche);
  zellen.forEach((z, feld) => z === HUND && hundSetzen(lage, feld));
  zellen.forEach((z, feld) => {
    if (z === KREUZ) lage.frei[feld] = false;
  });

  const gefunden = schritt(lage, 4);
  if (gefunden && gefunden !== 'widerspruch') return gefunden;

  const fehlt = loesung.find((feld) => zellen[feld] !== HUND) ?? loesung[0];
  return { art: 'verraten', stufe: 0, hund: fehlt, quelle: [fehlt] };
}

/**
 * Ein Tipp kostet ein Leckerli. Er wendet den Schluss gleich an – die
 * gestrichenen Felder bekommen ein ✕, ein gefundener Hund wird gesetzt.
 */
export function tippKaufen(
  raetsel: Raetsel,
  partie: Partie,
): { partie: Partie; hinweis: Hinweis } | null {
  if (status(raetsel, partie) !== 'laeuft' || partie.leben < 1) return null;

  const hinweis = naechsterHinweis(raetsel, partie.zellen);
  return {
    partie: {
      ...partie,
      zellen: hinweisAnwenden(partie.zellen, hinweis),
      leben: partie.leben - 1,
      tipps: partie.tipps + 1,
    },
    hinweis,
  };
}

/** Trägt einen Schluss ins Brett ein – für Tipp, Lernweg und Tutorial gleich. */
export function hinweisAnwenden(zellen: Zelle[], hinweis: Hinweis): Zelle[] {
  const neu = [...zellen];
  switch (hinweis.art) {
    case 'einzeln':
    case 'verraten':
      neu[hinweis.hund] = HUND;
      break;
    case 'falschesKreuz':
      neu[hinweis.feld] = LEER;
      break;
    default:
      for (const f of hinweis.weg) neu[f] = KREUZ;
  }
  return neu;
}

/** Nach einem Ende ohne Sieg: Wie soll die Lösung gezeigt werden? */
export function loesungswegWaehlen(partie: Partie, weg: Loesungsweg): Partie {
  return partie.ende ? { ...partie, loesungsweg: weg } : partie;
}

/** Sitzen im Lernweg schon alle Hunde? */
export const lernwegFertig = (raetsel: Raetsel, partie: Partie): boolean =>
  partie.zellen.filter((z) => z === HUND).length === raetsel.n;

/**
 * Ein Schritt im Lernweg: derselbe Schluss wie bei einem Tipp, nur kostenlos,
 * denn Punkte gibt es hier ohnehin keine mehr. Er setzt beim Brett an, wie der
 * Spieler es hinterlassen hat – ein voreiliges ✕ kommt also zuerst zur
 * Sprache. Das Rätsel bleibt verloren oder aufgegeben, auch wenn am Ende alle
 * Hunde sitzen.
 */
export function lernSchritt(
  raetsel: Raetsel,
  partie: Partie,
): { partie: Partie; hinweis: Hinweis } | null {
  if (!partie.ende || partie.loesungsweg !== 'schritte' || lernwegFertig(raetsel, partie)) {
    return null;
  }
  const hinweis = naechsterHinweis(raetsel, partie.zellen);
  return { partie: { ...partie, zellen: hinweisAnwenden(partie.zellen, hinweis) }, hinweis };
}

/** Die Felder, die ein Tipp verändert – zum Hervorheben auf dem Brett. */
export function hinweisZiele(hinweis: Hinweis): number[] {
  switch (hinweis.art) {
    case 'einzeln':
    case 'verraten':
      return [hinweis.hund];
    case 'falschesKreuz':
      return [hinweis.feld];
    default:
      return hinweis.weg;
  }
}

/**
 * Felder, auf denen ein Tipp nur *gedacht* einen Hund setzt: die Annahme und
 * die Hunde, die sie nach sich zieht, oder die Felder, deren Hund eine
 * Einheit leerfegen würde. Das Spiel zeigt dort einen blassen Hund, damit man
 * die Überlegung auf dem Brett sieht und nicht nur ein neues ✕.
 */
export function gedachteHunde(hinweis: Hinweis): number[] {
  switch (hinweis.art) {
    case 'annahme':
      return [hinweis.feld, ...hinweis.kette.map((k) => k.hund)];
    case 'fegtLeer':
      return hinweis.weg;
    default:
      return [];
  }
}

/** Nummern der gedachten Hunde – im Text wie auf dem Brett. */
export const GEDACHT_NR = ['①', '②', '③', '④', '⑤'];

const ZAHLWORT = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];

function aufzaehlen(teile: string[]): string {
  if (teile.length <= 1) return teile.join('');
  return `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`;
}

/**
 * Erklärt einen Tipp in einem oder zwei Sätzen. Die Namen der Bereiche kommen
 * vom Spiel, weil nur dort feststeht, welche Farbe welcher Bereich hat.
 */
export function hinweisText(
  hinweis: Hinweis,
  n: number,
  bereichName: (b: number) => string,
  tier: Tier = HUND_TIER,
): string {
  return mitTier(hinweisVorlage(hinweis, n, bereichName), tier);
}

/** Der Tipptext mit Platzhaltern für das Tier, siehe `mitTier`. */
function hinweisVorlage(
  hinweis: Hinweis,
  n: number,
  bereichName: (b: number) => string,
): string {
  const name = (e: Einheit) =>
    e.art === 'zeile'
      ? `Zeile ${e.index + 1}`
      : e.art === 'spalte'
        ? `Spalte ${e.index + 1}`
        : `Bereich ${bereichName(e.index)}`;
  const inName = (e: Einheit) => (e.art === 'bereich' ? `im ${name(e)}` : `in ${name(e)}`);
  const wert = (e: Einheit) => (e.art === 'bereich' ? bereichName(e.index) : `${e.index + 1}`);
  const plural = { zeile: 'Zeilen', spalte: 'Spalten', bereich: 'Bereiche' } as const;
  const pluralDativ = { zeile: 'Zeilen', spalte: 'Spalten', bereich: 'Bereichen' } as const;
  const ort = (feld: number) => `Zeile ${zeileVon(feld, n) + 1}, Spalte ${spalteVon(feld, n) + 1}`;

  switch (hinweis.art) {
    case 'falschesKreuz':
      return (
        `Das ✕ in ${ort(hinweis.feld)} war voreilig – dieses Feld lässt sich nicht ` +
        'ausschließen. Es ist wieder frei.'
      );

    case 'annahme': {
      const schritte = hinweis.kette.map(
        (k, i) =>
          `${i === 0 ? 'Dann' : 'Daraufhin'} bliebe ${inName(k.einheit)} nur ein Feld, ` +
          `also müsste dort {Tier} ${GEDACHT_NR[i + 1]} sitzen.`,
      );
      return [
        `Angenommen, in ${ort(hinweis.feld)} säße {ein|eine} {Tier} – {der|die} blasse {Tier} ` +
          `${GEDACHT_NR[0]}.`,
        ...schritte,
        `${schritte.length ? 'Am Ende' : 'Dann'} bliebe ${inName(hinweis.leer)} (leuchtet) ` +
          `kein Platz mehr für {einen|eine} {Tier}. Also sitzt auf ${GEDACHT_NR[0]} {keiner|keine} – das Feld ` +
          'bekommt ein ✕.',
      ].join(' ');
    }

    case 'verraten':
      return `In ${ort(hinweis.hund)} sitzt {ein|eine} {Tier}.`;

    case 'einzeln': {
      const e = hinweis.einheit;
      const besitz = e.art === 'bereich' ? '{sein|seine}' : '{ihr|ihre}';
      return `${e.art === 'bereich' ? 'Im' : 'In'} ${name(e)} ist nur noch ein Feld frei – dort sitzt ${besitz} {Tier}.`;
    }

    case 'fegtLeer': {
      const eins = hinweis.weg.length === 1;
      return (
        `{Ein|Eine} {Tier} ${eins ? `in ${ort(hinweis.weg[0])}` : 'auf einem der Felder'} mit {dem|der} ` +
        `blassen {Tier} würde alle freien Felder ${inName(hinweis.ziel)} sperren (sie leuchten) – ` +
        `dann bliebe dort kein Platz für {einen|eine} {Tier}. ${eins ? 'Das Feld bekommt' : 'Die Felder bekommen'} ein ✕.`
      );
    }

    case 'liegtIn': {
      const { von, nach } = hinweis;
      if (von.length === 1) {
        const v = von[0];
        const z = nach[0];
        if (v.art === 'bereich') {
          return (
            `Der ${name(v)} hat nur noch freie Felder ${inName(z)}. {Sein|Seine} {Tier} sitzt also dort – ` +
            `die übrigen Felder von ${name(z)} bekommen ein ✕.`
          );
        }
        return (
          `Die freien Felder von ${name(v)} liegen alle ${inName(z)}. {Der|Die} {Tier} des Bereichs ` +
          `sitzt also ${inName(v)} – der Rest vom ${name(z)} bekommt ein ✕.`
        );
      }
      const k = von.length;
      const zahl = ZAHLWORT[k] ?? String(k);
      const vonText = `Die ${plural[von[0].art]} ${aufzaehlen(von.map(wert))}`;
      const nachText = `den ${pluralDativ[nach[0].art]} ${aufzaehlen(nach.map(wert))}`;
      return (
        `${vonText} haben nur noch freie Felder in ${nachText}. Ihre ${zahl} {Tiere} füllen ` +
        `diese ${zahl} ${plural[nach[0].art]} also ganz aus – alle anderen Felder dort ` +
        'bekommen ein ✕.'
      );
    }
  }
}
