import { useMemo, useState, type ReactNode } from 'react';

/**
 * Der Rahmen der Tutorials („Kniffe lernen“) der Logikspiele: Übersicht der
 * Lektionen, Seiten zum Durchtippen, Fortschritt und Knöpfe unter dem Daumen.
 * Was auf einer Seite steht und wie das Brett aussieht, bringt das Spiel mit.
 *
 * Das Tutorial liegt als eigene Ansicht über dem Spiel, nicht als Blatt: Das
 * Brett soll so groß sein, dass man die Schlüsse darauf nachvollziehen kann.
 * Wo man steht, merkt sich nur die Ansicht – zum Nachschlagen braucht es
 * keinen Fortschritt im Spielstand.
 */

export type TutorialStufe = 'leicht' | 'mittel' | 'schwer';

export interface TutorialLektion {
  id: string;
  titel: string;
  /** Eine Zeile für die Übersicht. */
  kurz: string;
  /** Ab welcher Schwierigkeit man den Kniff braucht; `null` für Übung und Überblick. */
  ab: TutorialStufe | null;
}

export interface TutorialSeite {
  art: 'einleitung' | 'frage' | 'schluss';
  text: string;
  /** Steht auf der letzten Seite einer Lektion. */
  merke?: string;
}

/** Eine Lektion zeigt entweder Seiten mit Brett oder nur eine Liste von Punkten. */
export type TutorialInhalt<S> = { art: 'seiten'; seiten: S[] } | { art: 'punkte'; punkte: string[] };

const STUFEN_NAME: Record<TutorialStufe, string> = {
  leicht: 'ab Leicht',
  mittel: 'ab Mittel',
  schwer: 'Schwer',
};

const MARKE: Record<TutorialSeite['art'], string> = {
  einleitung: '🐾',
  frage: '🤔',
  schluss: '💡',
};

interface Props<L extends TutorialLektion, S extends TutorialSeite> {
  /** Unterzeile der Übersicht, etwa „Waudoku Schritt für Schritt“. */
  untertitel: string;
  lektionen: L[];
  inhalt: (lektion: L) => TutorialInhalt<S>;
  /** Zeichnet das Brett einer Seite. Es wird je Seite neu aufgebaut, damit Neues aufploppt. */
  brett: (seite: S, lektion: L) => ReactNode;
  /** Symbol vor der Einleitung, passend zum Spiel. */
  einleitungsMarke?: string;
  onClose: () => void;
}

export function Tutorial<L extends TutorialLektion, S extends TutorialSeite>(props: Props<L, S>) {
  const [nr, setNr] = useState<number | null>(null);
  const { lektionen, onClose } = props;

  if (nr === null) {
    return (
      <Uebersicht
        untertitel={props.untertitel}
        lektionen={lektionen}
        onWahl={setNr}
        onClose={onClose}
      />
    );
  }

  const lektion = lektionen[nr];
  return (
    <LektionsAnsicht
      // Neue Lektion, neue erste Seite.
      key={lektion.id}
      {...props}
      lektion={lektion}
      nr={nr}
      onZurueck={() => setNr(null)}
      onWeiter={nr + 1 < lektionen.length ? () => setNr(nr + 1) : null}
    />
  );
}

