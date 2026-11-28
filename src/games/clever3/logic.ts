import { fuchsPunkte, titelFuer } from '../clever-shared/wuerfel';
import {
  AKTION_ENDBONUS,
  AKTION_LAENGE,
  BELIEBIG_FELDER,
  BLAU_BONI_LINKS,
  BLAU_BONI_RECHTS,
  BLAU_FELDER,
  BLAU_MITTE,
  BLAU_PUNKTE,
  BLAU_RAND_OBEN,
  BLAU_RAND_PUNKTE,
  BLAU_RAND_UNTEN,
  BRAUN_BONI,
  BRAUN_PUNKTE,
  BRAUN_ZAHLEN,
  GELB_BONI,
  GELB_GRAU,
  GELB_PUNKTE,
  GELB_REIHEN,
  GELB_SPALTEN,
  PINK_BONI,
  PINK_FAKTOR,
  TITEL,
  TUERKIS_FARBIG,
  TUERKIS_PUNKTE,
  TUERKIS_REIHEN,
  TUERKIS_REIHEN_BONI,
  TUERKIS_SPALTEN,
  TUERKIS_SPALTEN_BONI,
  type Aktion,
  type Bereich,
  type Bonus,
} from './sheet';

/**
 * Regelkern von Clever hoch drei. Bewusst ohne React und ohne Zufall: alle
 * Funktionen sind rein, damit sie sich einzeln prüfen lassen. Woher ein
 * Würfel kommt (aktiv, Tablett, Bonus), entscheidet `wuerfel.ts` darüber.
 *
 * Anders als bei Clever 4Ever stehen die Aktionsleisten mit im Blatt: am Ende
 * der Neuwurf-Leiste wartet ein Fuchs, und Füchse gehören zur Wertung.
 */

export interface Leiste {
  /** Eingekreiste Felder, von links. */
  frei: number;
  /** Davon schon durchgestrichen. */
  benutzt: number;
}

export interface Aktionen {
  neuwurf: Leiste;
  extra: Leiste;
  /**
   * Bei „Beliebige Zahl“ zählt, *welches* Feld man nimmt – die ersten vier
   * tragen eine feste Zahl. Deshalb je Feld ein Haken statt eines Zählers.
   */
  beliebig: { frei: number; benutzt: boolean[] };
}

export interface Blatt {
  /** 3×6, Spalte = Zahl − 1. */
  gelb: boolean[][];
  /** 5×6, Spalte = Zahl − 1. */
  tuerkis: boolean[][];
  /** Je 6 Felder vom Mittelfeld nach außen; null = leer. */
  blauLinks: (number | null)[];
  blauRechts: (number | null)[];
  /** 12 Felder; angekreuzt oder nicht. Übersprungene bleiben leer. */
  braun: boolean[];
  /** 12 eingetragene Zahlen. */
  pink: (number | null)[];
  /** Je Pinkfeld: wurde der Bonus genommen (halber Wert)? */
  pinkBonus: boolean[];
  aktionen: Aktionen;
  fuechse: number;
}

export function leeresBlatt(): Blatt {
  return {
    gelb: Array.from({ length: GELB_REIHEN }, () => Array<boolean>(GELB_SPALTEN).fill(false)),
    tuerkis: Array.from({ length: TUERKIS_REIHEN }, () => Array<boolean>(TUERKIS_SPALTEN).fill(false)),
    blauLinks: Array<number | null>(BLAU_FELDER).fill(null),
    blauRechts: Array<number | null>(BLAU_FELDER).fill(null),
    braun: Array<boolean>(BRAUN_ZAHLEN.length).fill(false),
    pink: Array<number | null>(PINK_FAKTOR.length).fill(null),
    pinkBonus: Array<boolean>(PINK_FAKTOR.length).fill(false),
    aktionen: {
      neuwurf: { frei: 0, benutzt: 0 },
      extra: { frei: 0, benutzt: 0 },
      beliebig: { frei: 0, benutzt: Array<boolean>(AKTION_LAENGE).fill(false) },
    },
    fuechse: 0,
  };
}

// ------------------------------------------------------------------ Gelb

/** Welche Felder ein Würfel in Gelb ankreuzen darf. */
export type GelbErlaubt = 'alle' | 'grau' | { reihe: number };

/** Freie gelbe Felder mit dieser Zahl, eingeschränkt nach Herkunft des Würfels. */
export function gelbFelder(blatt: Blatt, wert: number, erlaubt: GelbErlaubt): [number, number][] {
  const spalte = wert - 1;
  const felder: [number, number][] = [];
  for (let r = 0; r < GELB_REIHEN; r++) {
    if (blatt.gelb[r][spalte]) continue;
    if (erlaubt === 'grau' && !GELB_GRAU[r][spalte]) continue;
    if (typeof erlaubt === 'object' && erlaubt.reihe !== r) continue;
    felder.push([r, spalte]);
  }
  return felder;
}

