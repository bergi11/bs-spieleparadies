/**
 * Die Tiere, die man in "Waudoku" setzen kann. Am Rätsel ändert die Wahl
 * nichts – im Regelkern heißt jedes Tier weiterhin `HUND`.
 *
 * Wie sie aussehen, steht in `tierbilder.tsx`, wie sie sich freuen, in
 * `styles.css` (`.wau-tier-*`).
 */

export type TierId = 'hund' | 'katze' | 'kuh' | 'hahn' | 'frosch';

export interface Tier {
  /** Steht im Spielstand und in den Klassennamen – nicht umbenennen. */
  id: TierId;
  name: string;
  mehrzahl: string;
  /** „von zwei Fröschen“ */
  dativ: string;
  weiblich: boolean;
  emoji: string;
  /** Der Ausruf auf dem Ergebnisblatt. */
  ruf: string;
}

export const HUND_TIER: Tier = {
  id: 'hund',
  name: 'Hund',
  mehrzahl: 'Hunde',
  dativ: 'Hunden',
  weiblich: false,
  emoji: '🐶',
  ruf: 'Wuff!',
};

export const TIERE: Tier[] = [
  HUND_TIER,
  {
    id: 'katze',
    name: 'Katze',
    mehrzahl: 'Katzen',
    dativ: 'Katzen',
    weiblich: true,
    emoji: '🐱',
    ruf: 'Miau!',
  },
  {
    id: 'kuh',
    name: 'Kuh',
    mehrzahl: 'Kühe',
    dativ: 'Kühen',
    weiblich: true,
    emoji: '🐮',
    ruf: 'Muh!',
  },
  {
    id: 'hahn',
    name: 'Hahn',
    mehrzahl: 'Hähne',
    dativ: 'Hähnen',
    weiblich: false,
    emoji: '🐓',
    ruf: 'Kikeriki!',
  },
  {
    id: 'frosch',
    name: 'Frosch',
    mehrzahl: 'Frösche',
    dativ: 'Fröschen',
    weiblich: false,
    emoji: '🐸',
    ruf: 'Quak!',
  },
];

/** Stände von vor der Wahl haben kein Tier – dort bleibt es beim Hund. */
export const tierVon = (id: unknown): Tier => TIERE.find((t) => t.id === id) ?? HUND_TIER;

/**
 * Setzt das Tier in einen Text ein: `{Tier}`, `{Tiere}` und `{Tieren}` werden
 * zum Namen, `{ein|eine}` wählt nach dem Geschlecht. So steht jeder Satz nur
 * einmal da und stimmt trotzdem für Hund und Katze.
 */
export function mitTier(text: string, tier: Tier): string {
  return text.replace(/\{([^{}]*)\}/g, (ganz, inhalt: string) => {
    if (inhalt === 'Tier') return tier.name;
    if (inhalt === 'Tiere') return tier.mehrzahl;
    if (inhalt === 'Tieren') return tier.dativ;
    const formen = inhalt.split('|');
    return formen.length === 2 ? formen[tier.weiblich ? 1 : 0] : ganz;
  });
}
