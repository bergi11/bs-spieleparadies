import { braunLetztes, punkteBlau, tuerkisFarbig, type Blatt } from './logic';
import {
  BLAU_BONI_LINKS,
  BLAU_BONI_RECHTS,
  BLAU_FELDER,
  BLAU_MITTE,
  BLAU_PUNKTE,
  BRAUN_BONI,
  BRAUN_PUNKTE,
  BRAUN_ZAHLEN,
  GELB_BONI,
  GELB_GRAU,
  GELB_PUNKTE,
  PINK_BONI,
  PINK_FAKTOR,
  TUERKIS_PUNKTE,
  TUERKIS_REIHEN_BONI,
  TUERKIS_SPALTEN_BONI,
  type Bereich,
  type Bonus,
} from './sheet';
import type { Ziel } from './wuerfel';

/**
 * Die fünf Bereiche des Blattes von Clever hoch drei.
 *
 * Wie bei Clever 4Ever als SVG mit fester viewBox, damit Felder und Schrift
 * mit der Displaybreite wachsen. Gezeichnet in unserem Stil; Zahlen, Boni und
 * Punkte stimmen mit dem Original überein.
 */

interface Props {
  blatt: Blatt;
  /** Aktuell erlaubte Ziele; nur diese sind antippbar und hervorgehoben. */
  ziele: Ziel[];
  onZiel: (ziel: Ziel) => void;
}

type ZielVon<B extends Bereich> = Extract<Ziel, { bereich: B }>;

const zieleIn = <B extends Bereich>(ziele: Ziel[], bereich: B) =>
  ziele.filter((z): z is ZielVon<B> => z.bereich === bereich);

function bonusZeichen(bonus: Bonus): { text: string; klasse: string } {
  switch (bonus.art) {
    case 'frage':
      return { text: '?', klasse: `bonus-${bonus.farbe}` };
    case 'neuwurf':
      return { text: '↻', klasse: 'bonus-neutral' };
    case 'beliebig':
      return { text: '🎲', klasse: 'bonus-neutral' };
    case 'extra':
      return { text: '+1', klasse: 'bonus-neutral' };
    case 'fuchs':
      return { text: '🦊', klasse: 'bonus-fuchs' };
    case 'kreuz':
      return { text: '×', klasse: 'bonus-tuerkis' };
  }
}

function BonusZeichen({ bonus, x, y, erreicht }: { bonus: Bonus; x: number; y: number; erreicht?: boolean }) {
  const { text, klasse } = bonusZeichen(bonus);
  return (
    <text
      x={x}
      y={y}
      className={`feld-bonus ${klasse}${erreicht ? ' bonus-erreicht' : ''}`}
      textAnchor="middle"
      dominantBaseline="central"
    >
      {text}
    </text>
  );
}

/** Eine Zelle mit vorgedruckter Zahl, die angekreuzt werden kann. */
function KreuzFeld({
  x,
  y,
  z,
  zahl,
  gekreuzt,
  ziel,
  klasse,
  verloren,
  onZiel,
}: {
  x: number;
  y: number;
  z: number;
  zahl: number;
  gekreuzt: boolean;
  ziel?: Ziel;
  klasse?: string;
  /** Nicht mehr ankreuzbar (in Braun übersprungen): blass und durchgestrichen. */
  verloren?: boolean;
  onZiel: (ziel: Ziel) => void;
}) {
  return (
    <g
      onClick={ziel ? () => onZiel(ziel) : undefined}
      className={ziel ? 'feld-klickbar' : verloren ? 'feld-verloren' : undefined}
    >
      <rect
        x={x + 1}
        y={y + 1}
        width={z - 2}
        height={z - 2}
        rx={3}
        className={`feld${klasse ? ` ${klasse}` : ''}${gekreuzt ? ' feld-belegt' : ''}${ziel ? ' feld-offen' : ''}`}
      />
      <text
        x={x + z / 2}
        y={y + z / 2}
        className={gekreuzt ? 'feld-zahl feld-zahl-weg' : 'feld-zahl'}
        textAnchor="middle"
        dominantBaseline="central"
      >
        {zahl}
      </text>
      {gekreuzt && (
        <text x={x + z / 2} y={y + z / 2} className="feld-wert" textAnchor="middle" dominantBaseline="central">
          ×
        </text>
      )}
      {verloren && <line x1={x + 4} y1={y + z - 4} x2={x + z - 4} y2={y + 4} className="feld-strich" />}
    </g>
  );
}