// ---------------------------------------------------------------- Türkis

export const tuerkisFarbig = (r: number, c: number) => c < TUERKIS_FARBIG[r];

/** Freie türkise Felder mit dieser Zahl – Kreuze dürfen in jeder Reihe stehen. */
export function tuerkisFelder(blatt: Blatt, wert: number): [number, number][] {
  const spalte = wert - 1;
  const felder: [number, number][] = [];
  for (let r = 0; r < TUERKIS_REIHEN; r++) {
    if (!blatt.tuerkis[r][spalte]) felder.push([r, spalte]);
  }
  return felder;
}

const tuerkisReiheKomplett = (blatt: Blatt, r: number) =>
  TUERKIS_FARBIG[r] > 0 && blatt.tuerkis[r].every((x, c) => x || !tuerkisFarbig(r, c));

const tuerkisSpalteKomplett = (blatt: Blatt, c: number) =>
  blatt.tuerkis.every((zeile, r) => zeile[c] || !tuerkisFarbig(r, c));

// ------------------------------------------------------------------ Blau

export type BlauSeite = 'links' | 'rechts';

const blauFelder = (blatt: Blatt, seite: BlauSeite) => (seite === 'links' ? blatt.blauLinks : blatt.blauRechts);

export function blauNaechstesFeld(blatt: Blatt, seite: BlauSeite): number {
  return blauFelder(blatt, seite).findIndex((w) => w === null);
}

/**
 * Links nur genau eins weniger als im Feld davor, rechts genau eins mehr.
 * Die 7 darf jederzeit kommen und setzt die Folge neu an. Das Mittelfeld
 * steht fest auf 7.
 */
export function blauErlaubt(blatt: Blatt, seite: BlauSeite, summe: number): boolean {
  const felder = blauFelder(blatt, seite);
  const feld = felder.findIndex((w) => w === null);
  if (feld === -1) return false;
  if (summe === BLAU_MITTE) return true;
  const vorher = feld === 0 ? BLAU_MITTE : felder[feld - 1]!;
  return summe === vorher + (seite === 'links' ? -1 : 1);
}

/** Alle Summen, die gerade irgendwo in Blau passen – für den ?-Bonus. */
export function blauWerte(blatt: Blatt): number[] {
  const werte: number[] = [];
  for (let summe = 2; summe <= 12; summe++) {
    if (blauErlaubt(blatt, 'links', summe) || blauErlaubt(blatt, 'rechts', summe)) werte.push(summe);
  }
  return werte;
}

// ----------------------------------------------------------------- Braun

/** Das am weitesten rechts angekreuzte Feld, -1 wenn noch keines. */
export const braunLetztes = (blatt: Blatt) => blatt.braun.lastIndexOf(true);

/**
 * Nur rechts vom letzten Kreuz, und nur Felder mit genau dieser Zahl.
 * Überspringen ist erlaubt – das Übersprungene ist dann aber verloren.
 */
export function braunFelder(blatt: Blatt, wert: number): number[] {
  const ab = braunLetztes(blatt) + 1;
  const felder: number[] = [];
  for (let i = ab; i < BRAUN_ZAHLEN.length; i++) if (BRAUN_ZAHLEN[i] === wert) felder.push(i);
  return felder;
}

// ------------------------------------------------------------------ Pink

export const pinkNaechstesFeld = (blatt: Blatt) => blatt.pink.findIndex((w) => w === null);

export const halb = (wert: number) => Math.ceil(wert / 2);

/**
 * Was eine Wahl in Pink einträgt. Im ersten Feld gibt es keine Wahl: immer
 * der halbe Wert, ohne Bonus.
 */
export function pinkEintrag(feld: number, wert: number, art: 'halb' | 'mal'): number {
  const faktor = PINK_FAKTOR[feld];
  if (faktor === null || art === 'halb') return halb(wert);
  return wert * faktor;
}

// -------------------------------------------------------------- Eintragen

export type Eintrag =
  | { bereich: 'gelb'; wert: number; ziel: [number, number] }
  /** `extraKreuze`: so viele weitere Kreuze in derselben Spalte folgen. */
  | { bereich: 'tuerkis'; wert: number; ziel: [number, number]; extraKreuze?: number }
  /** `wert` ist hier die Summe aus blauem und weißem Würfel. */
  | { bereich: 'blau'; wert: number; ziel: BlauSeite }
  | { bereich: 'braun'; wert: number; ziel: number }
  | { bereich: 'pink'; wert: number; ziel: 'halb' | 'mal' };

