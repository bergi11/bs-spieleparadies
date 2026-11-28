import {
  blauErlaubt,
  gelbErlaubt,
  grauVerfuegbar,
  gruenErlaubt,
  pinkErlaubt,
  type Blatt,
  type Eintrag,
} from './logic';
import { RUNDEN, type Bereich } from './sheet';
import * as kern from '../clever-shared/wuerfel';

/**
 * Würfel und Rundenablauf der Solo-Variante von Clever 4Ever.
 *
 * Der Ablauf selbst ist allen Spielen der Reihe gemeinsam und liegt in
 * `clever-shared/wuerfel.ts`. Hier wird er an die Farben und Regeln dieses
 * Blattes gebunden; die Namen bleiben, wie sie vor der Auslagerung waren.
 */

export type WuerfelFarbe = Bereich | 'weiss';

export type Wuerfel = kern.Wuerfel<WuerfelFarbe>;

/** Ein Satz: je ein Würfel pro Bereich, dazu der weiße Joker. */
export const WUERFEL_FARBEN: WuerfelFarbe[] = ['gelb', 'blau', 'grau', 'gruen', 'pink', 'weiss'];

export type Rng = kern.Rng;
export type Phase = kern.Phase;
export type Zugstand = kern.Zugstand<WuerfelFarbe>;

export const werfen = kern.werfen;
export const alleWuerfel = kern.alleWuerfel<WuerfelFarbe>;
export const nachWahl = kern.nachWahl<WuerfelFarbe>;
export const verzichten = kern.verzichten<WuerfelFarbe>;
export const aktivFertig = kern.aktivFertig;

export const neueRunde = (runde: number, rng: Rng): Zugstand => kern.neueRunde(runde, WUERFEL_FARBEN, rng);

/**
 * Der Wert des weißen Würfels dieser Runde – egal wo er gerade liegt. Für
 * Blau wird er als Spaltenangabe gebraucht, auch wenn er längst auf dem
 * Tablett liegt.
 */
export function weisserWert(stand: Zugstand): number | null {
  return alleWuerfel(stand).find((w) => w.farbe === 'weiss')?.wert ?? null;
}

// ---------------------------------------------------------- Silber polieren

/** Lässt sich dieser Würfel in die Richtung polieren? 1 und 6 sind die Grenzen. */
export const polierbar = (wuerfel: Wuerfel, richtung: 1 | -1) =>
  wuerfel.wert + richtung >= 1 && wuerfel.wert + richtung <= 6;

/**
 * Verändert einen Würfel um ±1. Jede Farbe kommt pro Runde nur einmal vor,
 * deshalb genügt sie zur Bestimmung – der Würfel wird überall gleich
 * angepasst, egal ob er offen liegt, auf dem Tablett oder auf einem Feld.
 *
 * Aus 1 wird nie 6 und umgekehrt: poliert wird, nicht umgedreht.
 */
export function polieren(stand: Zugstand, farbe: WuerfelFarbe, richtung: 1 | -1): Zugstand {
  const anpassen = (w: Wuerfel): Wuerfel =>
    w.farbe === farbe && polierbar(w, richtung) ? { ...w, wert: w.wert + richtung } : w;

  return {
    ...stand,
    offen: stand.offen.map(anpassen),
    tablett: stand.tablett.map(anpassen),
    passivFelder: stand.passivFelder.map(anpassen),
    felder: stand.felder.map((w) => (w === null ? null : anpassen(w))),
  };
}

// ------------------------------------------------------------ Passive Phase

/**
 * Die passive Phase im Solospiel: alle sechs Würfel werfen, die drei
 * niedrigsten kommen aufs Tablett, die drei hohen liegen auf den Würfelfeldern
 * des gedachten aktiven Spielers. Gewählt wird einer vom Tablett.
 */
export const startePassiv = (stand: Zugstand, rng: Rng): Zugstand =>
  kern.startePassiv(stand, WUERFEL_FARBEN, rng);

/**
 * In der passiven Phase wählbare Würfel. Normal ist das Tablett; nur wenn dort
 * nichts verwendbar ist, darf auf die Würfelfelder zurückgegriffen werden.
 */
export function passivWaehlbar(stand: Zugstand, blatt: Blatt): Wuerfel[] {
  const weiss = weisserWert(stand);
  return kern.passivWaehlbar(stand, (w) => moeglicheZiele(blatt, w, weiss).length > 0);
}

// --------------------------------------------------------------- Rundenwechsel

/** Nach der passiven Phase: nächste Runde oder Spielende. */
export const naechsteRunde = (stand: Zugstand, rng: Rng): Zugstand =>
  kern.naechsteRunde(stand, RUNDEN, WUERFEL_FARBEN, rng);

// ----------------------------------------------------------------- Zielsuche

export interface Ziel extends Eintrag {
  /** Kurzer Text für die Oberfläche, etwa "Reihe 2" oder "Fläche mit 4 Feldern". */
  beschreibung: string;
}

/**
 * Wo lässt sich dieser Würfel eintragen? Die Oberfläche hebt damit die
 * verwendbaren Bereiche hervor und darf nur diese Züge anbieten.
 *
 * Der weiße Würfel ist Joker für Gelb, Grau, Grün und Pink – für Blau nicht,
 * denn dort gibt er die Spalte vor. `weiss` ist sein Wert, egal wo er liegt.
 */
export function moeglicheZiele(blatt: Blatt, wuerfel: Wuerfel, weiss: number | null): Ziel[] {
  const bereiche: Bereich[] =
    wuerfel.farbe === 'weiss'
      ? ['gelb', 'grau', 'gruen', 'pink']
      : [wuerfel.farbe as Bereich];

  const ziele: Ziel[] = [];

  for (const bereich of bereiche) {
    const wert = wuerfel.wert;

    switch (bereich) {
      case 'gelb':
        for (let reihe = 0; reihe < 3; reihe++) {
          if (gelbErlaubt(blatt, reihe, wert)) {
            ziele.push({ bereich, wert, ziel: reihe, beschreibung: `Reihe ${reihe + 1}` });
          }
        }
        break;

      case 'blau': {
        // Zeile aus dem blauen Würfel, Spalte aus dem weißen.
        if (weiss === null) break;
        const zeile = wert - 1;
        const spalte = weiss - 1;
        if (blauErlaubt(blatt, zeile, spalte)) {
          ziele.push({
            bereich,
            wert,
            ziel: [zeile, spalte],
            beschreibung: `Zeile ${wert}, Spalte ${weiss}`,
          });
        }
        break;
      }

      case 'grau':
        for (const index of grauVerfuegbar(blatt, wert)) {
          ziele.push({ bereich, wert, ziel: index, beschreibung: `Teilfläche ${index + 1}` });
        }
        break;

      case 'gruen':
        for (const reihe of ['oben', 'unten'] as const) {
          if (gruenErlaubt(blatt, reihe)) {
            ziele.push({
              bereich,
              wert,
              ziel: reihe,
              beschreibung: reihe === 'oben' ? 'oberes Dreieck' : 'unteres Dreieck',
            });
          }
        }
        break;

      case 'pink':
        if (pinkErlaubt(blatt)) {
          ziele.push({ bereich, wert, beschreibung: 'nächstes Feld' });
        }
        break;
    }
  }

  return ziele;
}

/** Welche der offenen Würfel lassen sich überhaupt eintragen? */
export const nutzbareWuerfel = (stand: Zugstand, blatt: Blatt): Wuerfel[] => {
  const weiss = weisserWert(stand);
  return stand.offen.filter((w) => moeglicheZiele(blatt, w, weiss).length > 0);
};
