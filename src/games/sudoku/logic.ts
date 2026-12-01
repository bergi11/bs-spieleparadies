/**
 * Regelkern von "Sudoku".
 *
 * Ein 9×9-Gitter, geteilt in neun Blöcke zu 3×3. In jede Zeile, jede Spalte und
 * jeden Block gehören die Ziffern 1 bis 9, jede genau einmal. Einige Ziffern
 * sind vorgegeben, der Rest ist zu finden.
 *
 * Der Solver arbeitet wie bei Waudoku nur mit Ausschluss und probiert nie etwas
 * durch. Er führt je Feld die Ziffern, die dort noch möglich sind (Kandidaten),
 * und streicht sie mit Kniffen in vier Stufen weg; die höchste Stufe, die ein
 * Rätsel verlangt, ist seine Schwierigkeit. Weil jeder Kniff nur Kandidaten
 * streicht, die in keiner Lösung stehen können, beweist ein vollständig
 * gelöstes Gitter zugleich, dass die Lösung eindeutig ist.
 *
 * Das Erzeugerskript `scripts/build-sudoku.ts` importiert diesen Solver direkt;
 * `npm run check:sudoku` prüft die fertige Datei zusätzlich mit einer stumpfen
 * Suche, die von den Kniffen nichts weiß.
 */

export type Schwierigkeit = 'leicht' | 'mittel' | 'schwer';

export interface Raetsel {
  id: number;
  schwierigkeit: Schwierigkeit;
  /** 81 Zeichen, zeilenweise; `0` ist ein leeres Feld. */
  vorgabe: string;
  /** 81 Zeichen, zeilenweise: die volle Lösung. */
  loesung: string;
}

export interface Daten {
  raetsel: Raetsel[];
}

/**
 * So viele Leben hat man pro Rätsel. Jeder Fehler und jeder Tipp kostet eins;
 * erst ein Fehler ohne Leben beendet das Rätsel.
 */
export const LEBEN = 3;

export const FELDER = 81;
export const zeileVon = (feld: number): number => Math.floor(feld / 9);
export const spalteVon = (feld: number): number => feld % 9;
export const blockVon = (feld: number): number =>
  Math.floor(zeileVon(feld) / 3) * 3 + Math.floor(spalteVon(feld) / 3);

/** Bit der Ziffer `z` (1..9) in einer Kandidatenmaske. */
export const bit = (z: number): number => 1 << (z - 1);
export const ALLE = 0x1ff;

export function ziffernIn(maske: number): number[] {
  const liste: number[] = [];
  for (let z = 1; z <= 9; z++) if (maske & bit(z)) liste.push(z);
  return liste;
}

function popcount(x: number): number {
  let anzahl = 0;
  for (; x; x &= x - 1) anzahl++;
  return anzahl;
}

/** Eine Zeile, Spalte oder ein Block – in jeder steht jede Ziffer genau einmal. */
export type Art = 'zeile' | 'spalte' | 'block';

export interface Einheit {
  art: Art;
  index: number;
}

const EINHEITEN: Record<Art, number[][]> = {
  zeile: Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  spalte: Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  block: Array.from({ length: 9 }, (_, b) =>
    Array.from({ length: 9 }, (_, i) => {
      const r = Math.floor(b / 3) * 3 + Math.floor(i / 3);
      const c = (b % 3) * 3 + (i % 3);
      return r * 9 + c;
    }),
  ),
};

export const felderVon = (e: Einheit): number[] => EINHEITEN[e.art][e.index];

/** Die 20 Felder, die mit einem Feld Zeile, Spalte oder Block teilen. */
export const PARTNER: number[][] = Array.from({ length: FELDER }, (_, feld) => {
  const menge = new Set<number>([
    ...EINHEITEN.zeile[zeileVon(feld)],
    ...EINHEITEN.spalte[spalteVon(feld)],
    ...EINHEITEN.block[blockVon(feld)],
  ]);
  menge.delete(feld);
  return [...menge];
});

const ziffernAus = (text: string): number[] => [...text].map((z) => Number(z) || 0);

export const vorgabeVon = (raetsel: Raetsel): number[] => ziffernAus(raetsel.vorgabe);
export const loesungVon = (raetsel: Raetsel): number[] => ziffernAus(raetsel.loesung);

/* ------------------------------------------------------------------ *
 * Solver                                                              *
 * ------------------------------------------------------------------ */

/** Was ein Streich-Schritt wegnimmt: je Feld eine Maske von Ziffern. */
export interface Streichung {
  feld: number;
  maske: number;
}

/**
 * Ein einzelner Schluss, wie ihn auch ein Mensch zieht. Der Solver reiht sie
 * aneinander, und ein gekaufter Tipp zeigt genau einen davon.
 *
 * `quelle` sind die Felder, aus denen der Schluss folgt – das Spiel hebt sie
 * hervor, damit man die Erklärung auf dem Brett nachvollziehen kann.
 */