/**
 * Kasten für allgemeine Wertungs- und Regelhinweise. Was ohne Kasten steht,
 * gehört zu dem Feld oder der Reihe daneben – so lassen sich etwa die
 * Punkte über einem blauen Feld nicht mit einer Punktetabelle verwechseln,
 * die nur nach Anzahl der Kreuze geht.
 */
function ErklaerKasten({ x, y, breite, hoehe }: { x: number; y: number; breite: number; hoehe: number }) {
  return <rect x={x} y={y} width={breite} height={hoehe} rx={3} className="erklaer-kasten" />;
}

/** Punkte je Anzahl Kreuze, als Tabelle im Kasten. */
function PunkteTabelle({
  x,
  y,
  breite,
  punkte,
  titel,
}: {
  x: number;
  y: number;
  breite: number;
  /** Index = Anzahl Kreuze; Index 0 wird nicht gezeigt. */
  punkte: number[];
  titel: string;
}) {
  const werte = punkte.slice(1);
  const S = (breite - 4) / werte.length;
  return (
    <g>
      <ErklaerKasten x={x} y={y} breite={breite} hoehe={19} />
      <text x={x + breite / 2} y={y + 5} className="spaltenwert klein" textAnchor="middle" dominantBaseline="central">
        {titel}
      </text>
      {werte.map((p, i) => (
        <text
          key={i}
          x={x + 2 + i * S + S / 2}
          y={y + 13.5}
          className="spaltenwert klein"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {i + 1}✕ {p}
        </text>
      ))}
    </g>
  );
}

// ------------------------------------------------------------------- Gelb

export function GelbAnsicht({ blatt, ziele, onZiel }: Props) {
  const Z = 21;
  const B = 11; // Platz für die Boni zwischen den Reihen
  const links = 14;
  const oben = 23;
  const rechts = 18;
  const breite = links + 6 * Z + rechts;
  const hoehe = oben + 3 * Z + 2 * B + 2;
  const reiheY = (r: number) => oben + r * (Z + B);

  const gelbZiele = zieleIn(ziele, 'gelb');
  const zielFuer = (r: number, c: number) => gelbZiele.find((z) => z.ziel[0] === r && z.ziel[1] === c);

  return (
    <svg className="bereich bereich-gelb" viewBox={`0 0 ${breite} ${hoehe}`}>
      {/* Die Tabelle gilt für jede Reihe und hängt nicht an den Spalten darunter. */}
      <PunkteTabelle x={links} y={1} breite={6 * Z} punkte={GELB_PUNKTE} titel="Punkte je Reihe nach Anzahl Kreuze" />

      {['I', 'II', 'III'].map((zeichen, r) => (
        <text key={r} x={links / 2} y={reiheY(r) + Z / 2} className="reihen-marke" textAnchor="middle" dominantBaseline="central">
          {zeichen}
        </text>
      ))}

      {blatt.gelb.map((reihe, r) =>
        reihe.map((gekreuzt, c) => (
          <KreuzFeld
            key={`${r},${c}`}
            x={links + c * Z}
            y={reiheY(r)}
            z={Z}
            zahl={c + 1}
            gekreuzt={gekreuzt}
            ziel={zielFuer(r, c)}
            klasse={GELB_GRAU[r][c] ? 'gelb-grau' : undefined}
            onZiel={onZiel}
          />
        )),
      )}

      {GELB_BONI.map((zeile, r) =>
        zeile.map((bonus, c) =>
          bonus ? (
            <BonusZeichen
              key={`b${r},${c}`}
              bonus={bonus}
              x={links + c * Z + Z / 2}
              y={reiheY(r) + Z + B / 2}
              erreicht={blatt.gelb[r][c] && blatt.gelb[r + 1][c]}
            />
          ) : null,
        ),
      )}

      {blatt.gelb.map((reihe, r) => (
        <text key={`p${r}`} x={links + 6 * Z + rechts / 2} y={reiheY(r) + Z / 2} className="reihen-punkte" textAnchor="middle" dominantBaseline="central">
          {GELB_PUNKTE[reihe.filter(Boolean).length]}
        </text>
      ))}
    </svg>
  );
}

