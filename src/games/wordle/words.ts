import solutions from './solutions.json';
import valid from './valid.json';
import solutions6 from './solutions6.json';
import valid6 from './valid6.json';
import solutions7 from './solutions7.json';
import valid7 from './valid7.json';

/**
 * Fünf Buchstaben: Wortlisten aus dem MIT-lizenzierten Projekt wordle-de
 * (https://github.com/wordle-de/wordle-de.github.io), ergänzt um weitere
 * zulässige Rateworte aus der Wortliste von davidak. Die Lösungsliste ist
 * kuratiert und enthält auch Verben und Eigenschaftswörter.
 *
 * Sechs und sieben Buchstaben: Dafür gibt es keine kuratierte Liste. Die
 * Lösungen sind geläufige Hauptwörter, erlaubt sind alle Beugungsformen –
 * Herkunft und Auswahl in scripts/build-words.mjs.
 *
 * Keine Lösung enthält Umlaute oder ß – deshalb kommt die Tastatur mit A–Z aus.
 */
export const WORD_LENGTHS = [5, 6, 7] as const;
export type WordLength = (typeof WORD_LENGTHS)[number];

const SOLUTIONS: Record<WordLength, string[]> = { 5: solutions, 6: solutions6, 7: solutions7 };

/** Gegenstück zu `packSorted` in scripts/build-words.mjs. */
function unpackSorted(packed: string): string[] {
  const words: string[] = [];
  let previous = '';
  for (const [, shared, rest] of packed.matchAll(/(\d)([A-Z]+)/g)) {
    previous = previous.slice(0, Number(shared)) + rest;
    words.push(previous);
  }
  return words;
}

const VALID_SOURCES: Record<WordLength, () => string[]> = {
  5: () => valid,
  6: () => unpackSorted(valid6),
  7: () => unpackSorted(valid7),
};

/** Erst beim ersten Raten mit der Länge entpacken – wer nur fünf spielt, zahlt nichts. */
const validCache: Partial<Record<WordLength, Set<string>>> = {};

function validWords(length: WordLength): Set<string> {
  return (validCache[length] ??= new Set(VALID_SOURCES[length]()));
}

export const MAX_GUESSES = 6;

/** Tag 0 des Rätsels. Ab hier läuft die Liste der Tageswörter durch. */
const EPOCH = Date.UTC(2026, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;

export function isWordLength(value: unknown): value is WordLength {
  return (WORD_LENGTHS as readonly unknown[]).includes(value);
}

export function isValidGuess(word: string): boolean {
  const upper = word.toUpperCase();
  return isWordLength(upper.length) && validWords(upper.length).has(upper);
}

/** Fortlaufende Rätselnummer für ein Datum – lokale Zeit, nicht UTC. */
export function puzzleNumber(date = new Date()): number {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor((local - EPOCH) / DAY_MS);
}

/**
 * Welche Länge das Rätsel eines Tages hat: ausgelost, aber fest an der
 * Rätselnummer, damit alle Profile und Geräte dasselbe Wort bekommen.
 */
export function lengthFor(puzzle: number): WordLength {
  // Ein kleiner Integer-Mischer (aus murmur3); aufeinanderfolgende Nummern
  // landen so unabhängig voneinander auf einer der drei Längen.
  let h = Math.imul(puzzle ^ 0x5bd1e995, 0x9e3779b1);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return WORD_LENGTHS[(h >>> 0) % WORD_LENGTHS.length];
}

/**
 * Wie viele Tage mit dieser Länge es vor `puzzle` schon gab (ab EPOCH; davor
 * negativ gezählt). So rückt jede Liste nur an ihren eigenen Tagen weiter
 * und wiederholt sich erst, wenn sie ganz durch ist.
 */
function daysWithLength(puzzle: number, length: WordLength): number {
  let count = 0;
  if (puzzle >= 0) {
    for (let p = 0; p < puzzle; p++) if (lengthFor(p) === length) count++;
  } else {
    for (let p = puzzle; p < 0; p++) if (lengthFor(p) === length) count--;
  }
  return count;
}

export function solutionFor(puzzle: number, length: WordLength = lengthFor(puzzle)): string {
  const list = SOLUTIONS[length];
  // Fünf Buchstaben zählen weiter mit der Rätselnummer, wie vor dem Auslosen:
  // An einem Fünfer-Tag kommt dasselbe Wort wie bisher, und ein am
  // Umstellungstag begonnenes Rätsel behält seine Lösung.
  const position = length === 5 ? puzzle : daysWithLength(puzzle, length);
  const index = ((position % list.length) + list.length) % list.length;
  return list[index];
}

/**
 * Lösung zu einem schon begonnenen Rätsel. Bis zum Auslosen hatte jedes Rätsel
 * fünf Buchstaben; wer am Umstellungstag schon geraten hat, spielt sein Wort
 * zu Ende, statt mitten im Rätsel ein anderes zu bekommen.
 */
export function solutionForGuesses(puzzle: number, guesses: string[]): string {
  const started = guesses[0]?.length;
  return solutionFor(puzzle, isWordLength(started) ? started : lengthFor(puzzle));
}