export type Schritt =
  /** Stufe 1: In einer Einheit passt eine Ziffer nur noch in ein Feld. */
  | { art: 'versteckt'; stufe: 1; einheit: Einheit; feld: number; ziffer: number; quelle: number[] }
  /** Stufe 1: In ein Feld passt nur noch eine Ziffer. */
  | { art: 'nackt'; stufe: 1; feld: number; ziffer: number; quelle: number[] }
  /**
   * Stufe 2: In der Einheit `von` liegen alle Plätze einer Ziffer in der
   * Einheit `nach`. Dann steht sie dort in `von`, und im Rest von `nach`
   * fällt sie weg.
   */
  | {
      art: 'liegtIn';
      stufe: 2;
      ziffer: number;
      von: Einheit;
      nach: Einheit;
      weg: Streichung[];
      quelle: number[];
    }
  /**
   * Stufe 3: k Felder einer Einheit teilen sich genau k Ziffern (`nackt`),
   * oder k Ziffern passen nur in genau k Felder (`versteckt`).
   */
  | {
      art: 'gruppe';
      stufe: 3;
      versteckt: boolean;
      einheit: Einheit;
      felder: number[];
      ziffern: number[];
      weg: Streichung[];
      quelle: number[];
    }
  /**
   * Stufe 4: Eine Ziffer passt in k Zeilen nur in dieselben k Spalten (oder
   * umgekehrt). Dann belegt sie diese Spalten ganz, und dort fällt sie sonst
   * überall weg.
   */
  | {
      art: 'fisch';
      stufe: 4;
      ziffer: number;
      basis: 'zeile' | 'spalte';
      linien: number[];
      quer: number[];
      weg: Streichung[];
      quelle: number[];
    };

export type Stufe = 1 | 2 | 3 | 4;

/** Was der Solver über ein Gitter weiß, während er daran arbeitet. */
interface Lage {
  werte: number[];
  /** Je leeres Feld die Ziffern, die dort noch gehen; 0 bei gefüllten. */
  kand: number[];
}

/**
 * Baut die Lage aus den Ziffern auf dem Brett. `gestrichen` sind Kandidaten,
 * die schon bekannt wegfallen – etwa aus Tipps oder bezahlten Fehlern.
 */
function lageVon(werte: number[], gestrichen?: number[]): Lage {
  const kand = werte.map((w, feld) => {
    if (w) return 0;
    let maske = ALLE;
    for (const p of PARTNER[feld]) if (werte[p]) maske &= ~bit(werte[p]);
    return maske & ~(gestrichen?.[feld] ?? 0);
  });
  return { werte: [...werte], kand };
}

/** Je Feld die Ziffern, die dort noch gehen – für Tutorial und Prüfskript. */
export const kandidaten = (werte: number[], gestrichen?: number[]): number[] =>
  lageVon(werte, gestrichen).kand;

function setzen(lage: Lage, feld: number, ziffer: number) {
  lage.werte[feld] = ziffer;
  lage.kand[feld] = 0;
  for (const p of PARTNER[feld]) lage.kand[p] &= ~bit(ziffer);
}

function anwenden(lage: Lage, schritt: Schritt) {
  if (schritt.art === 'versteckt' || schritt.art === 'nackt') setzen(lage, schritt.feld, schritt.ziffer);
  else for (const { feld, maske } of schritt.weg) lage.kand[feld] &= ~maske;
}

/** Blöcke zuerst: Dort sucht man als Mensch am liebsten. */
const ARTEN: Art[] = ['block', 'zeile', 'spalte'];

const einheitenAlle = (): Einheit[] =>
  ARTEN.flatMap((art) => Array.from({ length: 9 }, (_, index) => ({ art, index })));

/** Die Felder einer Einheit, in die `ziffer` noch passt. */
const plaetze = (lage: Lage, felder: number[], ziffer: number) =>
  felder.filter((f) => lage.kand[f] & bit(ziffer));

const enthaelt = (lage: Lage, felder: number[], ziffer: number) =>
  felder.some((f) => lage.werte[f] === ziffer);

function kombinationen<T>(liste: T[], k: number): T[][] {
  const ergebnis: T[][] = [];
  const auswahl: T[] = [];
  const weiter = (ab: number) => {
    if (auswahl.length === k) {
      ergebnis.push([...auswahl]);
      return;
    }
    for (let i = ab; i <= liste.length - (k - auswahl.length); i++) {
      auswahl.push(liste[i]);
      weiter(i + 1);
      auswahl.pop();
    }
  };
  weiter(0);
  return ergebnis;
}

function einheitVon(art: Art, feld: number): Einheit {
  const index = art === 'zeile' ? zeileVon(feld) : art === 'spalte' ? spalteVon(feld) : blockVon(feld);
  return { art, index };
}