/**
 * Trägt einen Würfel ein und liefert das neue Blatt samt der dadurch
 * ausgelösten Boni – noch unverbucht, siehe `verbuchen`. Wirft, wenn der Zug
 * nicht erlaubt ist; die Oberfläche darf nur erlaubte Züge anbieten.
 */
export function eintragen(blatt: Blatt, eintrag: Eintrag): { blatt: Blatt; boni: Bonus[] } {
  const neu = strukturKopie(blatt);
  const boni: Bonus[] = [];
  const push = (b: Bonus | null | undefined) => {
    if (b) boni.push(b);
  };

  switch (eintrag.bereich) {
    case 'gelb': {
      const [r, c] = eintrag.ziel;
      if (c !== eintrag.wert - 1 || blatt.gelb[r][c]) throw new Error('Gelb: Feld nicht frei.');
      neu.gelb[r][c] = true;
      // Ein Bonus liegt zwischen zwei Reihen und braucht beide Kreuze.
      if (r > 0 && neu.gelb[r - 1][c]) push(GELB_BONI[r - 1][c]);
      if (r < GELB_REIHEN - 1 && neu.gelb[r + 1][c]) push(GELB_BONI[r][c]);
      break;
    }
    case 'tuerkis': {
      const [r, c] = eintrag.ziel;
      if (c !== eintrag.wert - 1 || blatt.tuerkis[r][c]) throw new Error('Türkis: Feld nicht frei.');
      neu.tuerkis[r][c] = true;
      // Weitere Kreuze zuerst: sie gehören noch zum selben Zug.
      for (let i = 0; i < (eintrag.extraKreuze ?? 0); i++) boni.push({ art: 'kreuz', wert: eintrag.wert });
      if (!tuerkisReiheKomplett(blatt, r) && tuerkisReiheKomplett(neu, r)) push(TUERKIS_REIHEN_BONI[r]);
      if (!tuerkisSpalteKomplett(blatt, c) && tuerkisSpalteKomplett(neu, c)) push(TUERKIS_SPALTEN_BONI[c]);
      break;
    }
    case 'blau': {
      const seite = eintrag.ziel;
      if (!blauErlaubt(blatt, seite, eintrag.wert)) throw new Error('Blau: Zahl passt nicht.');
      const feld = blauNaechstesFeld(blatt, seite);
      if (seite === 'links') {
        neu.blauLinks[feld] = eintrag.wert;
        push(BLAU_BONI_LINKS[feld]);
      } else {
        neu.blauRechts[feld] = eintrag.wert;
        push(BLAU_BONI_RECHTS[feld]);
      }
      break;
    }
    case 'braun': {
      const feld = eintrag.ziel;
      if (!braunFelder(blatt, eintrag.wert).includes(feld)) throw new Error('Braun: Feld nicht wählbar.');
      neu.braun[feld] = true;
      if (feld > 0 && neu.braun[feld - 1]) push(BRAUN_BONI[feld - 1]);
      if (feld < BRAUN_ZAHLEN.length - 1 && neu.braun[feld + 1]) push(BRAUN_BONI[feld]);
      break;
    }
    case 'pink': {
      const feld = pinkNaechstesFeld(blatt);
      if (feld === -1) throw new Error('Pink: Leiste voll.');
      neu.pink[feld] = pinkEintrag(feld, eintrag.wert, eintrag.ziel);
      if (eintrag.ziel === 'halb' && PINK_FAKTOR[feld] !== null) {
        neu.pinkBonus[feld] = true;
        push(PINK_BONI[feld]);
      }
      break;
    }
  }

  return { blatt: neu, boni };
}

/**
 * Verbucht Boni auf dem Blatt: Füchse werden gezählt, Aktionen kreisen das
 * nächste Feld ihrer Leiste ein (mit dem Endbonus beim letzten). Übrig bleibt,
 * was sofort eingelöst werden muss – ?-Boni und weitere türkise Kreuze.
 */
