import { MAX_GUESSES, WORD_LENGTH, solutionFor } from './words';

export type Mark = 'correct' | 'present' | 'absent';

/**
 * Bewertet einen Rateversuch. Doppelte Buchstaben brauchen zwei Durchgänge:
 * erst die exakten Treffer markieren, danach die verbleibenden Buchstaben
 * aus dem Vorrat bedienen. Sonst bekäme "OTTER" gegen "ORTEN" ein zweites
 * gelbes T, das es gar nicht gibt.
 */
export function evaluate(guess: string, solution: string): Mark[] {
  const marks: Mark[] = Array(WORD_LENGTH).fill('absent');
  const pool = new Map<string, number>();

  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === solution[i]) marks[i] = 'correct';
    else pool.set(solution[i], (pool.get(solution[i]) ?? 0) + 1);
  }

  for (let i = 0; i < WORD_LENGTH; i++) {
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
  const score = won ? `${guesses.length}/6` : 'X/6';
  return [`Wörtchen #${puzzle} ${score}`, '', ...rows].join('\n');
}

interface SaveLike {
  puzzle?: number;
  guesses?: string[];
  aufgegeben?: boolean;
  stats?: { played?: number; lastPuzzle?: number | null };
}

/**
 * Zwei Spielstände zusammenführen, wenn auf zwei Geräten gespielt wurde, ohne
 * dass das eine vom anderen wusste. Die Statistik lässt sich ohne Verlauf
 * nicht addieren – also gewinnt die mit mehr gespielten Rätseln, damit
 * niemand seine Serie verliert. Ein noch offenes Rätsel von heute wird
 * übernommen, solange es die Statistik nicht berührt.
 */
export function mergeSaves(local: unknown, remote: unknown): unknown {
  const a = local as SaveLike | null;
  const b = remote as SaveLike | null;
  if (!a) return remote;
  if (!b) return local;

  const statsRank = (s: SaveLike) => [s.stats?.played ?? 0, s.stats?.lastPuzzle ?? 0];
  // Aufgeben fügt keinen Versuch hinzu, ist aber trotzdem weiter als derselbe
  // Stand ohne Aufgeben.
  const gameRank = (s: SaveLike) => [
    s.puzzle ?? 0,
    (s.guesses?.length ?? 0) * 2 + (s.aufgegeben ? 1 : 0),
  ];
  const ahead = (x: number[], y: number[]) => x[0] > y[0] || (x[0] === y[0] && x[1] > y[1]);

  const statsFrom = ahead(statsRank(b), statsRank(a)) ? b : a;
  const gameFrom = ahead(gameRank(b), gameRank(a)) ? b : a;
  if (statsFrom === gameFrom) return statsFrom;

  const guesses = gameFrom.guesses ?? [];
  const puzzle = gameFrom.puzzle ?? 0;
  const aufgegeben = gameFrom.aufgegeben === true;
  const finished =
    aufgegeben || guesses.includes(solutionFor(puzzle)) || guesses.length >= MAX_GUESSES;
  // Ein beendetes Rätsel steckt schon in der Statistik seines Geräts. Fehlt es
  // in der anderen, passen beide nicht zusammen – dann bleibt der Stand mit
  // der längeren Statistik ganz.
  if (finished && (statsFrom.stats?.lastPuzzle ?? 0) < puzzle) return statsFrom;
  return { ...statsFrom, puzzle, guesses, aufgegeben };
}