/** Stufe 2: Block in Zeile/Spalte und Zeile/Spalte in Block. */
function liegtIn(lage: Lage): Schritt | null {
  const paare: [Art, Art][] = [
    ['block', 'zeile'],
    ['block', 'spalte'],
    ['zeile', 'block'],
    ['spalte', 'block'],
  ];
  for (const [vonArt, nachArt] of paare) {
    for (let index = 0; index < 9; index++) {
      const von: Einheit = { art: vonArt, index };
      const felder = felderVon(von);
      for (let ziffer = 1; ziffer <= 9; ziffer++) {
        if (enthaelt(lage, felder, ziffer)) continue;
        const hier = plaetze(lage, felder, ziffer);
        if (hier.length < 2) continue;
        const nach = einheitVon(nachArt, hier[0]);
        if (!hier.every((f) => einheitVon(nachArt, f).index === nach.index)) continue;
        const eigene = new Set(felder);
        const weg = plaetze(lage, felderVon(nach), ziffer)
          .filter((f) => !eigene.has(f))
          .map((feld) => ({ feld, maske: bit(ziffer) }));
        if (weg.length) return { art: 'liegtIn', stufe: 2, ziffer, von, nach, weg, quelle: hier };
      }
    }
  }
  return null;
}

/** Stufe 3: nackte und versteckte Paare und Dreier, kleine Gruppen zuerst. */
function gruppen(lage: Lage): Schritt | null {
  for (let k = 2; k <= 3; k++) {
    for (const versteckt of [false, true]) {
      for (const einheit of einheitenAlle()) {
        const felder = felderVon(einheit);
        const leer = felder.filter((f) => !lage.werte[f]);
        if (leer.length <= k) continue;

        if (!versteckt) {
          for (const gruppe of kombinationen(leer, k)) {
            const maske = gruppe.reduce((m, f) => m | lage.kand[f], 0);
            if (popcount(maske) !== k) continue;
            const drin = new Set(gruppe);
            const weg = leer
              .filter((f) => !drin.has(f) && lage.kand[f] & maske)
              .map((feld) => ({ feld, maske: lage.kand[feld] & maske }));
            if (weg.length) {
              return {
                art: 'gruppe',
                stufe: 3,
                versteckt,
                einheit,
                felder: gruppe,
                ziffern: ziffernIn(maske),
                weg,
                quelle: gruppe,
              };
            }
          }
        } else {
          const offen = Array.from({ length: 9 }, (_, i) => i + 1).filter(
            (z) => !enthaelt(lage, felder, z),
          );
          for (const ziffern of kombinationen(offen, k)) {
            const orte = new Set(ziffern.flatMap((z) => plaetze(lage, leer, z)));
            if (orte.size !== k) continue;
            const maske = ziffern.reduce((m, z) => m | bit(z), 0);
            const gruppe = [...orte].sort((a, b) => a - b);
            const weg = gruppe
              .filter((f) => lage.kand[f] & ~maske)
              .map((feld) => ({ feld, maske: lage.kand[feld] & ~maske }));
            if (weg.length) {
              return {
                art: 'gruppe',
                stufe: 3,
                versteckt,
                einheit,
                felder: gruppe,
                ziffern,
                weg,
                quelle: gruppe,
              };
            }
          }
        }
      }
    }
  }
  return null;
}

/** Stufe 4: X-Wing (zwei Linien) und Schwertfisch (drei Linien). */
function fische(lage: Lage): Schritt | null {
  for (let k = 2; k <= 3; k++) {
    for (const basis of ['zeile', 'spalte'] as const) {
      const querArt = basis === 'zeile' ? 'spalte' : 'zeile';
      const querIndex = (f: number) => (basis === 'zeile' ? spalteVon(f) : zeileVon(f));
      for (let ziffer = 1; ziffer <= 9; ziffer++) {
        const kandidaten = Array.from({ length: 9 }, (_, i) => i).filter((i) => {
          const felder = EINHEITEN[basis][i];
          if (enthaelt(lage, felder, ziffer)) return false;
          const n = plaetze(lage, felder, ziffer).length;
          return n >= 2 && n <= k;
        });
        for (const linien of kombinationen(kandidaten, k)) {
          const quer = new Set(
            linien.flatMap((i) => plaetze(lage, EINHEITEN[basis][i], ziffer).map(querIndex)),
          );
          if (quer.size !== k) continue;
          const eigene = new Set(linien.flatMap((i) => EINHEITEN[basis][i]));
          const weg = [...quer]
            .flatMap((q) => plaetze(lage, EINHEITEN[querArt][q], ziffer))
            .filter((f) => !eigene.has(f))
            .map((feld) => ({ feld, maske: bit(ziffer) }));
          if (weg.length) {
            return {
              art: 'fisch',
              stufe: 4,
              ziffer,
              basis,
              linien,
              quer: [...quer].sort((a, b) => a - b),
              weg,
              quelle: linien.flatMap((i) => plaetze(lage, EINHEITEN[basis][i], ziffer)),
            };
          }
        }
      }
    }
  }
  return null;
}

/**
 * Der einfachste Schluss, der gerade möglich ist. `widerspruch` heißt: Ein
 * Feld hat keine Ziffer mehr, oder eine Ziffer keinen Platz in einer Einheit.
 */