// ----------------------------------------------------------------- Türkis

export function TuerkisAnsicht({ blatt, ziele, onZiel }: Props) {
  const Z = 18;
  const oben = 23;
  const rechts = 30;
  const breite = 6 * Z + rechts;
  const hoehe = oben + 5 * Z + 14;

  const tuerkisZiele = zieleIn(ziele, 'tuerkis');
  const zielFuer = (r: number, c: number) => tuerkisZiele.find((z) => z.ziel[0] === r && z.ziel[1] === c);
  const reiheVoll = (r: number) => blatt.tuerkis[r].every((x, c) => x || !tuerkisFarbig(r, c));
  const spalteVoll = (c: number) => blatt.tuerkis.every((zeile, r) => zeile[c] || !tuerkisFarbig(r, c));

  return (
    <svg className="bereich bereich-tuerkis" viewBox={`0 0 ${breite} ${hoehe}`}>
      <PunkteTabelle x={0} y={1} breite={6 * Z} punkte={TUERKIS_PUNKTE} titel="Punkte je Reihe nach Anzahl Kreuze" />

      {blatt.tuerkis.map((reihe, r) =>
        reihe.map((gekreuzt, c) => (
          <KreuzFeld
            key={`${r},${c}`}
            x={c * Z}
            y={oben + r * Z}
            z={Z}
            zahl={c + 1}
            gekreuzt={gekreuzt}
            ziel={zielFuer(r, c)}
            klasse={tuerkisFarbig(r, c) ? 'tuerkis-farbig' : undefined}
            onZiel={onZiel}
          />
        )),
      )}

      {/* Rechts je Reihe: Bonus für alle türkisen Felder, dann die Punkte. */}
      {TUERKIS_REIHEN_BONI.map((bonus, r) =>
        bonus ? (
          <BonusZeichen key={`rb${r}`} bonus={bonus} x={6 * Z + 7} y={oben + r * Z + Z / 2} erreicht={reiheVoll(r)} />
        ) : null,
      )}
      {blatt.tuerkis.map((reihe, r) => (
        <text key={`p${r}`} x={6 * Z + 22} y={oben + r * Z + Z / 2} className="reihen-punkte" textAnchor="middle" dominantBaseline="central">
          {TUERKIS_PUNKTE[reihe.filter(Boolean).length]}
        </text>
      ))}

      {TUERKIS_SPALTEN_BONI.map((bonus, c) => (
        <BonusZeichen key={`sb${c}`} bonus={bonus} x={c * Z + Z / 2} y={oben + 5 * Z + 7} erreicht={spalteVoll(c)} />
      ))}
    </svg>
  );
}

// ------------------------------------------------------------------- Blau

