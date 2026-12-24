/**
 * Was Spiel und Tutorial von "Waudoku" gleich zeichnen: ✕, die dicken
 * Bereichsgrenzen und die Namen der Bereichsfarben. Die Tiere stehen in
 * `tierbilder.tsx`.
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

/** Ein ✕, das das Feld fast ganz ausfüllt – als Schriftzeichen bliebe es zu klein. */
export function Kreuz() {
  return (
    <svg viewBox="0 0 10 10" className="wau-kreuz-bild" aria-hidden="true">
      <path d="M1.4 1.4 L8.6 8.6 M8.6 1.4 L1.4 8.6" />
    </svg>
  );
}
