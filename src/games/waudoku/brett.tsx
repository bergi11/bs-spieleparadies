/**
 * Was Spiel und Tutorial von "Waudoku" gleich zeichnen: Hundekopf, ✕, die
 * dicken Bereichsgrenzen und die Namen der Bereichsfarben.
 */
import { spalteVon, zeileVon } from './logic';

/**
 * Wie die Tipps die Bereiche nennen. Die Reihenfolge folgt `--wau-1` bis
 * `--wau-10` in `styles.css` – wer dort eine Farbe tauscht, tauscht hier den
 * Namen mit.
 */
const BEREICH_NAMEN = [
  'Rosa',
  'Apricot',
  'Gelb',
  'Grün',
  'Türkis',
  'Blau',
  'Lila',
  'Pink',
  'Orange',
  'Oliv',
];

export const bereichName = (b: number): string => BEREICH_NAMEN[b] ?? `Nr. ${b + 1}`;

/** Welche Kanten eines Feldes eine Bereichsgrenze sind – die werden dick. */
export function randKlassen(bereiche: number[], n: number): string[] {
  return bereiche.map((b, feld) => {
    const r = zeileVon(feld, n);
    const c = spalteVon(feld, n);
    const klassen: string[] = [];
    if (r > 0 && bereiche[feld - n] !== b) klassen.push('wau-rand-o');
    if (r < n - 1 && bereiche[feld + n] !== b) klassen.push('wau-rand-u');
    if (c > 0 && bereiche[feld - 1] !== b) klassen.push('wau-rand-l');
    if (c < n - 1 && bereiche[feld + 1] !== b) klassen.push('wau-rand-r');
    return klassen.join(' ');
  });
}

/**
 * Ein Hundekopf. `umriss` ist die Form für die Leiste oben: voll in der Farbe
 * seines Bereichs, sonst nur als Linie. Auf dem Brett hat er Fellfarben.
 */
export function HundKopf({ voll, umriss = false }: { voll: boolean; umriss?: boolean }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`wau-kopf${umriss ? ' wau-kopf-marke' : ''}${voll ? ' wau-kopf-voll' : ''}`}
      aria-hidden="true"
    >
      <ellipse className="wau-ohr" cx="9" cy="17" rx="5.5" ry="10" transform="rotate(18 9 17)" />
      <ellipse className="wau-ohr" cx="31" cy="17" rx="5.5" ry="10" transform="rotate(-18 31 17)" />
      <circle className="wau-fell" cx="20" cy="21" r="13" />
      <ellipse className="wau-schnauze" cx="20" cy="27" rx="7.5" ry="5.5" />
      <circle className="wau-auge" cx="15" cy="19" r="1.9" />
      <circle className="wau-auge" cx="25" cy="19" r="1.9" />
      {/* Das Maul ist zu, bis sich der Hund freut und kläfft. */}
      <g className="wau-maul">
        <ellipse className="wau-maul-innen" cx="20" cy="29.4" rx="3.4" ry="2.6" />
        <ellipse className="wau-maul-zunge" cx="20" cy="30.6" rx="2" ry="1.2" />
      </g>
      <ellipse className="wau-nase" cx="20" cy="24.6" rx="2.8" ry="2" />
    </svg>
  );
}

/** Ein ✕, das das Feld fast ganz ausfüllt – als Schriftzeichen bliebe es zu klein. */
export function Kreuz() {
  return (
    <svg viewBox="0 0 10 10" className="wau-kreuz-bild" aria-hidden="true">
      <path d="M1.4 1.4 L8.6 8.6 M8.6 1.4 L1.4 8.6" />
    </svg>
  );
}
