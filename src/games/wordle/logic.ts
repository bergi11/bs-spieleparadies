import { MAX_GUESSES, WORD_LENGTHS, isWordLength, solutionFor, type WordLength } from './words';

export type Mark = 'correct' | 'present' | 'absent';

/**
 * Bewertet einen Rateversuch. Doppelte Buchstaben brauchen zwei Durchgänge:
 * erst die exakten Treffer markieren, danach die verbleibenden Buchstaben
 * aus dem Vorrat bedienen. Sonst bekäme "OTTER" gegen "ORTEN" ein zweites
 * gelbes T, das es gar nicht gibt.
 */
export function evaluate(guess: string, solution: string): Mark[] {
  const marks: Mark[] = Array(solution.length).fill('absent');
  const pool = new Map<string, number>();

  for (let i = 0; i < solution.length; i++) {
    if (guess[i] === solution[i]) marks[i] = 'correct';
    else pool.set(solution[i], (pool.get(solution[i]) ?? 0) + 1);
  }

  for (let i = 0; i < solution.length; i++) {
    if (marks[i] === 'correct') continue;
    const left = pool.get(guess[i]) ?? 0;
    if (left > 0) {
      marks[i] = 'present';
      pool.set(guess[i], left - 1);
    }
  }

  return marks;
}

const RANK: Record<Mark, number> = { absent: 0, present: 1, correct: 2 };

/** Bester bisher erreichter Status je Buchstabe – für die Tastaturfarben. */
export function letterStates(guesses: string[], solution: string): Record<string, Mark> {
  const states: Record<string, Mark> = {};
  for (const guess of guesses) {
    const marks = evaluate(guess, solution);
    for (let i = 0; i < guess.length; i++) {
      const current = states[guess[i]];
      if (!current || RANK[marks[i]] > RANK[current]) states[guess[i]] = marks[i];
    }
  }
  return states;
}

/** Ergebnis als Emoji-Raster – zum Teilen im Chat. */
export function shareText(puzzle: number, guesses: string[], solution: string, won: boolean): string {
  const rows = guesses.map((guess) =>
    evaluate(guess, solution)
      .map((mark) => (mark === 'correct' ? '🟩' : mark === 'present' ? '🟨' : '⬛'))
      .join(''),
  );
  const score = won ? `${guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  // Fünf Buchstaben bleiben ohne Zusatz, so sah das Teilen schon immer aus.
  const name = solution.length === 5 ? 'Wörtchen' : `Wörtchen ${solution.length}`;
  return [`${name} #${puzzle} ${score}`, '', ...rows].join('\n');
}

export interface WordleStats {
  played: number;
  won: number;
  streak: number;
  maxStreak: number;
  lastPuzzle: number | null;
  distribution: number[];
}

/** Das Rätsel einer Wortlänge samt ihrer eigenen Statistik. */
export interface WordleRound {
  puzzle: number;
  guesses: string[];
  stats: WordleStats;
}

/**
 * Die Felder oben sind die fünf Buchstaben – so lag der Stand schon, bevor es
 * längere Wörter gab, und alte Stände laden dadurch unverändert. Sechs und
 * sieben stehen unter `longer`, `length` ist die zuletzt gewählte Länge.
 */
export interface WordleSave extends WordleRound {
  length?: WordLength;
  longer?: Partial<Record<6 | 7, WordleRound>>;
}

export const EMPTY_STATS: WordleStats = {
  played: 0,
  won: 0,
  streak: 0,
  maxStreak: 0,
  lastPuzzle: null,
  distribution: Array(MAX_GUESSES).fill(0),
};

export function roundFor(save: WordleSave, length: WordLength, today: number): WordleRound {
  if (length === 5) return { puzzle: save.puzzle, guesses: save.guesses, stats: save.stats ?? EMPTY_STATS };
  return save.longer?.[length] ?? { puzzle: today, guesses: [], stats: EMPTY_STATS };
}