export function BlauAnsicht({ blatt, ziele, onZiel }: Props) {
  const Z = 20;
  const oben = 11;
  const breite = (2 * BLAU_FELDER + 1) * Z;
  const unten = oben + Z + 12; // Oberkante des Erklärkastens
  const hoehe = unten + 21;

  const blauZiele = zieleIn(ziele, 'blau');
  // Linke Felder stehen auf dem Blatt gespiegelt: das äußerste ganz links.
  const spalteLinks = (i: number) => BLAU_FELDER - 1 - i;
  const spalteRechts = (i: number) => BLAU_FELDER + 1 + i;

  const seite = (felder: (number | null)[], boni: (Bonus | null)[], spalte: (i: number) => number, name: 'links' | 'rechts') => {
    const naechstes = felder.findIndex((w) => w === null);
    const ziel = blauZiele.find((z) => z.ziel === name);
    return felder.map((wert, i) => {
      const x = spalte(i) * Z;
      const offen = ziel !== undefined && naechstes === i;
      return (
        <g key={`${name}${i}`} onClick={offen ? () => onZiel(ziel) : undefined} className={offen ? 'feld-klickbar' : undefined}>
          <text x={x + Z / 2} y={oben / 2} className="spaltenwert" textAnchor="middle" dominantBaseline="central">
            {BLAU_PUNKTE[i]}
          </text>
          <rect
            x={x + 1}
            y={oben + 1}
            width={Z - 2}
            height={Z - 2}
            rx={3}
            className={`feld${wert !== null ? ' feld-belegt' : ''}${offen ? ' feld-offen' : ''}`}
          />
          {(wert !== null || offen) && (
            <text
              x={x + Z / 2}
              y={oben + Z / 2}
              className={wert !== null ? 'feld-wert' : 'feld-zahl'}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {wert ?? ziel?.wert}
            </text>
          )}
          {boni[i] && <BonusZeichen bonus={boni[i]!} x={x + Z / 2} y={oben + Z + 6} erreicht={wert !== null} />}
        </g>
      );
    });
  };

  const randZahlen = [...blatt.blauLinks, ...blatt.blauRechts].filter((w) => w !== null && (w <= 4 || w >= 10)).length;

  return (
    <svg className="bereich bereich-blau" viewBox={`0 0 ${breite} ${hoehe}`}>
      {seite(blatt.blauLinks, BLAU_BONI_LINKS, spalteLinks, 'links')}

      <rect x={BLAU_FELDER * Z + 1} y={oben + 1} width={Z - 2} height={Z - 2} rx={3} className="feld blau-mitte" />
      <text x={BLAU_FELDER * Z + Z / 2} y={oben + Z / 2} className="feld-wert" textAnchor="middle" dominantBaseline="central">
        {BLAU_MITTE}
      </text>

      {seite(blatt.blauRechts, BLAU_BONI_RECHTS, spalteRechts, 'rechts')}

      {/* Die Punkte über den Feldern zählen nur für das äußerste je Seite;
          alles Allgemeine steht im Kasten darunter. */}
      <ErklaerKasten x={1} y={unten} breite={breite - 2} hoehe={19} />
      <text x={breite / 2} y={unten + 5.5} className="diagonal-hinweis" textAnchor="middle" dominantBaseline="central">
        Blau + Weiß · links −1, rechts +1 · eine 7 geht immer
      </text>
      <text x={breite / 2} y={unten + 13.5} className="diagonal-hinweis" textAnchor="middle" dominantBaseline="central">
        Punkte: äußerstes Feld je Seite + 4 je Zahl 2–4 und 10–12 ({randZahlen}×) = {punkteBlau(blatt)}
      </text>
    </svg>
  );
}

// ------------------------------------------------------------------ Braun

export function BraunAnsicht({ blatt, ziele, onZiel }: Props) {
  // Zwei Zeilen mit je zwei Dreiergruppen: in einer Zeile wären die Felder
  // auf dem Handy zu klein zum Antippen.
  const Z = 20;
  const L = 6; // Lücke zwischen den Dreiergruppen
  const skala = 30; // Punkteskala oben
  const zeile = Z + 12; // Höhe einer Feldzeile samt Boni
  const breite = 6 * Z + L;
  const hoehe = skala + 2 * zeile;
  const x = (i: number) => (i % 6) * Z + (Math.floor(i / 3) % 2) * L;
  const y = (i: number) => skala + Math.floor(i / 6) * zeile;

  const braunZiele = zieleIn(ziele, 'braun');
  const letztes = braunLetztes(blatt);
  const anzahl = blatt.braun.filter(Boolean).length;
  const verloren = (i: number) => !blatt.braun[i] && i < letztes;
  const S = breite / 12;

  return (
    <svg className="bereich bereich-braun" viewBox={`0 0 ${breite} ${hoehe}`}>
      {/* Die Punkte hängen an der Zahl der Kreuze, nicht an einzelnen Feldern.
          Über den Feldern gelesen sähe die Skala aus wie Feldwerte – wer
          überspringt, bekäme scheinbar die Punkte des Feldes. Deshalb als
          eigene Skala, die aktuelle Anzahl hervorgehoben. */}
      <ErklaerKasten x={0.5} y={0.5} breite={breite - 1} hoehe={26} />
      <text x={breite / 2} y={5} className="spaltenwert klein" textAnchor="middle" dominantBaseline="central">
        Kreuze → Punkte · nur nach rechts
      </text>
      {BRAUN_PUNKTE.slice(1).map((p, i) => (
        <g key={`s${i}`}>
          <text x={i * S + S / 2} y={12} className="spaltenwert klein" textAnchor="middle" dominantBaseline="central">
            {i + 1}
          </text>
          <text
            x={i * S + S / 2}
            y={19.5}
            className={`spaltenwert${i + 1 === anzahl ? ' spaltenwert-voll' : ''}`}
            textAnchor="middle"
            dominantBaseline="central"
          >
            {p}
          </text>
        </g>
      ))}

      {BRAUN_ZAHLEN.map((zahl, i) => (
        <KreuzFeld
          key={i}
          x={x(i)}
          y={y(i)}
          z={Z}
          zahl={zahl}
          gekreuzt={blatt.braun[i]}
          ziel={braunZiele.find((z) => z.ziel === i)}
          verloren={verloren(i)}
          onZiel={onZiel}
        />
      ))}

      {Object.entries(BRAUN_BONI).map(([i, bonus]) => {
        const feld = Number(i);
        // Ist einer der beiden Nachbarn übersprungen, ist der Bonus nicht mehr zu holen.
        const weg = verloren(feld) || verloren(feld + 1);
        return (
          <BonusZeichen
            key={`b${i}`}
            bonus={bonus}
            x={x(feld) + Z}
            y={y(feld) + Z + 5}
            erreicht={(blatt.braun[feld] && blatt.braun[feld + 1]) || weg}
          />
        );
      })}
    </svg>
  );
}