function schritt(lage: Lage, hoechsteStufe: Stufe): Schritt | 'widerspruch' | null {
  for (let feld = 0; feld < FELDER; feld++) {
    if (!lage.werte[feld] && !lage.kand[feld]) return 'widerspruch';
  }

  // Versteckte Einzelne vor nackten: In einem Block nach dem einen Platz für
  // die 7 zu suchen, ist leichter, als für ein Feld alle Ziffern abzuhaken.
  for (const einheit of einheitenAlle()) {
    const felder = felderVon(einheit);
    for (let ziffer = 1; ziffer <= 9; ziffer++) {
      if (enthaelt(lage, felder, ziffer)) continue;
      const hier = plaetze(lage, felder, ziffer);
      if (hier.length === 0) return 'widerspruch';
      if (hier.length === 1) {
        return { art: 'versteckt', stufe: 1, einheit, feld: hier[0], ziffer, quelle: felder };
      }
    }
  }
  for (let feld = 0; feld < FELDER; feld++) {
    if (lage.werte[feld] || popcount(lage.kand[feld]) !== 1) continue;
    const quelle = PARTNER[feld].filter((p) => lage.werte[p]);
    return { art: 'nackt', stufe: 1, feld, ziffer: ziffernIn(lage.kand[feld])[0], quelle };
  }
  if (hoechsteStufe < 2) return null;

  const zwei = liegtIn(lage);
  if (zwei || hoechsteStufe < 3) return zwei;

  const drei = gruppen(lage);
  if (drei || hoechsteStufe < 4) return drei;

  return fische(lage);
}

export type Loesungsstand =
  /**
   * Eindeutig und ohne Raten lösbar. `stufe` ist der schwerste Kniff, der
   * gebraucht wurde; `kniffe` zählt die Schritte ab Stufe 2.
   */
  | { art: 'geloest'; werte: number[]; stufe: Stufe; kniffe: number }
  /** Mit den erlaubten Kniffen geht es nicht weiter – hier müsste man raten. */
  | { art: 'offen' }
  /** Die Vorgabe lässt keine Lösung zu. */
  | { art: 'leer' };

/**
 * Löst ein Rätsel durch Ausschluss. `hoechsteStufe` begrenzt die Kniffe:
 *
 *   1. Einzelne: Eine Ziffer passt in einer Zeile, Spalte oder einem Block nur
 *      noch in ein Feld – oder in ein Feld passt nur noch eine Ziffer.
 *   2. Liegen alle Plätze einer Ziffer in einem Block in derselben Zeile (oder
 *      Spalte), fällt sie im Rest dieser Zeile weg. Ebenso umgekehrt.
 *   3. Gruppen: Zwei oder drei Felder einer Einheit teilen sich genau so viele
 *      Ziffern – oder so viele Ziffern passen nur in genau diese Felder.
 *   4. X-Wing und Schwertfisch: Eine Ziffer passt in zwei (drei) Zeilen nur in
 *      dieselben zwei (drei) Spalten – dann fällt sie im Rest dieser Spalten weg.
 *
 * Es wird immer der einfachste mögliche Schritt genommen. Weil jeder Schritt
 * nur streicht, hängt die erreichte Stufe nicht von der Reihenfolge ab.
 */
export function loese(vorgabe: number[], hoechsteStufe: Stufe = 4): Loesungsstand {
  const lage = lageVon(vorgabe);
  for (let feld = 0; feld < FELDER; feld++) {
    const w = lage.werte[feld];
    if (w && PARTNER[feld].some((p) => lage.werte[p] === w)) return { art: 'leer' };
  }
  let stufe: Stufe = 1;
  let kniffe = 0;

  while (lage.werte.some((w) => !w)) {
    const naechster = schritt(lage, hoechsteStufe);
    if (naechster === 'widerspruch') return { art: 'leer' };
    if (!naechster) return { art: 'offen' };
    anwenden(lage, naechster);
    if (naechster.stufe > stufe) stufe = naechster.stufe;
    if (naechster.stufe >= 2) kniffe++;
  }
  return { art: 'geloest', werte: lage.werte, stufe, kniffe };
}

/**
 * Zählt die Lösungen durch stumpfes Durchsuchen – höchstens bis `grenze`. Die
 * Gegenprobe für Erzeuger und Prüfskript: Sie weiß nichts von den Kniffen und
 * kann ihnen darum nicht dieselben Fehler nachmachen.
 */
export function zaehleLoesungen(vorgabe: number[], grenze = 2): number {
  const werte = [...vorgabe];
  const zeile = Array<number>(9).fill(0);
  const spalte = Array<number>(9).fill(0);
  const block = Array<number>(9).fill(0);
  for (let feld = 0; feld < FELDER; feld++) {
    const w = werte[feld];
    if (!w) continue;
    const b = bit(w);
    if ((zeile[zeileVon(feld)] | spalte[spalteVon(feld)] | block[blockVon(feld)]) & b) return 0;
    zeile[zeileVon(feld)] |= b;
    spalte[spalteVon(feld)] |= b;
    block[blockVon(feld)] |= b;
  }
  let anzahl = 0;

  const suche = () => {
    if (anzahl >= grenze) return;
    // Das Feld mit den wenigsten Möglichkeiten zuerst – sonst dauert es ewig.
    let bestes = -1;
    let besteMaske = 0;
    let besteZahl = 10;
    for (let feld = 0; feld < FELDER; feld++) {
      if (werte[feld]) continue;
      const maske = ALLE & ~(zeile[zeileVon(feld)] | spalte[spalteVon(feld)] | block[blockVon(feld)]);
      const zahl = popcount(maske);
      if (zahl < besteZahl) {
        bestes = feld;
        besteMaske = maske;
        besteZahl = zahl;
        if (zahl <= 1) break;
      }
    }
    if (bestes < 0) {
      anzahl++;
      return;
    }
    for (const z of ziffernIn(besteMaske)) {
      const b = bit(z);
      werte[bestes] = z;
      zeile[zeileVon(bestes)] |= b;
      spalte[spalteVon(bestes)] |= b;
      block[blockVon(bestes)] |= b;
      suche();
      zeile[zeileVon(bestes)] &= ~b;
      spalte[spalteVon(bestes)] &= ~b;
      block[blockVon(bestes)] &= ~b;
      werte[bestes] = 0;
      if (anzahl >= grenze) return;
    }
  };

  suche();
  return anzahl;
}

