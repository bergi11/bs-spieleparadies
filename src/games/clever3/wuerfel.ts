import * as kern from '../clever-shared/wuerfel';
import {
  blauErlaubt,
  braunFelder,
  gelbFelder,
  halb,
  pinkEintrag,
  pinkNaechstesFeld,
  tuerkisFelder,
  type Blatt,
  type Eintrag,
  type GelbErlaubt,
} from './logic';
import { BEREICHE, PINK_BONI, PINK_FAKTOR, RUNDEN, type Bereich } from './sheet';

/**
 * Würfel und Zielsuche für Clever hoch drei. Der Rundenablauf kommt aus
 * `clever-shared/wuerfel.ts`; hier hängt dran, was dieses Blatt besonders
 * macht: Gelb hängt am Würfelfeld, Türkis an gleichen Würfeln, Blau an der
 * Summe mit dem weißen.
 */

export type WuerfelFarbe = Bereich | 'weiss';

export type Wuerfel = kern.Wuerfel<WuerfelFarbe>;
export type Zugstand = kern.Zugstand<WuerfelFarbe>;
export type Rng = kern.Rng;

/** Ein Satz: je ein Würfel pro Bereich, dazu der weiße Joker. */
export const WUERFEL_FARBEN: WuerfelFarbe[] = ['gelb', 'tuerkis', 'blau', 'braun', 'pink', 'weiss'];

export const neueRunde = (runde: number, rng: Rng): Zugstand => kern.neueRunde(runde, WUERFEL_FARBEN, rng);
export const startePassiv = (stand: Zugstand, rng: Rng): Zugstand => kern.startePassiv(stand, WUERFEL_FARBEN, rng);
export const naechsteRunde = (stand: Zugstand, rng: Rng): Zugstand =>
  kern.naechsteRunde(stand, RUNDEN, WUERFEL_FARBEN, rng);

// ------------------------------------------------------------------ Herkunft

/**
 * Woher ein Würfel kommt, entscheidet in Gelb und Türkis mit.
 * - `aktiv`: der aktive Spieler legt ihn auf Würfelfeld `feld` (0–2) – in
 *   Gelb zählt dann nur die Reihe mit derselben Nummer.
 * - `tablett`: vom Silbertablett oder als passiver Spieler – in Gelb nur
 *   graue Felder.
 * - `bonus`: ein ?-Bonus, kein echter Würfel. Gelb ist frei, Türkis bringt
 *   kein weiteres Kreuz, Blau nimmt die Zahl direkt als Summe.
 */
export type Herkunft = { art: 'aktiv'; feld: number } | { art: 'tablett' } | { art: 'bonus' };

export interface Kontext {
  herkunft: Herkunft;
  /** Wert des Partners für Blau: beim blauen Würfel der weiße und umgekehrt. */
  partner: number | null;
  /** Andere Würfel mit derselben Zahl – je eins gibt ein weiteres türkises Kreuz. */
  gleiche: number;
}

const partnerFarbe = (farbe: WuerfelFarbe): WuerfelFarbe | null =>
  farbe === 'blau' ? 'weiss' : farbe === 'weiss' ? 'blau' : null;

/**
 * Den Kontext eines Würfels aus dem Zugstand ableiten.
 *
 * `wert` ist die Zahl, mit der der Würfel eingetragen werden soll – mit der
 * Aktion „Beliebige Zahl“ kann sie vom Würfel abweichen. Für alles andere
 * (Tablett, gleiche Würfel, Partner) zählt die echte Augenzahl.
 *
 * `extra`: der Würfel kommt als Extrawürfel. Dann zählt, wo er gerade liegt –
 * auf einem eigenen Würfelfeld die Reihe dazu, sonst wie vom Tablett.
 */
export function kontextFuer(stand: Zugstand, wuerfel: Wuerfel, wert: number, extra = false): Kontext {
  const alle = kern.alleWuerfel(stand);
  const pf = partnerFarbe(wuerfel.farbe);
  const partner = pf ? (alle.find((w) => w.farbe === pf)?.wert ?? null) : null;
  const andere = (liste: (Wuerfel | null)[]) =>
    liste.filter((w): w is Wuerfel => w !== null && w.farbe !== wuerfel.farbe && w.wert === wert).length;

  if (stand.phase === 'aktiv') {
    const gleiche = andere(stand.felder);
    if (!extra) return { herkunft: { art: 'aktiv', feld: stand.felder.length }, partner, gleiche };
    const feld = stand.felder.findIndex((w) => w?.farbe === wuerfel.farbe);
    return { herkunft: feld === -1 ? { art: 'tablett' } : { art: 'aktiv', feld }, partner, gleiche };
  }

  return { herkunft: { art: 'tablett' }, partner, gleiche: andere(stand.tablett) };
}