// ------------------------------------------------------------------- Pink

export function PinkAnsicht({ blatt, ziele, onZiel }: Props) {
  // Zwei Zeilen à sechs Felder, aus demselben Grund wie bei Braun.
  const Z = 20;
  const oben = 9;
  const zeile = oben + Z + 12;
  const breite = 6 * Z;
  const hoehe = 2 * zeile;

  const pinkZiele = zieleIn(ziele, 'pink');
  const naechstes = blatt.pink.findIndex((w) => w === null);
  // Mit nur einer Möglichkeit (erstes Feld) reicht ein Tipp aufs Feld.
  const einziges = pinkZiele.length === 1 ? pinkZiele[0] : undefined;

  return (
    <div className="bereich-stapel">
      <svg className="bereich bereich-pink" viewBox={`0 0 ${breite} ${hoehe}`}>
        {PINK_FAKTOR.map((faktor, i) => {
          const wert = blatt.pink[i];
          const x = (i % 6) * Z;
          const y = Math.floor(i / 6) * zeile;
          const offen = pinkZiele.length > 0 && naechstes === i;
          const bonus = PINK_BONI[i];
          return (
            <g
              key={i}
              onClick={offen && einziges ? () => onZiel(einziges) : undefined}
              className={offen && einziges ? 'feld-klickbar' : undefined}
            >
              <text x={x + Z / 2} y={y + oben / 2} className="spaltenwert" textAnchor="middle" dominantBaseline="central">
                {faktor === null ? '½' : `×${faktor}`}
              </text>
              <rect
                x={x + 1}
                y={y + oben + 1}
                width={Z - 2}
                height={Z - 2}
                rx={3}
                className={`feld${wert !== null ? ' feld-belegt' : ''}${offen ? ' feld-offen' : ''}`}
              />
              {wert !== null && (
                <text x={x + Z / 2} y={y + oben + Z / 2} className="feld-wert" textAnchor="middle" dominantBaseline="central">
                  {wert}
                </text>
              )}
              {bonus && (
                <BonusZeichen
                  bonus={bonus}
                  x={x + Z / 2}
                  y={y + oben + Z + 5}
                  // Wer die Punkte nimmt, streicht den Bonus – beides blass.
                  erreicht={wert !== null}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Halb mit Bonus oder mal Faktor ohne: das ist eine echte Wahl und
          braucht zwei große Knöpfe statt eines winzigen Feldes. */}
      {pinkZiele.length > 1 && (
        <div className="pink-wahl">
          {pinkZiele.map((z) => (
            <button key={z.ziel} className="button button-ghost" onClick={() => onZiel(z)}>
              {z.beschreibung}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Auswahl

export const ANSICHTEN: Record<Bereich, (props: Props) => JSX.Element> = {
  gelb: GelbAnsicht,
  tuerkis: TuerkisAnsicht,
  blau: BlauAnsicht,
  braun: BraunAnsicht,
  pink: PinkAnsicht,
};