/* ------------------------------------------------------------------ *
 * Was das Spiel beim Spielen braucht                                  *
 * ------------------------------------------------------------------ */

/** Wie ein Rätsel ohne Sieg zu Ende ging. */
export type Ende = 'verloren' | 'aufgegeben';

export type Loesungsweg = 'alles' | 'schritte';

/** Der Stand eines einzelnen Rätsels, so wie er gespeichert wird. */
export interface Partie {
  /**
   * Die eingetragenen Ziffern, 0 für leer. Vorgaben stehen hier nicht drin,
   * und falsche gibt es nicht – eine falsche Eingabe wird nie eingetragen.
   */
  ziffern: number[];
  /** Notizen je Feld als Maske, Bit z-1 für die Ziffer z. */
  notizen: number[];
  /**
   * Ziffern, die je Feld sicher wegfallen, weil ein Tipp sie gestrichen hat
   * oder weil sie dort schon einmal falsch waren. Der Solver rechnet bei
   * Tipps mit ihnen; im Rad bleiben sie wählbar.
   */
  gestrichen: number[];
  leben: number;
  /** Wie viele Tipps gekauft wurden. */
  tipps: number;
  ende: Ende | null;
  /**
   * Wie nach einem Ende ohne Sieg die Lösung gezeigt wird: alles auf einmal
   * oder Schritt für Schritt mit Erklärung. `null`, solange nicht gewählt.
   */
  loesungsweg: Loesungsweg | null;
}

/** Die volle Punktzahl je Schwierigkeit – wie bei Waudoku. */
export const PUNKTE: Record<Schwierigkeit, number> = { leicht: 100, mittel: 200, schwer: 400 };

/** Jedes verlorene Leben kostet ein Viertel der vollen Punktzahl. */
export const abzugJeLeben = (schwierigkeit: Schwierigkeit): number => PUNKTE[schwierigkeit] / 4;

export const moeglichePunkte = (raetsel: Raetsel, partie: Partie): number =>
  Math.max(
    0,
    PUNKTE[raetsel.schwierigkeit] - (LEBEN - partie.leben) * abzugJeLeben(raetsel.schwierigkeit),
  );

const leer = () => Array<number>(FELDER).fill(0);

export const neuePartie = (): Partie => ({
  ziffern: leer(),
  notizen: leer(),
  gestrichen: leer(),
  leben: LEBEN,
  tipps: 0,
  ende: null,
  loesungsweg: null,
});

/**
 * Macht aus einem geladenen Stand eine gültige Partie. Passt er nicht zum
 * Rätsel, wird neu angefangen statt abzustürzen; einzelne kaputte Werte werden
 * zu leeren Feldern.
 */
export function partieLaden(raetsel: Raetsel, roh: unknown): Partie {
  const p = roh as (Partial<Partie> & Record<string, unknown>) | null;
  if (!p || !Array.isArray(p.ziffern) || p.ziffern.length !== FELDER) return neuePartie();
  const vorgabe = vorgabeVon(raetsel);
  const loesung = loesungVon(raetsel);
  const maskenListe = (liste: unknown) =>
    Array.isArray(liste) && liste.length === FELDER
      ? liste.map((m, feld) =>
          typeof m === 'number' && Number.isInteger(m) && !vorgabe[feld] ? m & ALLE : 0,
        )
      : leer();

  // Eine Ziffer kann nur stehen, wo sie hingehört – falsche werden nie eingetragen.
  const ziffern = p.ziffern.map((z, feld) => (!vorgabe[feld] && z === loesung[feld] ? z : 0));
  const notizen = maskenListe(p.notizen).map((m, feld) => (ziffern[feld] ? 0 : m));
  // Die Lösungsziffer kann nie gestrichen sein.
  const gestrichen = maskenListe(p.gestrichen).map((m, feld) => m & ~bit(loesung[feld]));

  const zahl = (wert: unknown, standard: number, max: number) =>
    typeof wert === 'number' && Number.isInteger(wert) ? Math.min(Math.max(wert, 0), max) : standard;

  const ende = p.ende === 'verloren' || p.ende === 'aufgegeben' ? p.ende : null;
  const loesungsweg =
    ende && (p.loesungsweg === 'alles' || p.loesungsweg === 'schritte') ? p.loesungsweg : null;

  return {
    ziffern,
    notizen,
    gestrichen,
    leben: zahl(p.leben, LEBEN, LEBEN),
    tipps: zahl(p.tipps, 0, Number.MAX_SAFE_INTEGER),
    ende,
    loesungsweg,
  };
}