export function withRound(save: WordleSave, length: WordLength, round: WordleRound): WordleSave {
  if (length === 5) return { ...save, ...round };
  return { ...save, longer: { ...save.longer, [length]: round } };
}

/** Alle Längen zusammen – für Launchpad und Bestenliste. */
export function totals(state: unknown): { played: number; won: number; streak: number; maxStreak: number } {
  const save = state as Partial<WordleSave> | null;
  const rounds = [save, save?.longer?.[6], save?.longer?.[7]];
  const sum = { played: 0, won: 0, streak: 0, maxStreak: 0 };
  for (const round of rounds) {
    const stats = round?.stats;
    if (!stats) continue;
    sum.played += stats.played ?? 0;
    sum.won += stats.won ?? 0;
    // Serien laufen je Länge für sich; addieren ergäbe eine, die es nie gab.
    sum.streak = Math.max(sum.streak, stats.streak ?? 0);
    sum.maxStreak = Math.max(sum.maxStreak, stats.maxStreak ?? 0);
  }
  return sum;
}

interface SaveLike {
  puzzle?: number;
  guesses?: string[];
  stats?: { played?: number; lastPuzzle?: number | null };
}

/**
 * Zwei Spielstände zusammenführen, wenn auf zwei Geräten gespielt wurde, ohne
 * dass das eine vom anderen wusste. Jede Wortlänge wird für sich abgeglichen.
 */
export function mergeSaves(local: unknown, remote: unknown): unknown {
  const a = local as (SaveLike & Partial<WordleSave>) | null;
  const b = remote as (SaveLike & Partial<WordleSave>) | null;
  if (!a) return remote;
  if (!b) return local;

  const pick = (s: SaveLike | undefined): SaveLike | null =>
    s ? { puzzle: s.puzzle, guesses: s.guesses, stats: s.stats } : null;

  const merged: Record<string, unknown> = { ...b, ...a, ...(mergeRound(pick(a), pick(b), 5) as object) };
  const longer: Record<string, unknown> = {};
  for (const length of WORD_LENGTHS) {
    if (length === 5) continue;
    const round = mergeRound(pick(a.longer?.[length]), pick(b.longer?.[length]), length);
    if (round) longer[length] = round;
  }
  if (Object.keys(longer).length) merged.longer = longer;
  else delete merged.longer;
  if (!isWordLength(merged.length)) delete merged.length;
  return merged;
}

/**
 * Die Statistik lässt sich ohne Verlauf nicht addieren – also gewinnt die mit
 * mehr gespielten Rätseln, damit niemand seine Serie verliert. Ein noch
 * offenes Rätsel von heute wird übernommen, solange es die Statistik nicht
 * berührt.
 */
function mergeRound(a: SaveLike | null, b: SaveLike | null, length: WordLength): SaveLike | null {
  if (!a) return b;
  if (!b) return a;

  const statsRank = (s: SaveLike) => [s.stats?.played ?? 0, s.stats?.lastPuzzle ?? 0];
  const gameRank = (s: SaveLike) => [s.puzzle ?? 0, s.guesses?.length ?? 0];
  const ahead = (x: number[], y: number[]) => x[0] > y[0] || (x[0] === y[0] && x[1] > y[1]);

  const statsFrom = ahead(statsRank(b), statsRank(a)) ? b : a;
  const gameFrom = ahead(gameRank(b), gameRank(a)) ? b : a;
  if (statsFrom === gameFrom) return statsFrom;

  const guesses = gameFrom.guesses ?? [];
  const puzzle = gameFrom.puzzle ?? 0;
  const finished = guesses.includes(solutionFor(puzzle, length)) || guesses.length >= MAX_GUESSES;
  // Ein beendetes Rätsel steckt schon in der Statistik seines Geräts. Fehlt es
  // in der anderen, passen beide nicht zusammen – dann bleibt der Stand mit
  // der längeren Statistik ganz.
  if (finished && (statsFrom.stats?.lastPuzzle ?? 0) < puzzle) return statsFrom;
  return { ...statsFrom, puzzle, guesses };
}
