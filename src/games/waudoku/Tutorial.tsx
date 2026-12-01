import { useMemo, useState, type CSSProperties } from 'react';
import { HUND, KREUZ, blockiert, spalteVon, zeileVon, type Raetsel } from './logic';
import { HundKopf, Kreuz, bereichName, randKlassen } from './brett';
import {
  LEKTIONEN,
  lektionsRaetsel,
  lektionsSeiten,
  type BrettLektion,
  type Lektion,
  type Seite,
} from './kniffe';

const STUFEN_NAME = { leicht: 'ab Leicht', mittel: 'ab Mittel', schwer: 'Schwer' } as const;

/**
 * Das Tutorial liegt als eigene Ansicht über dem Spiel, nicht als Blatt: Das
 * Brett soll so groß sein, dass man die Schlüsse darauf nachvollziehen kann,
 * und die Knöpfe gehören unten unter den Daumen.
 *
 * Wo man steht, merkt sich nur die Ansicht. Das Tutorial ist zum Nachschlagen
 * da; einen Fortschritt im Spielstand bräuchte es dafür nicht.
 */
export function Tutorial({ onClose }: { onClose: () => void }) {
  const [nr, setNr] = useState<number | null>(null);

  if (nr === null) return <Uebersicht onWahl={setNr} onClose={onClose} />;

  const lektion = LEKTIONEN[nr];
  const weiter = nr + 1 < LEKTIONEN.length ? () => setNr(nr + 1) : null;
  return (
    <LektionsAnsicht
      // Neue Lektion, neue erste Seite.
      key={lektion.id}
      lektion={lektion}
      nr={nr}
      onZurueck={() => setNr(null)}
      onWeiter={weiter}
      onFertig={onClose}
    />
  );
}