/** Vorgabe und Eingaben zusammen: was auf dem Brett steht. */
export function brett(raetsel: Raetsel, partie: Partie): number[] {
  const vorgabe = vorgabeVon(raetsel);
  return vorgabe.map((v, feld) => v || partie.ziffern[feld]);
}

export type Status = 'laeuft' | 'gewonnen' | Ende;

export function status(raetsel: Raetsel, partie: Partie): Status {
  if (partie.ende) return partie.ende;
  return brett(raetsel, partie).every(Boolean) ? 'gewonnen' : 'laeuft';
}

/** Die Punkte, die ein beendetes Rätsel einbringt. Nur ein Sieg zählt. */
export const punkte = (raetsel: Raetsel, partie: Partie): number =>
  status(raetsel, partie) === 'gewonnen' ? moeglichePunkte(raetsel, partie) : 0;

/**
 * Ziffern, die schon alle neunmal auf dem Brett stehen. Nur sie blendet das
 * Rad ab. Was in Zeile, Spalte oder Block schon steht, bleibt wählbar: Das
 * selbst zu sehen, ist das Spiel – im Test machte das Abblenden es zu leicht.
 */
export function fertigeZiffern(raetsel: Raetsel, partie: Partie): number {
  const anzahl = Array<number>(10).fill(0);
  for (const w of brett(raetsel, partie)) anzahl[w]++;
  let maske = 0;
  for (let z = 1; z <= 9; z++) if (anzahl[z] === 9) maske |= bit(z);
  return maske;
}

export type Ergebnis = 'gesetzt' | 'fehler' | 'nichts';

export interface Zug {
  partie: Partie;
  ergebnis: Ergebnis;
}

/** Trägt eine Ziffer ein und räumt sie aus den Notizen ringsum. */
function eintragen(partie: Partie, feld: number, ziffer: number): Partie {
  const ziffern = [...partie.ziffern];
  const notizen = [...partie.notizen];
  ziffern[feld] = ziffer;
  notizen[feld] = 0;
  for (const p of PARTNER[feld]) notizen[p] &= ~bit(ziffer);
  return { ...partie, ziffern, notizen };
}

/**
 * Eine bestätigte Eingabe im Schreibmodus. Geprüft wird gegen die Lösung: Weil
 * es genau eine gibt, ist eine andere Ziffer sicher falsch, auch wenn sie
 * gerade keiner Regel widerspricht. Eine falsche Ziffer kostet ein Leben und
 * wird nicht eingetragen – welche richtig wäre, verrät das Spiel nicht. Sie
 * gilt danach in diesem Feld als gestrichen.
 */
export function zifferSetzen(raetsel: Raetsel, partie: Partie, feld: number, ziffer: number): Zug {
  if (status(raetsel, partie) !== 'laeuft') return { partie, ergebnis: 'nichts' };
  if (vorgabeVon(raetsel)[feld] || partie.ziffern[feld]) return { partie, ergebnis: 'nichts' };

  if (loesungVon(raetsel)[feld] === ziffer) {
    return { partie: eintragen(partie, feld, ziffer), ergebnis: 'gesetzt' };
  }

  const gestrichen = [...partie.gestrichen];
  const notizen = [...partie.notizen];
  gestrichen[feld] |= bit(ziffer);
  notizen[feld] &= ~bit(ziffer);
  const neu = { ...partie, gestrichen, notizen };
  return {
    partie: partie.leben > 0 ? { ...neu, leben: partie.leben - 1 } : { ...neu, ende: 'verloren' },
    ergebnis: 'fehler',
  };
}

/** Notiz an oder aus. Auf gefüllten Feldern passiert nichts. */
export function notizUmschalten(raetsel: Raetsel, partie: Partie, feld: number, ziffer: number): Partie {
  if (status(raetsel, partie) !== 'laeuft') return partie;
  if (brett(raetsel, partie)[feld]) return partie;
  const notizen = [...partie.notizen];
  notizen[feld] ^= bit(ziffer);
  return { ...partie, notizen };
}

export function notizenLeeren(raetsel: Raetsel, partie: Partie, feld: number): Partie {
  if (status(raetsel, partie) !== 'laeuft' || !partie.notizen[feld]) return partie;
  const notizen = [...partie.notizen];
  notizen[feld] = 0;
  return { ...partie, notizen };
}

export function aufgeben(raetsel: Raetsel, partie: Partie): Partie {
  return status(raetsel, partie) === 'laeuft' ? { ...partie, ende: 'aufgegeben' } : partie;
}

/** Die Felder, die nach dem Ende auf einmal aufgedeckt werden, von oben nach unten. */
export function aufgedeckt(raetsel: Raetsel, partie: Partie): number[] {
  if (!partie.ende || partie.loesungsweg !== 'alles') return [];
  return brett(raetsel, partie).flatMap((w, feld) => (w ? [] : [feld]));
}