export function verbuchen(blatt: Blatt, boni: Bonus[]): { blatt: Blatt; offen: Bonus[] } {
  let neu = blatt;
  const offen: Bonus[] = [];
  const warteschlange = [...boni];

  while (warteschlange.length) {
    const bonus = warteschlange.shift()!;
    switch (bonus.art) {
      case 'fuchs':
        neu = { ...neu, fuechse: neu.fuechse + 1 };
        break;
      case 'neuwurf':
      case 'beliebig':
      case 'extra': {
        const leiste = neu.aktionen[bonus.art];
        // Eine volle Leiste nimmt nichts mehr auf – der Bonus verfällt.
        if (leiste.frei >= AKTION_LAENGE) break;
        const frei = leiste.frei + 1;
        neu = { ...neu, aktionen: { ...neu.aktionen, [bonus.art]: { ...leiste, frei } } };
        if (frei === AKTION_LAENGE) warteschlange.unshift(AKTION_ENDBONUS[bonus.art]);
        break;
      }
      default:
        offen.push(bonus);
    }
  }

  return { blatt: neu, offen };
}

/**
 * Weitere türkise Kreuze sind nur so lange möglich, wie die Spalte freie
 * Felder hat. Was keinen Platz mehr findet, fällt aus der Warteschlange.
 */
export function boniBereinigen(blatt: Blatt, boni: Bonus[]): Bonus[] {
  const vergeben = new Map<number, number>();
  return boni.filter((b) => {
    if (b.art !== 'kreuz') return true;
    const n = (vergeben.get(b.wert) ?? 0) + 1;
    if (n > tuerkisFelder(blatt, b.wert).length) return false;
    vergeben.set(b.wert, n);
    return true;
  });
}

function strukturKopie(blatt: Blatt): Blatt {
  return {
    gelb: blatt.gelb.map((z) => [...z]),
    tuerkis: blatt.tuerkis.map((z) => [...z]),
    blauLinks: [...blatt.blauLinks],
    blauRechts: [...blatt.blauRechts],
    braun: [...blatt.braun],
    pink: [...blatt.pink],
    pinkBonus: [...blatt.pinkBonus],
    aktionen: {
      neuwurf: { ...blatt.aktionen.neuwurf },
      extra: { ...blatt.aktionen.extra },
      beliebig: { frei: blatt.aktionen.beliebig.frei, benutzt: [...blatt.aktionen.beliebig.benutzt] },
    },
    fuechse: blatt.fuechse,
  };
}

// --------------------------------------------------------------- Aktionen

export const aktionFrei = (blatt: Blatt, aktion: Exclude<Aktion, 'beliebig'>) =>
  blatt.aktionen[aktion].frei - blatt.aktionen[aktion].benutzt;

export function aktionBenutzen(blatt: Blatt, aktion: Exclude<Aktion, 'beliebig'>): Blatt {
  if (aktionFrei(blatt, aktion) <= 0) throw new Error('Aktion nicht verfügbar.');
  const leiste = blatt.aktionen[aktion];
  return { ...blatt, aktionen: { ...blatt.aktionen, [aktion]: { ...leiste, benutzt: leiste.benutzt + 1 } } };
}

/** Eingekreiste und noch nicht verbrauchte Felder der Leiste „Beliebige Zahl“. */
const beliebigOffen = (blatt: Blatt) =>
  BELIEBIG_FELDER.map((zahl, i) => ({ zahl, i })).filter(
    ({ i }) => i < blatt.aktionen.beliebig.frei && !blatt.aktionen.beliebig.benutzt[i],
  );

export const beliebigAnzahl = (blatt: Blatt) => beliebigOffen(blatt).length;

/** Welche Zahlen sich mit den offenen Feldern gerade einstellen lassen. */
export function beliebigWerte(blatt: Blatt): number[] {
  const offen = beliebigOffen(blatt);
  if (offen.some((o) => o.zahl === null)) return [1, 2, 3, 4, 5, 6];
  return [...new Set(offen.map((o) => o.zahl as number))].sort((a, b) => a - b);
}

/**
 * Welches Feld für diese Zahl verbraucht wird. Ein passendes Zahlenfeld geht
 * vor, damit die freien „?“ für Zahlen übrig bleiben, die sonst nicht gehen.
 */
export function beliebigFeld(blatt: Blatt, wert: number): number {
  const offen = beliebigOffen(blatt);
  return (offen.find((o) => o.zahl === wert) ?? offen.find((o) => o.zahl === null))?.i ?? -1;
}

export function beliebigBenutzen(blatt: Blatt, wert: number): Blatt {
  const feld = beliebigFeld(blatt, wert);
  if (feld === -1) throw new Error('Beliebige Zahl: kein passendes Feld.');
  const benutzt = [...blatt.aktionen.beliebig.benutzt];
  benutzt[feld] = true;
  return { ...blatt, aktionen: { ...blatt.aktionen, beliebig: { ...blatt.aktionen.beliebig, benutzt } } };
}

// ----------------------------------------------------------------- Füchse