function Uebersicht({ onWahl, onClose }: { onWahl: (nr: number) => void; onClose: () => void }) {
  return (
    <div className="wau-tutorial" role="dialog" aria-label="Kniffe lernen">
      <header className="game-bar">
        <button className="icon-button" onClick={onClose} aria-label="Zurück zum Spiel">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Kniffe lernen</strong>
          <span>Waudoku Schritt für Schritt</span>
        </div>
        <span className="wau-tutorial-platzhalter" aria-hidden="true" />
      </header>

      <div className="wau-tutorial-inhalt">
        <p className="muted">
          Jede Lektion zeigt einen Kniff an einem kleinen Brett. Tipp dich durch – und such den
          Schluss ruhig erst selbst, bevor du weitertippst.
        </p>
        <ol className="wau-tutorial-liste">
          {LEKTIONEN.map((lektion, i) => (
            <li key={lektion.id}>
              <button className="wau-tutorial-eintrag" onClick={() => onWahl(i)}>
                <span className="wau-tutorial-nr">{i + 1}</span>
                <span className="wau-tutorial-eintrag-text">
                  <strong>{lektion.titel}</strong>
                  <span>{lektion.kurz}</span>
                </span>
                {lektion.ab && (
                  <span className={`wau-tutorial-stufe wau-tutorial-stufe-${lektion.ab}`}>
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

function LektionsAnsicht({
  lektion,
  nr,
  onZurueck,
  onWeiter,
  onFertig,
}: {
  lektion: Lektion;
  nr: number;
  onZurueck: () => void;
  onWeiter: (() => void) | null;
  onFertig: () => void;
}) {
  const [seite, setSeite] = useState(0);
  const brett = useMemo(() => (lektion.art === 'brett' ? brettDaten(lektion) : null), [lektion]);
  const anzahl = brett ? brett.seiten.length : 1;
  const aktuell = brett?.seiten[seite];
  const letzte = seite === anzahl - 1;

  return (
    <div className="wau-tutorial" role="dialog" aria-label={`Lektion: ${lektion.titel}`}>
      <header className="game-bar">
        <button className="icon-button" onClick={onZurueck} aria-label="Zur Übersicht">
          ←
        </button>
        <div className="game-bar-title">
          <strong>{lektion.titel}</strong>
          <span>
            Lektion {nr + 1} von {LEKTIONEN.length}
          </span>
        </div>
        <span className="wau-tutorial-platzhalter" aria-hidden="true" />
      </header>

      {brett && aktuell ? (
        <>
          <div className="wau-tutorial-brett">
            <TutorialBrett key={seite} raetsel={brett.raetsel} seite={aktuell} />
          </div>
          <div className="wau-tutorial-inhalt" aria-live="polite">
            <p className={`wau-tutorial-text wau-tutorial-${aktuell.art}`} key={seite}>
              <span className="wau-tutorial-marke">{MARKE[aktuell.art]}</span>
              {aktuell.text}
            </p>
            {aktuell.merke && (
              <p className="wau-tutorial-merke">
                <strong>Merke:</strong> {aktuell.merke}
              </p>
            )}
          </div>
        </>
      ) : (
        lektion.art === 'text' && (
          <div className="wau-tutorial-inhalt">
            <ol className="wau-tutorial-punkte">
              {lektion.punkte.map((punkt) => (
                <li key={punkt}>{punkt}</li>
              ))}
            </ol>
          </div>
        )
      )}

      <div className="wau-tutorial-fuss">
        {anzahl > 1 && (
          <div
            className="wau-tutorial-fortschritt"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={anzahl}
            aria-valuenow={seite + 1}
            aria-label={`Seite ${seite + 1} von ${anzahl}`}
          >
            <span style={{ width: `${((seite + 1) / anzahl) * 100}%` }} />
          </div>
        )}
        <div className="wau-leiste">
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
            <button className="button" onClick={onFertig}>
              Zum Spiel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const MARKE: Record<Seite['art'], string> = {
  einleitung: '🐾',
  frage: '🤔',
  schluss: '💡',
};

function brettDaten(lektion: BrettLektion) {
  return { raetsel: lektionsRaetsel(lektion), seiten: lektionsSeiten(lektion, bereichName) };
}

/** Ein Brett nur zum Anschauen – dieselben Felder wie im Spiel, ohne Bedienung. */
function TutorialBrett({ raetsel, seite }: { raetsel: Raetsel; seite: Seite }) {
  const { n, bereiche } = raetsel;
  const raender = useMemo(() => randKlassen(bereiche, n), [bereiche, n]);
  const gesperrt = useMemo(() => blockiert(raetsel, seite.zellen), [raetsel, seite.zellen]);
  const quelle = new Set(seite.quelle);
  const neu = new Set(seite.neu);
  const gedacht = new Map(seite.gedacht.map((g) => [g.feld, g.nr]));

  return (
    <div className="wau-gitter" style={{ '--n': n } as CSSProperties}>
      {seite.zellen.map((zelle, feld) => {
        const klassen = ['wau-feld', raender[feld]];
        if (quelle.has(feld)) klassen.push('wau-feld-quelle');

        let inhalt = null;
        if (zelle === HUND) {
          inhalt = (
            <span className={`wau-hund${neu.has(feld) ? ' wau-hund-neu' : ''}`}>
              <HundKopf voll />
            </span>
          );
        } else if (zelle === KREUZ) {
          inhalt = (
            <span className={`wau-kreuz${neu.has(feld) ? ' wau-kreuz-tipp' : ''}`}>
              <Kreuz />
            </span>
          );
        } else if (gesperrt[feld]) {
          inhalt = (
            <span className="wau-kreuz wau-kreuz-auto">
              <Kreuz />
            </span>
          );
        }

        const nrGedacht = gedacht.get(feld);
        return (
          <div
            key={feld}
            className={klassen.join(' ')}
            style={
              {
                '--farbe': `var(--wau-${bereiche[feld] + 1})`,
                '--ruhe': `${((feld * 37) % 70) / 10}s`,
              } as CSSProperties
            }
            role="img"
            aria-label={`Zeile ${zeileVon(feld, n) + 1}, Spalte ${spalteVon(feld, n) + 1}, ${bereichName(
              bereiche[feld],
            )}${zelle === HUND ? ': Hund' : zelle === KREUZ || gesperrt[feld] ? ': ausgeschlossen' : ''}`}
          >
            {inhalt}
            {nrGedacht !== undefined && (
              <span className="wau-gedacht" aria-hidden="true">
                <HundKopf voll />
                {nrGedacht && <span className="wau-gedacht-nr">{nrGedacht}</span>}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