/* ------------------------------------------------------------------ *
 * Tipps                                                               *
 * ------------------------------------------------------------------ */

export type Hinweis =
  | Schritt
  /**
   * In den Notizen eines Feldes fehlt die Ziffer, die dort hingehört. Ohne
   * diese Korrektur führte jeder weitere Schluss des Spielers in die Irre.
   */
  | { art: 'falscheNotiz'; stufe: 0; feld: number; ziffer: number; quelle: number[] }
  /** Notnagel, falls die Kniffe nichts finden. Sollte nie vorkommen. */
  | { art: 'verraten'; stufe: 0; feld: number; ziffer: number; quelle: number[] };

/**
 * Der nächste Schluss vom Stand des Spielers aus – der einfachste, den der
 * Solver kennt. Als bekannt gilt, was auf dem Brett steht, und was gestrichen
 * ist. Die Notizen des Spielers zählen nicht als Wissen: Viele notieren nur
 * hier und da etwas, und eine fehlende Notiz heißt nicht "geht nicht".
 */
export function naechsterHinweis(raetsel: Raetsel, partie: Partie): Hinweis {
  const loesung = loesungVon(raetsel);
  const werte = brett(raetsel, partie);

  const falsch = werte.findIndex(
    (w, feld) => !w && partie.notizen[feld] && !(partie.notizen[feld] & bit(loesung[feld])),
  );
  if (falsch >= 0) {
    return { art: 'falscheNotiz', stufe: 0, feld: falsch, ziffer: loesung[falsch], quelle: [falsch] };
  }

  const lage = lageVon(werte, partie.gestrichen);
  const gefunden = schritt(lage, 4);
  if (gefunden && gefunden !== 'widerspruch') return gefunden;

  const fehlt = Math.max(0, werte.findIndex((w) => !w));
  return { art: 'verraten', stufe: 0, feld: fehlt, ziffer: loesung[fehlt], quelle: [fehlt] };
}

/**
 * Trägt einen Schluss ein. Eine gefundene Ziffer wird gesetzt. Streicht er
 * Kandidaten, merkt sich die Partie das; damit man es auch sieht, bekommen die
 * betroffenen Felder ohne Notizen ihre noch möglichen Ziffern als Notiz, und
 * aus vorhandenen Notizen fällt das Gestrichene heraus.
 */
export function hinweisAnwenden(raetsel: Raetsel, partie: Partie, hinweis: Hinweis): Partie {
  switch (hinweis.art) {
    case 'versteckt':
    case 'nackt':
    case 'verraten':
      return eintragen(partie, hinweis.feld, hinweis.ziffer);
    case 'falscheNotiz': {
      const notizen = [...partie.notizen];
      notizen[hinweis.feld] |= bit(hinweis.ziffer);
      return { ...partie, notizen };
    }
    default: {
      const gestrichen = [...partie.gestrichen];
      for (const { feld, maske } of hinweis.weg) gestrichen[feld] |= maske;
      const lage = lageVon(brett(raetsel, partie), gestrichen);
      const notizen = [...partie.notizen];
      const zeigen = new Set([
        ...hinweis.weg.map((w) => w.feld),
        ...(hinweis.art === 'gruppe' ? hinweis.felder : []),
      ]);
      for (const feld of zeigen) {
        notizen[feld] = notizen[feld] ? notizen[feld] & lage.kand[feld] : lage.kand[feld];
      }
      return { ...partie, gestrichen, notizen };
    }
  }
}

/** Ein Tipp kostet ein Leben und trägt den Schluss gleich ein. */
export function tippKaufen(
  raetsel: Raetsel,
  partie: Partie,
): { partie: Partie; hinweis: Hinweis } | null {
  if (status(raetsel, partie) !== 'laeuft' || partie.leben < 1) return null;
  const hinweis = naechsterHinweis(raetsel, partie);
  const neu = hinweisAnwenden(raetsel, partie, hinweis);
  return { partie: { ...neu, leben: partie.leben - 1, tipps: partie.tipps + 1 }, hinweis };
}

export function loesungswegWaehlen(partie: Partie, weg: Loesungsweg): Partie {
  return partie.ende ? { ...partie, loesungsweg: weg } : partie;
}

/** Steht im Lernweg schon jede Ziffer? */
export const lernwegFertig = (raetsel: Raetsel, partie: Partie): boolean =>
  brett(raetsel, partie).every(Boolean);

/**
 * Ein Schritt im Lernweg: derselbe Schluss wie bei einem Tipp, nur kostenlos.
 * Er setzt beim Brett an, wie der Spieler es hinterlassen hat. Das Rätsel
 * bleibt verloren oder aufgegeben, auch wenn am Ende alles ausgefüllt ist.
 */
export function lernSchritt(
  raetsel: Raetsel,
  partie: Partie,
): { partie: Partie; hinweis: Hinweis } | null {
  if (!partie.ende || partie.loesungsweg !== 'schritte' || lernwegFertig(raetsel, partie)) {
    return null;
  }
  const hinweis = naechsterHinweis(raetsel, partie);
  return { partie: hinweisAnwenden(raetsel, partie, hinweis), hinweis };
}

