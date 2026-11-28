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

export function solutionFor(puzzle: number, length: WordLength = 5): string {
  const list = SOLUTIONS[length];
  // Modulo läuft irgendwann einmal um; negative Tage (vor EPOCH) werden dabei
  // ebenfalls sauber abgebildet.
  const index = ((puzzle % list.length) + list.length) % list.length;
  return list[index];
}
