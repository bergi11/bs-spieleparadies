import { useMemo, type CSSProperties } from 'react';
import { Tutorial as Rahmen } from '../../components/Tutorial';
import { HUND, KREUZ, blockiert, spalteVon, zeileVon, type Raetsel } from './logic';
import { HundKopf, Kreuz, bereichName, randKlassen } from './brett';
import {
  LEKTIONEN,
  lektionsInhalt,
  lektionsRaetsel,
  type BrettLektion,
  type Lektion,
  type Seite,
} from './kniffe';

/** Das Brett einer Lektion rechnet der Solver aus – einmal je Lektion reicht. */
const RAETSEL = new Map<string, Raetsel>();
function raetselVon(lektion: BrettLektion): Raetsel {
  let raetsel = RAETSEL.get(lektion.id);
  if (!raetsel) {
    raetsel = lektionsRaetsel(lektion);
    RAETSEL.set(lektion.id, raetsel);
  }
  return raetsel;
}

const inhalt = (lektion: Lektion) => lektionsInhalt(lektion, bereichName);

const brett = (seite: Seite, lektion: Lektion) =>
  lektion.art === 'brett' ? <TutorialBrett raetsel={raetselVon(lektion)} seite={seite} /> : null;

export function Tutorial({ onClose }: { onClose: () => void }) {
  return (
    <Rahmen
      untertitel="Waudoku Schritt für Schritt"
      lektionen={LEKTIONEN}
      inhalt={inhalt}
      brett={brett}
      onClose={onClose}
    />
  );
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
