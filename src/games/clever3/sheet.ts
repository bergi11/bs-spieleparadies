/**
 * Statische Daten des Spielblatts von Clever hoch drei.
 *
 * Ausgelesen aus der englischen Anleitung (inoffizielle Übersetzung, als PDF
 * vorgelegt) – Herkunft und Annahmen stehen in `docs/clever-hoch-drei.md`.
 * Hier stehen nur Zahlen und Formen, keine Regeln: die liegen in `logic.ts`.
 */

import type { Titel } from '../clever-shared/wuerfel';

/** Die fünf Farbbereiche, in der Reihenfolge des Blattes. */
export type Bereich = 'gelb' | 'tuerkis' | 'blau' | 'braun' | 'pink';

export const BEREICHE: Bereich[] = ['gelb', 'tuerkis', 'blau', 'braun', 'pink'];

export const BEREICH_NAME: Record<Bereich, string> = {
  gelb: 'Gelb',
  tuerkis: 'Türkis',
  blau: 'Blau',
  braun: 'Braun',
  pink: 'Pink',
};

/**
 * Was ein Bonusfeld auslöst.
 * - `frage`: sofort einzulösender ?-Bonus in der genannten Farbe. `schwarz`
 *   heißt: Farbe frei wählbar.
 * - `neuwurf` / `beliebig` / `extra`: kreisen das nächste Feld der jeweiligen
 *   Aktionsleiste ein. `beliebig` ist „Beliebige Zahl“, `extra` das „+1“.
 * - `kreuz`: ein weiteres türkises Kreuz in der Spalte dieser Zahl. Kommt
 *   nicht vom Blatt, sondern von gleichen Würfeln (siehe `logic.ts`).
 */
export type Bonus =
  | { art: 'frage'; farbe: Bereich | 'schwarz' }
  | { art: 'neuwurf' }
  | { art: 'beliebig' }
  | { art: 'extra' }
  | { art: 'fuchs' }
  | { art: 'kreuz'; wert: number };

const f = (farbe: Bereich | 'schwarz'): Bonus => ({ art: 'frage', farbe });
const neuwurf: Bonus = { art: 'neuwurf' };
const beliebig: Bonus = { art: 'beliebig' };
const extra: Bonus = { art: 'extra' };
const fuchs: Bonus = { art: 'fuchs' };

// --------------------------------------------------------------------- Runden

/** Solo wird über sechs Runden gespielt. */
export const RUNDEN = 6;

/** Boni zu Rundenbeginn. Ab Runde 5 gibt es keine mehr. */
export const RUNDEN_BONI: (Bonus | null)[] = [neuwurf, extra, beliebig, f('schwarz'), null, null];

// ----------------------------------------------------------------------- Gelb

/**
 * 3 Reihen mit den Zahlen 1 bis 6. Spalte = Zahl − 1. Als aktiver Spieler
 * kreuzt man in der Reihe des Wurfs (I, II, III), als passiver nur graue Felder.
 */
export const GELB_REIHEN = 3;
export const GELB_SPALTEN = 6;

export const GELB_GRAU: boolean[][] = [
  [false, false, false, false, true, true],
  [false, false, true, true, false, false],
  [true, true, false, false, false, false],
];

/**
 * Boni zwischen zwei Reihen: `[0]` liegt zwischen Reihe I und II, `[1]`
 * zwischen II und III. Ausgelöst, sobald das Feld darüber und darunter
 * angekreuzt sind.
 */
export const GELB_BONI: (Bonus | null)[][] = [
  [neuwurf, beliebig, f('pink'), extra, f('tuerkis'), fuchs],
  [beliebig, f('tuerkis'), f('blau'), f('braun'), f('gelb'), extra],
];

/** Punkte je Reihe nach Anzahl der Kreuze (Index = Anzahl). */
export const GELB_PUNKTE = [0, 2, 6, 12, 20, 30, 42];

// --------------------------------------------------------------------- Türkis

/** 5 Reihen mit den Zahlen 1 bis 6, Spalte = Zahl − 1. */
export const TUERKIS_REIHEN = 5;
export const TUERKIS_SPALTEN = 6;

/**
 * Wie viele Felder je Reihe türkis hinterlegt sind, von links gezählt. Das
 * ergibt die Treppe auf dem Blatt; die Spalten lesen sich daraus ab.
 */
export const TUERKIS_FARBIG = [6, 5, 3, 2, 1];

/** Bonus am Ende einer Reihe, sobald alle ihre türkisen Felder gekreuzt sind. */
export const TUERKIS_REIHEN_BONI: (Bonus | null)[] = [fuchs, extra, f('braun'), f('tuerkis'), null];