function Uebersicht({
  untertitel,
  lektionen,
  onWahl,
  onClose,
}: {
  untertitel: string;
  lektionen: TutorialLektion[];
  onWahl: (nr: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="tutorial" role="dialog" aria-label="Kniffe lernen">
      <header className="game-bar">
        <button className="icon-button" onClick={onClose} aria-label="Zurück zum Spiel">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Kniffe lernen</strong>
          <span>{untertitel}</span>
        </div>
        <span className="tutorial-platzhalter" aria-hidden="true" />
      </header>

      <div className="tutorial-inhalt">
        <p className="muted">
          Jede Lektion zeigt einen Kniff an einem Beispiel. Tipp dich durch – und such den Schluss
          ruhig erst selbst, bevor du weitertippst.
        </p>
        <ol className="tutorial-liste">
          {lektionen.map((lektion, i) => (
            <li key={lektion.id}>
              <button className="tutorial-eintrag" onClick={() => onWahl(i)}>
                <span className="tutorial-nr">{i + 1}</span>
                <span className="tutorial-eintrag-text">
                  <strong>{lektion.titel}</strong>
                  <span>{lektion.kurz}</span>
                </span>
                {lektion.ab && (
                  <span className={`tutorial-stufe tutorial-stufe-${lektion.ab}`}>
                    {STUFEN_NAME[lektion.ab]}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function LektionsAnsicht<L extends TutorialLektion, S extends TutorialSeite>({
  lektionen,
  inhalt,
  brett,
  einleitungsMarke,
  onClose,
  lektion,
  nr,
  onZurueck,
  onWeiter,
}: Props<L, S> & {
  lektion: L;
  nr: number;
  onZurueck: () => void;
  onWeiter: (() => void) | null;
}) {
  const [seite, setSeite] = useState(0);
  // Die Seiten rechnet der Solver aus; das soll nicht bei jedem Tipp neu passieren.
  const daten = useMemo(() => inhalt(lektion), [inhalt, lektion]);
  const anzahl = daten.art === 'seiten' ? daten.seiten.length : 1;
  const aktuell = daten.art === 'seiten' ? daten.seiten[seite] : null;
  const letzte = seite === anzahl - 1;

  return (
    <div className="tutorial" role="dialog" aria-label={`Lektion: ${lektion.titel}`}>
      <header className="game-bar">
        <button className="icon-button" onClick={onZurueck} aria-label="Zur Übersicht">
          ←
        </button>
        <div className="game-bar-title">
          <strong>{lektion.titel}</strong>
          <span>
            Lektion {nr + 1} von {lektionen.length}
          </span>
        </div>
        <span className="tutorial-platzhalter" aria-hidden="true" />
      </header>

      {aktuell ? (
        <>
          <div className="tutorial-brett" key={seite}>
            {brett(aktuell, lektion)}
          </div>
          <div className="tutorial-inhalt" aria-live="polite">
            <p className={`tutorial-text tutorial-${aktuell.art}`} key={seite}>
              <span className="tutorial-marke">
                {aktuell.art === 'einleitung' && einleitungsMarke
                  ? einleitungsMarke
                  : MARKE[aktuell.art]}
              </span>
              {aktuell.text}
            </p>
            {aktuell.merke && (
              <p className="tutorial-merke">
                <strong>Merke:</strong> {aktuell.merke}
              </p>
            )}
          </div>
        </>
      ) : (
        daten.art === 'punkte' && (
          <div className="tutorial-inhalt">
            <ol className="tutorial-punkte">
              {daten.punkte.map((punkt) => (
                <li key={punkt}>{punkt}</li>
              ))}
            </ol>
          </div>
        )
      )}

      <div className="tutorial-fuss">
        {anzahl > 1 && (
          <div
            className="tutorial-fortschritt"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={anzahl}
            aria-valuenow={seite + 1}
            aria-label={`Seite ${seite + 1} von ${anzahl}`}
          >
            <span style={{ width: `${((seite + 1) / anzahl) * 100}%` }} />
          </div>
        )}
        <div className="tutorial-leiste">
          <button
            className="button button-ghost"
            onClick={() => (seite > 0 ? setSeite(seite - 1) : onZurueck())}
          >
            ‹ {seite > 0 ? 'Zurück' : 'Übersicht'}
          </button>
          {!letzte ? (
            <button className="button" onClick={() => setSeite(seite + 1)}>
              {aktuell?.art === 'frage' ? 'Auflösung ›' : 'Weiter ›'}
            </button>
          ) : onWeiter ? (
            <button className="button" onClick={onWeiter}>
              Nächste Lektion ›
            </button>
          ) : (
            <button className="button" onClick={onClose}>
              Zum Spiel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