export const BONUS_KONTEXT: Kontext = { herkunft: { art: 'bonus' }, partner: null, gleiche: 0 };

// ----------------------------------------------------------------- Zielsuche

export type Ziel = Eintrag & {
  /** Kurzer Text für die Oberfläche, etwa "Reihe II" oder "links". */
  beschreibung: string;
};

const REIHE = ['I', 'II', 'III'];

/**
 * Wo lässt sich dieser Würfel mit diesem Wert eintragen? Die Oberfläche hebt
 * damit die verwendbaren Bereiche hervor und darf nur diese Züge anbieten.
 *
 * Der weiße Würfel ist Joker für jede Farbe; für Blau zählt er zusammen mit
 * dem blauen, genau wie der blaue immer mit dem weißen zusammen zählt.
 */
export function moeglicheZiele(
  blatt: Blatt,
  wuerfel: { farbe: WuerfelFarbe; wert: number },
  kontext: Kontext,
): Ziel[] {
  const bereiche: Bereich[] = wuerfel.farbe === 'weiss' ? BEREICHE : [wuerfel.farbe];
  const { herkunft } = kontext;
  const wert = wuerfel.wert;
  const ziele: Ziel[] = [];

  for (const bereich of bereiche) {
    switch (bereich) {
      case 'gelb': {
        const erlaubt: GelbErlaubt =
          herkunft.art === 'bonus' ? 'alle' : herkunft.art === 'tablett' ? 'grau' : { reihe: herkunft.feld };
        for (const ziel of gelbFelder(blatt, wert, erlaubt)) {
          ziele.push({ bereich, wert, ziel, beschreibung: `Reihe ${REIHE[ziel[0]]}` });
        }
        break;
      }

      case 'tuerkis': {
        const frei = tuerkisFelder(blatt, wert);
        // Mehr Kreuze als freie Felder gibt es nicht.
        const extraKreuze = Math.min(kontext.gleiche, frei.length - 1);
        for (const ziel of frei) {
          ziele.push({
            bereich,
            wert,
            ziel,
            extraKreuze: herkunft.art === 'bonus' ? 0 : Math.max(0, extraKreuze),
            beschreibung: `Reihe ${ziel[0] + 1}`,
          });
        }
        break;
      }

      case 'blau': {
        const summe = herkunft.art === 'bonus' ? wert : kontext.partner === null ? null : wert + kontext.partner;
        if (summe === null) break;
        for (const seite of ['links', 'rechts'] as const) {
          if (blauErlaubt(blatt, seite, summe)) {
            ziele.push({ bereich, wert: summe, ziel: seite, beschreibung: `${summe} ${seite}` });
          }
        }
        break;
      }

      case 'braun':
        for (const feld of braunFelder(blatt, wert)) {
          ziele.push({ bereich, wert, ziel: feld, beschreibung: `Feld ${feld + 1}` });
        }
        break;

      case 'pink': {
        const feld = pinkNaechstesFeld(blatt);
        if (feld === -1) break;
        ziele.push({ bereich, wert, ziel: 'halb', beschreibung: pinkText(feld, wert, 'halb') });
        // Im ersten Feld gibt es keine Wahl, nur den halben Wert.
        if (PINK_FAKTOR[feld] !== null) {
          ziele.push({ bereich, wert, ziel: 'mal', beschreibung: pinkText(feld, wert, 'mal') });
        }
        break;
      }
    }
  }

  return ziele;
}

function pinkText(feld: number, wert: number, art: 'halb' | 'mal'): string {
  const eintrag = pinkEintrag(feld, wert, art);
  if (PINK_FAKTOR[feld] === null) return `½ von ${wert} = ${halb(wert)}`;
  if (art === 'mal') return `${wert} × ${PINK_FAKTOR[feld]} = ${eintrag}`;
  return PINK_BONI[feld] ? `½ = ${eintrag} + Bonus` : `½ = ${eintrag}`;
}

/** Ziele eines Würfels im Zugstand, mit seinem eigenen oder einem gewählten Wert. */
export function zieleImStand(blatt: Blatt, stand: Zugstand, wuerfel: Wuerfel, wert = wuerfel.wert, extra = false) {
  return moeglicheZiele(blatt, { farbe: wuerfel.farbe, wert }, kontextFuer(stand, wuerfel, wert, extra));
}

/**
 * In der passiven Phase wählbare Würfel: vom Tablett, nur wenn dort nichts
 * passt, von den Würfelfeldern des gedachten aktiven Spielers.
 */
export const passivWaehlbar = (stand: Zugstand, blatt: Blatt): Wuerfel[] =>
  kern.passivWaehlbar(stand, (w) => zieleImStand(blatt, stand, w).length > 0);