/** Bonus unter einer Spalte, sobald alle ihre türkisen Felder gekreuzt sind. */
export const TUERKIS_SPALTEN_BONI: Bonus[] = [
  f('braun'),
  f('pink'),
  f('gelb'),
  beliebig,
  f('blau'),
  neuwurf,
];

/** Punkte je Reihe nach Anzahl der Kreuze. */
export const TUERKIS_PUNKTE = [0, 1, 3, 6, 10, 15, 21];

// ----------------------------------------------------------------------- Blau

/** Je Seite 6 Felder, vom vorgedruckten Mittelfeld nach außen. */
export const BLAU_FELDER = 6;
export const BLAU_MITTE = 7;

/** Punkte über einem Feld, von innen nach außen – auf beiden Seiten gleich. */
export const BLAU_PUNKTE = [3, 6, 9, 13, 17, 22];

/** Boni unter den Feldern, von innen nach außen. */
export const BLAU_BONI_LINKS: (Bonus | null)[] = [null, beliebig, f('gelb'), null, f('pink'), extra];
export const BLAU_BONI_RECHTS: (Bonus | null)[] = [null, neuwurf, f('braun'), null, f('tuerkis'), fuchs];

/** Zusatzpunkte für jede eingetragene Zahl bis 4 und ab 10. */
export const BLAU_RAND_PUNKTE = 4;
export const BLAU_RAND_UNTEN = 4;
export const BLAU_RAND_OBEN = 10;

// ---------------------------------------------------------------------- Braun

/** 12 Felder, auf dem Blatt in vier Dreiergruppen. */
export const BRAUN_ZAHLEN = [1, 5, 3, 4, 2, 6, 4, 5, 2, 1, 6, 3];

/** Bonus zwischen Feld i und i+1. */
export const BRAUN_BONI: Record<number, Bonus> = {
  0: beliebig,
  1: f('pink'),
  3: neuwurf,
  4: f('tuerkis'),
  6: extra,
  7: f('blau'),
  9: f('gelb'),
  10: fuchs,
};

/** Punkte nach Anzahl der Kreuze. */
export const BRAUN_PUNKTE = [0, 2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 90];

// ----------------------------------------------------------------------- Pink

/**
 * 12 Felder. Im ersten wird immer der halbe Wert eingetragen, es hat weder
 * Faktor noch Bonus. Danach wählt man je Feld: halber Wert und Bonus, oder
 * Wert mal Faktor ohne Bonus.
 */
export const PINK_FAKTOR: (number | null)[] = [null, 1, 2, 2, 1, 2, 2, 1, 3, 2, 2, 3];

export const PINK_BONI: (Bonus | null)[] = [
  null,
  neuwurf,
  f('blau'),
  extra,
  beliebig,
  f('gelb'),
  f('braun'),
  neuwurf,
  fuchs,
  f('blau'),
  f('tuerkis'),
  f('schwarz'),
];

// ------------------------------------------------------------- Aktionsleisten

export type Aktion = 'neuwurf' | 'beliebig' | 'extra';

export const AKTION_LAENGE = 7;

/**
 * Die Felder der Leiste „Beliebige Zahl“. Steht eine Zahl darin, darf das Feld
 * nur für genau diese Zahl verwendet werden; `null` ist ein „?“.
 */
export const BELIEBIG_FELDER: (number | null)[] = [3, 4, 5, 6, null, null, null];

/** Bonus am Ende einer Leiste, sobald ihr letztes Feld eingekreist ist. */
export const AKTION_ENDBONUS: Record<Aktion, Bonus> = {
  neuwurf: fuchs,
  beliebig: f('pink'),
  extra: f('braun'),
};

// ------------------------------------------------------------------- Endtitel

export const TITEL: Titel[] = [
  { ab: 450, text: 'Clever hoch drei!' },
  { ab: 420, text: 'Schön UND schlau!' },
  { ab: 390, text: 'Hallo, Mr. Hawking!' },
  { ab: 360, text: 'Nach den Sternen greifen.' },
  { ab: 330, text: 'Ganz schön clever!' },
  { ab: 300, text: 'Du bist ein Wunderkind.' },
  { ab: 270, text: 'Es geht aufwärts.' },
  { ab: 240, text: 'Gar nicht so übel.' },
  { ab: 210, text: 'Da geht noch was.' },
  { ab: 180, text: 'Einfach Pech gehabt.' },
  { ab: Number.NEGATIVE_INFINITY, text: 'Reden wir über etwas anderes…' },
];