export interface FuchsQuelle {
  bereich: Bereich | 'neuwurf';
  erreicht: boolean;
}

/**
 * Woher es Füchse gibt und welche davon schon geholt sind – aus dem Blatt
 * abgeleitet, damit Anzeige und Zähler nicht auseinanderlaufen können.
 */
export function fuchsQuellen(blatt: Blatt): FuchsQuelle[] {
  const quellen: FuchsQuelle[] = [];

  GELB_BONI.forEach((reihe, r) =>
    reihe.forEach((b, c) => {
      if (b?.art === 'fuchs') quellen.push({ bereich: 'gelb', erreicht: blatt.gelb[r][c] && blatt.gelb[r + 1][c] });
    }),
  );
  TUERKIS_REIHEN_BONI.forEach((b, r) => {
    if (b?.art === 'fuchs') quellen.push({ bereich: 'tuerkis', erreicht: tuerkisReiheKomplett(blatt, r) });
  });
  TUERKIS_SPALTEN_BONI.forEach((b, c) => {
    if (b.art === 'fuchs') quellen.push({ bereich: 'tuerkis', erreicht: tuerkisSpalteKomplett(blatt, c) });
  });
  BLAU_BONI_LINKS.forEach((b, i) => {
    if (b?.art === 'fuchs') quellen.push({ bereich: 'blau', erreicht: blatt.blauLinks[i] !== null });
  });
  BLAU_BONI_RECHTS.forEach((b, i) => {
    if (b?.art === 'fuchs') quellen.push({ bereich: 'blau', erreicht: blatt.blauRechts[i] !== null });
  });
  for (const [i, b] of Object.entries(BRAUN_BONI)) {
    const feld = Number(i);
    if (b.art === 'fuchs') quellen.push({ bereich: 'braun', erreicht: blatt.braun[feld] && blatt.braun[feld + 1] });
  }
  PINK_BONI.forEach((b, i) => {
    if (b?.art === 'fuchs') quellen.push({ bereich: 'pink', erreicht: blatt.pinkBonus[i] });
  });
  if (AKTION_ENDBONUS.neuwurf.art === 'fuchs') {
    quellen.push({ bereich: 'neuwurf', erreicht: blatt.aktionen.neuwurf.frei >= AKTION_LAENGE });
  }

  return quellen;
}

// --------------------------------------------------------------- Wertung

export function punkteGelb(blatt: Blatt): number {
  return blatt.gelb.reduce((s, reihe) => s + GELB_PUNKTE[reihe.filter(Boolean).length], 0);
}

export function punkteTuerkis(blatt: Blatt): number {
  return blatt.tuerkis.reduce((s, reihe) => s + TUERKIS_PUNKTE[reihe.filter(Boolean).length], 0);
}

/**
 * Punkte über dem äußersten Feld je Seite, dazu 4 für jede eingetragene Zahl
 * bis 4 und ab 10.
 */
export function punkteBlau(blatt: Blatt): number {
  const aussen = (felder: (number | null)[]) => {
    const letztes = felder.reduce<number>((l, w, i) => (w !== null ? i : l), -1);
    return letztes >= 0 ? BLAU_PUNKTE[letztes] : 0;
  };
  const rand = [...blatt.blauLinks, ...blatt.blauRechts].filter(
    (w) => w !== null && (w <= BLAU_RAND_UNTEN || w >= BLAU_RAND_OBEN),
  ).length;
  return aussen(blatt.blauLinks) + aussen(blatt.blauRechts) + rand * BLAU_RAND_PUNKTE;
}

export function punkteBraun(blatt: Blatt): number {
  return BRAUN_PUNKTE[blatt.braun.filter(Boolean).length];
}

export function punktePink(blatt: Blatt): number {
  return blatt.pink.reduce<number>((s, w) => s + (w ?? 0), 0);
}

export interface Wertung {
  gelb: number;
  tuerkis: number;
  blau: number;
  braun: number;
  pink: number;
  fuechse: number;
  gesamt: number;
  titel: string;
}

export function werten(blatt: Blatt): Wertung {
  const gelb = punkteGelb(blatt);
  const tuerkis = punkteTuerkis(blatt);
  const blau = punkteBlau(blatt);
  const braun = punkteBraun(blatt);
  const pink = punktePink(blatt);
  const fuechse = fuchsPunkte(blatt.fuechse, [gelb, tuerkis, blau, braun, pink]);
  const gesamt = gelb + tuerkis + blau + braun + pink + fuechse;
  return { gelb, tuerkis, blau, braun, pink, fuechse, gesamt, titel: titelFuer(gesamt, TITEL) };
}