/** Die Felder, die ein Tipp verändert – zum Hervorheben auf dem Brett. */
export function hinweisZiele(hinweis: Hinweis): number[] {
  switch (hinweis.art) {
    case 'versteckt':
    case 'nackt':
    case 'verraten':
    case 'falscheNotiz':
      return [hinweis.feld];
    default:
      return hinweis.weg.map((w) => w.feld);
  }
}

/** Wo ein Tipp eine Ziffer einträgt, falls er das tut. */
export function hinweisZiffer(hinweis: Hinweis): { feld: number; ziffer: number } | null {
  return hinweis.art === 'versteckt' || hinweis.art === 'nackt' || hinweis.art === 'verraten'
    ? { feld: hinweis.feld, ziffer: hinweis.ziffer }
    : null;
}

const BLOCK_NAMEN = [
  'oben links',
  'oben in der Mitte',
  'oben rechts',
  'links in der Mitte',
  'in der Mitte',
  'rechts in der Mitte',
  'unten links',
  'unten in der Mitte',
  'unten rechts',
];

const ZAHLWORT = ['null', 'eins', 'zwei', 'drei'];

function aufzaehlen(teile: string[]): string {
  if (teile.length <= 1) return teile.join('');
  return `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`;
}

const name = (e: Einheit) =>
  e.art === 'zeile'
    ? `Zeile ${e.index + 1}`
    : e.art === 'spalte'
      ? `Spalte ${e.index + 1}`
      : `Block ${BLOCK_NAMEN[e.index]}`;

/** "in Zeile 3", "im Block oben links". */
const inName = (e: Einheit) => (e.art === 'block' ? `im ${name(e)}` : `in ${name(e)}`);

const gross = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const ort = (feld: number) => `Zeile ${zeileVon(feld) + 1}, Spalte ${spalteVon(feld) + 1}`;

/** Erklärt einen Tipp in einem oder zwei Sätzen. */
export function hinweisText(hinweis: Hinweis): string {
  switch (hinweis.art) {
    case 'falscheNotiz':
      return (
        `In deinen Notizen für ${ort(hinweis.feld)} fehlt die ${hinweis.ziffer} – sie lässt ` +
        'sich dort nicht ausschließen. Sie steht jetzt wieder drin.'
      );

    case 'verraten':
      return `In ${ort(hinweis.feld)} gehört die ${hinweis.ziffer}.`;

    case 'versteckt':
      return (
        `${gross(inName(hinweis.einheit))} passt die ` +
        `${hinweis.ziffer} nur noch in ein Feld – dort steht sie.`
      );

    case 'nackt':
      return (
        `In ${ort(hinweis.feld)} ist nur noch die ${hinweis.ziffer} möglich – alle anderen ` +
        'Ziffern stehen schon in derselben Zeile, Spalte oder demselben Block oder sind dort ' +
        'ausgeschlossen.'
      );

    case 'liegtIn': {
      const { von, nach, ziffer } = hinweis;
      const diese = { zeile: 'dieser Zeile', spalte: 'dieser Spalte', block: 'dieses Blocks' };
      const rest = { zeile: 'der Zeile', spalte: 'der Spalte', block: 'des Blocks' };
      return (
        `${gross(inName(von))} passt die ${ziffer} nur in die markierten Felder, und die liegen ` +
        `alle ${inName(nach)}. Die ${ziffer} ${diese[nach.art]} steht also dort – im Rest ` +
        `${rest[nach.art]} fällt sie weg.`
      );
    }

    case 'gruppe': {
      const zahl = ZAHLWORT[hinweis.felder.length] ?? String(hinweis.felder.length);
      const ziffern = aufzaehlen(hinweis.ziffern.map(String));
      const wo = inName(hinweis.einheit);
      if (!hinweis.versteckt) {
        return (
          `Die ${zahl} markierten Felder ${wo} können nur ${ziffern} enthalten. Diese ${zahl} ` +
          `Ziffern verteilen sich also auf sie – in den übrigen Feldern ${wo} fallen sie weg.`
        );
      }
      return (
        `${gross(wo)} passen ${ziffern} nur in die ${zahl} ` +
        'markierten Felder. Dort ist also kein Platz für andere Ziffern – die fallen weg.'
      );
    }

    case 'fisch': {
      const { ziffer, basis, linien, quer } = hinweis;
      const basisName = basis === 'zeile' ? 'Zeilen' : 'Spalten';
      const querName = basis === 'zeile' ? 'Spalten' : 'Zeilen';
      return (
        `In den ${basisName} ${aufzaehlen(linien.map((i) => String(i + 1)))} passt die ${ziffer} ` +
        `nur in die ${querName} ${aufzaehlen(quer.map((i) => String(i + 1)))}. In diesen ` +
        `${querName} steht die ${ziffer} also nur in den ${basisName} ${aufzaehlen(linien.map((i) => String(i + 1)))} – ` +
        'in ihren übrigen Feldern fällt sie weg.'
      );
    }
  }
}
