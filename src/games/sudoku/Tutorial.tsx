import { Tutorial as Rahmen } from '../../components/Tutorial';
import { bit, spalteVon, vorgabeVon, zeileVon, type Raetsel } from './logic';
import {
  LEKTIONEN,
  lektionsInhalt,
  lektionsRaetsel,
  type BrettLektion,
  type Lektion,
  type Seite,
} from './kniffe';

const ZIFFERN = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Die Lösung einer Lektion rechnet der Solver aus – einmal je Lektion reicht. */
const RAETSEL = new Map<string, Raetsel>();
function raetselVon(lektion: BrettLektion): Raetsel {
  let raetsel = RAETSEL.get(lektion.id);
  if (!raetsel) {
    raetsel = lektionsRaetsel(lektion);
    RAETSEL.set(lektion.id, raetsel);
  }
  return raetsel;
}

const brett = (seite: Seite, lektion: Lektion) =>
  lektion.art === 'brett' ? <TutorialBrett raetsel={raetselVon(lektion)} seite={seite} /> : null;

export function Tutorial({ onClose }: { onClose: () => void }) {
  return (
    <Rahmen
      untertitel="Sudoku Schritt für Schritt"
      lektionen={LEKTIONEN}
      inhalt={lektionsInhalt}
      brett={brett}
      einleitungsMarke="🔢"
      onClose={onClose}
    />
  );
}

/**
 * Ein Brett nur zum Anschauen – dieselben Felder wie im Spiel, ohne Bedienung.
 * Möglichkeiten, die ein Schluss streicht, bleiben durchgestrichen stehen:
 * Sonst sähe man nach dem Weitertippen nur, dass etwas fehlt, nicht was.
 */
function TutorialBrett({ raetsel, seite }: { raetsel: Raetsel; seite: Seite }) {
  const vorgabe = vorgabeVon(raetsel);
  const quelle = new Set(seite.quelle);
  const ziele = new Set(seite.ziele);

  return (
    <div className="sdk-gitter">
      {seite.werte.map((w, feld) => {
        const r = zeileVon(feld);
        const c = spalteVon(feld);
        const klassen = ['sdk-feld'];
        if (c % 3 === 2 && c < 8) klassen.push('sdk-rand-r');
        if (r % 3 === 2 && r < 8) klassen.push('sdk-rand-u');
        if (vorgabe[feld]) klassen.push('sdk-feld-vorgabe');
        if (seite.ziffer !== null && w === seite.ziffer) klassen.push('sdk-feld-gleich');
        if (quelle.has(feld)) klassen.push('sdk-feld-quelle');
        if (ziele.has(feld)) klassen.push('sdk-feld-ziel');

        const notizen = seite.notizen[feld] | seite.weg[feld];
        // Geht es nur um die Plätze einer Ziffer, steht sie groß in der Mitte
        // statt klein an ihrem Notizplatz – so liest man das Muster auf einen Blick.
        const nurPlatz = seite.ziffer !== null && notizen === bit(seite.ziffer);
        let inhalt = null;
        if (w) {
          inhalt = (
            <span
              className={`sdk-ziffer${vorgabe[feld] ? ' sdk-ziffer-vorgabe' : ''}${
                seite.neu === feld ? ' sdk-ziffer-neu' : ''
              }`}
              style={{ color: `var(--sdk-${w})` }}
            >
              {w}
            </span>
          );
        } else if (nurPlatz && seite.ziffer !== null) {
          inhalt = (
            <span
              className={`sdk-platz${seite.weg[feld] ? ' sdk-notiz-weg' : ''}`}
              style={{ color: `var(--sdk-${seite.ziffer})` }}
              aria-hidden="true"
            >
              {seite.ziffer}
            </span>
          );
        } else if (notizen) {
          inhalt = (
            <span className="sdk-notizen" aria-hidden="true">
              {ZIFFERN.map((z) => {
                const klasse =
                  seite.weg[feld] & bit(z)
                    ? 'sdk-notiz-weg'
                    : seite.ziffer === z
                      ? 'sdk-notiz-gleich'
                      : undefined;
                return (
                  <span key={z} className={klasse} style={{ color: `var(--sdk-${z})` }}>
                    {notizen & bit(z) ? z : ''}
                  </span>
                );
              })}
            </span>
          );
        }

        return (
          <div
            key={feld}
            className={klassen.join(' ')}
            role="img"
            aria-label={`Zeile ${r + 1}, Spalte ${c + 1}${w ? `: ${w}` : ''}`}
          >
            {inhalt}
          </div>
        );
      })}
    </div>
  );
}
