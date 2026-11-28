import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { GameProps } from '../registry';
import { useGameSave } from '../../lib/useGameSave';
import { RegelnKnopf, Spielregeln } from '../../components/Spielregeln';
import { StufenWahl } from '../../components/StufenWahl';
import {
  EMPTY_STATS,
  evaluate,
  letterStates,
  roundFor,
  shareText,
  withRound,
  type Mark,
  type WordleSave,
  type WordleStats,
} from './logic';
import {
  MAX_GUESSES,
  WORD_LENGTHS,
  isValidGuess,
  isWordLength,
  puzzleNumber,
  solutionFor,
  type WordLength,
} from './words';

const LENGTH_NAMES: Record<WordLength, string> = { 5: 'Fünf', 6: 'Sechs', 7: 'Sieben' };

const KEYBOARD_ROWS = ['QWERTZUIOP', 'ASDFGHJKL', 'YXCVBNM'];

const PRAISE = ['Wahnsinn!', 'Stark!', 'Sauber!', 'Gut gemacht!', 'Geschafft!', 'Puh, knapp!'];

export function Wordle({ user, onExit }: GameProps) {
  const today = useMemo(() => puzzleNumber(), []);

  const fallback = useMemo<WordleSave>(
    () => ({ puzzle: today, guesses: [], stats: EMPTY_STATS }),
    [today],
  );
  const { state: save, save: persist, status } = useGameSave<WordleSave>(user.id, 'wordle', fallback);

  const [draft, setDraft] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [zeigeHilfe, setZeigeHilfe] = useState(false);

  const length: WordLength = isWordLength(save.length) ? save.length : 5;
  const solution = useMemo(() => solutionFor(today, length), [today, length]);
  const round = roundFor(save, length, today);

  // Ist der gespeicherte Stand von gestern, bleibt nur die Statistik stehen.
  const guesses = round.puzzle === today ? round.guesses : [];
  const won = guesses.includes(solution);
  const finished = won || guesses.length >= MAX_GUESSES;

  const notify = useCallback((text: string, shake = true) => {
    setMessage(text);
    if (shake) {
      setShaking(true);
      setTimeout(() => setShaking(false), 450);
    }
    setTimeout(() => setMessage((current) => (current === text ? null : current)), 2200);
  }, []);

  const submit = useCallback(() => {
    if (finished || status === 'laden') return;
    if (draft.length < length) {
      notify('Zu kurz.');
      return;
    }
    if (!isValidGuess(draft)) {
      notify('Kenne ich nicht.');
      return;
    }

    const nextGuesses = [...guesses, draft];
    const hitIt = draft === solution;
    const over = hitIt || nextGuesses.length >= MAX_GUESSES;

    persist((previous) => {
      const stats = roundFor(previous, length, today).stats;
      if (!over) return withRound(previous, length, { puzzle: today, guesses: nextGuesses, stats });

      // Eine ununterbrochene Serie heißt: das vorige Rätsel war gestern.
      const continues = stats.lastPuzzle === today - 1;
      const streak = hitIt ? (continues ? stats.streak + 1 : 1) : 0;
      const distribution = [...stats.distribution];
      if (hitIt) distribution[nextGuesses.length - 1] += 1;

      return withRound(previous, length, {
        puzzle: today,
        guesses: nextGuesses,
        stats: {
          played: stats.played + 1,
          won: stats.won + (hitIt ? 1 : 0),
          streak,
          maxStreak: Math.max(stats.maxStreak, streak),
          lastPuzzle: today,
          distribution,
        },
      });
    });

    setDraft('');
    if (over) {
      notify(hitIt ? PRAISE[nextGuesses.length - 1] : solution, false);
      setTimeout(() => setShowStats(true), 1600);
    }
  }, [draft, finished, guesses, length, notify, persist, solution, status, today]);

  const chooseLength = (next: WordLength) => {
    if (status === 'laden') return;
    setDraft('');
    setMessage(null);
    persist((previous) => ({ ...previous, length: next }));
  };

  /** Heute schon gelöst? Dann bekommt die Länge im Umschalter einen Haken. */
  const solvedToday = (l: WordLength) => {
    const r = roundFor(save, l, today);
    return r.puzzle === today && r.guesses.includes(solutionFor(today, l));
  };

  const press = useCallback(
    (key: string) => {
      if (finished) return;
      if (key === 'ENTER') {
        submit();
      } else if (key === 'BACK') {
        setDraft((current) => current.slice(0, -1));
      } else if (/^[A-Z]$/.test(key)) {
        setDraft((current) => (current.length < length ? current + key : current));
      }
    },
    [finished, length, submit],
  );

  // Damit es sich auch am Rechner vernünftig spielt.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // Liegt das Regelblatt davor, gehört die Tastatur nicht dem Raster.
      if (zeigeHilfe) return;
      if (event.key === 'Enter') press('ENTER');
      else if (event.key === 'Backspace') press('BACK');
      else if (/^[a-zA-Z]$/.test(event.key)) press(event.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, zeigeHilfe]);

  const keyStates = useMemo(() => letterStates(guesses, solution), [guesses, solution]);

  const rows = useMemo(() => {
    const played: { word: string; marks: Mark[] | null }[] = guesses.map((guess) => ({
      word: guess,
      marks: evaluate(guess, solution),
    }));
    const active = finished ? [] : [{ word: draft.padEnd(length), marks: null }];
    const empty = Array.from({ length: Math.max(0, MAX_GUESSES - played.length - active.length) }, () => ({
      word: ' '.repeat(length),
      marks: null,
    }));
    return [...played, ...active, ...empty];
  }, [draft, finished, guesses, length, solution]);

  const share = async () => {
    const text = shareText(today, guesses, solution, won);
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        notify('Ergebnis kopiert.', false);
      }
    } catch {
      // Bricht der Nutzer den Teilen-Dialog ab, ist das kein Fehler.
    }
  };

  return (
    <div className="game">
      <header className="game-bar game-bar-raster">
        <button className="icon-button" onClick={onExit} aria-label="Zurück zum Launchpad">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Wörtchen</strong>
          <span>Rätsel #{today}</span>
        </div>
        <div className="kopf-knoepfe">
          <RegelnKnopf onClick={() => setZeigeHilfe(true)} />
          <button className="icon-button" onClick={() => setShowStats(true)} aria-label="Statistik">
            📊
          </button>
        </div>
      </header>

      <div className="wordle-laengen">
        <StufenWahl
          stufen={WORD_LENGTHS.map((l) => ({
            id: String(l),
            name: solvedToday(l) ? `${LENGTH_NAMES[l]} ✓` : LENGTH_NAMES[l],
          }))}
          aktiv={String(length)}
          farbe="var(--correct)"
          label="Wortlänge"
          onWahl={(id) => chooseLength(Number(id) as WordLength)}
        />
      </div>

      <div className="wordle-board">
        {message && <div className="toast">{message}</div>}

        <div
          className={`wordle-grid wordle-grid-${length}${shaking ? ' shake' : ''}`}
          style={{ '--wordle-spalten': length } as CSSProperties}
        >
          {rows.map((row, rowIndex) => (
            <div className="wordle-row" key={rowIndex}>
              {Array.from({ length }, (_, i) => {
                const letter = row.word[i] === ' ' ? '' : row.word[i];
                const classes = ['tile'];
                if (row.marks) classes.push(`tile-${row.marks[i]}`);
                else if (letter) classes.push('tile-filled');
                return (
                  <div
                    key={i}
                    className={classes.join(' ')}
                    style={row.marks ? { animationDelay: `${i * 90}ms` } : undefined}
                  >
                    {letter}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="keyboard">
        {KEYBOARD_ROWS.map((row, index) => (
          <div className="keyboard-row" key={row}>
            {index === 2 && (
              <button className="key key-wide" onClick={() => press('ENTER')}>
                Enter
              </button>
            )}
            {row.split('').map((letter) => (
              <button
                key={letter}
                className={keyStates[letter] ? `key key-${keyStates[letter]}` : 'key'}
                onClick={() => press(letter)}
              >
                {letter}
              </button>
            ))}
            {index === 2 && (
              <button className="key key-wide" onClick={() => press('BACK')} aria-label="Löschen">
                ⌫
              </button>
            )}
          </div>
        ))}
      </div>

      {status === 'fehler' && <div className="save-warning">Spielstand konnte nicht gespeichert werden.</div>}

      {zeigeHilfe && (
        <Spielregeln titel="Wörtchen" onClose={() => setZeigeHilfe(false)}>
          <Regeln />
        </Spielregeln>
      )}

      {showStats && (
        <StatsSheet
          length={length}
          stats={round.stats ?? EMPTY_STATS}
          finished={finished}
          onShare={share}
          onClose={() => setShowStats(false)}
        />
      )}
    </div>
  );
}

function StatsSheet({
  length,
  stats,
  finished,
  onShare,
  onClose,
}: {
  length: WordLength;
  stats: WordleStats;
  finished: boolean;
  onShare: () => void;
  onClose: () => void;
}) {
  const best = Math.max(1, ...stats.distribution);
  const quote = stats.played ? Math.round((stats.won / stats.played) * 100) : 0;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(event) => event.stopPropagation()}>
        <h2>Statistik</h2>
        <p className="hint wordle-stats-laenge">{LENGTH_NAMES[length]} Buchstaben</p>

        <div className="stat-row">
          <Stat label="Gespielt" value={stats.played} />
          <Stat label="Gewonnen" value={`${quote}%`} />
          <Stat label="Serie" value={stats.streak} />
          <Stat label="Beste" value={stats.maxStreak} />
        </div>

        <h3>Verteilung</h3>
        <div className="distribution">
          {stats.distribution.map((count, index) => (
            <div className="distribution-row" key={index}>
              <span className="distribution-label">{index + 1}</span>
              <div className="bar" style={{ width: `${Math.max(10, (count / best) * 100)}%` }}>
                {count}
              </div>
            </div>
          ))}
        </div>

        <div className="sheet-actions">
          {finished && (
            <button className="button" onClick={onShare}>
              Ergebnis teilen
            </button>
          )}
          <button className="button button-ghost" onClick={onClose}>
            Schließen
          </button>
        </div>

        {!finished && <p className="hint">Das nächste Rätsel gibt es um Mitternacht.</p>}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function Regeln() {
  return (
    <>
      <p>
        Errate das Wort des Tages. Oben wählst du, ob es fünf, sechs oder sieben Buchstaben hat; du
        hast {MAX_GUESSES} Versuche.
      </p>
      <ul>
        <li>Jeder Versuch muss ein echtes deutsches Wort mit passender Länge sein.</li>
        <li>Nach jedem Versuch färben sich die Felder:</li>
      </ul>
      <ul className="regeln-farben">
        <li>
          <span className="regeln-feld tile-correct">A</span>
          <span>steht im Wort, genau an dieser Stelle.</span>
        </li>
        <li>
          <span className="regeln-feld tile-present">B</span>
          <span>steht im Wort, aber an einer anderen Stelle.</span>
        </li>
        <li>
          <span className="regeln-feld tile-absent">C</span>
          <span>kommt im Wort nicht (öfter) vor.</span>
        </li>
      </ul>
      <ul>
        <li>
          Doppelte Buchstaben färben sich nur so oft, wie sie im Wort stecken. Rätst du zwei E und
          das Wort hat nur eins, bleibt das zweite grau.
        </li>
        <li>Die Tastatur merkt sich für jeden Buchstaben die beste Farbe bisher.</li>
        <li>Die Lösung enthält kein Ä, Ö, Ü oder ß.</li>
        <li>
          Mit sechs und sieben Buchstaben ist die Lösung immer ein Hauptwort in der Grundform, etwa
          GARTEN oder FENSTER. Raten darfst du auch mit anderen Wörtern und Beugungsformen.
        </li>
      </ul>

      <h3>Jeden Tag ein Wort</h3>
      <ul>
        <li>
          Um Mitternacht kommt ein neues Rätsel – für jede Länge ein eigenes. Alle Profile bekommen
          dieselben Wörter.
        </li>
        <li>
          Die Serie zählt gelöste Tage am Stück, für jede Länge für sich. Ein verlorenes Rätsel oder
          ein ausgelassener Tag setzt sie zurück. Ein ✓ im Umschalter heißt: heute schon gelöst.
        </li>
        <li>
          Unter 📊 stehen Statistik und Verteilung der gewählten Länge; dort lässt sich das Ergebnis
          auch teilen.
        </li>
      </ul>
    </>
  );
}
