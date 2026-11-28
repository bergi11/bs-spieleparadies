import type { CSSProperties } from 'react';

/**
 * Umschalter für Leicht, Mittel und Schwer, wie ihn Waudoku und Sudoku unter
 * dem Brett haben; Wörtchen wählt damit die Wortlänge. `farbe` ist der Grund
 * der gewählten Stufe.
 */
export function StufenWahl<T extends string>({
  stufen,
  aktiv,
  farbe,
  label = 'Schwierigkeit',
  onWahl,
}: {
  stufen: { id: T; name: string }[];
  aktiv: T;
  farbe: string;
  label?: string;
  onWahl: (stufe: T) => void;
}) {
  return (
    <div
      className="stufen-wahl"
      role="group"
      aria-label={label}
      style={{ '--stufe-farbe': farbe } as CSSProperties}
    >
      {stufen.map((s) => (
        <button
          key={s.id}
          className={`stufen-wahl-knopf${s.id === aktiv ? ' stufen-wahl-an' : ''}`}
          onClick={() => s.id !== aktiv && onWahl(s.id)}
          aria-pressed={s.id === aktiv}
        >
          {s.name}
        </button>
      ))}
    </div>
  );
}
