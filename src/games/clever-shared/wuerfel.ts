/**
 * Würfel und Rundenablauf der Solo-Variante, gemeinsam für alle Spiele der
 * „Ganz schön clever“-Reihe.
 *
 * Der Ablauf ist in allen Teilen gleich: drei Würfe als aktiver Spieler,
 * niedrigere Würfel wandern aufs Silbertablett, danach eine passive Phase mit
 * den drei niedrigsten eines frischen Wurfs. Was sich unterscheidet – welche
 * Farben es gibt und wo ein Würfel hinpasst –, kommt als Parameter herein.
 *
 * Bewusst ohne React. Der Zufall kommt von außen (`Rng`), damit sich ganze
 * Runden mit festen Würfelfolgen durchspielen und prüfen lassen.
 */

export interface Wuerfel<F extends string = string> {
  farbe: F;
  wert: number;
}

export type Rng = () => number;

const wuerfelWert = (rng: Rng) => 1 + Math.floor(rng() * 6);

export const werfen = <F extends string>(farben: F[], rng: Rng): Wuerfel<F>[] =>
  farben.map((farbe) => ({ farbe, wert: wuerfelWert(rng) }));

// ------------------------------------------------------------------ Zustand

export type Phase = 'aktiv' | 'passiv' | 'spielende';

export interface Zugstand<F extends string = string> {
  /** 1 bis Rundenzahl. */
  runde: number;
  phase: Phase;
  /** Nummer des Wurfs in der aktiven Phase, 1 bis 3. */
  wurf: number;
  /** Aktuell wählbare Würfel. */
  offen: Wuerfel<F>[];
  /** Silbernes Tablett. In der passiven Phase sind das die wählbaren Würfel. */
  tablett: Wuerfel<F>[];
  /**
   * Die drei Würfelfelder. `null` steht für einen verfallenen Wurf – das Feld
   * bleibt leer und ist trotzdem verbraucht.
   */
  felder: (Wuerfel<F> | null)[];
  /**
   * Passive Phase: die drei hohen Würfel, die der gedachte aktive Spieler
   * genommen hätte. Nur wählbar, wenn vom Tablett nichts geht.
   */
  passivFelder: Wuerfel<F>[];
  /**
   * Passive Phase: der Würfel ist genommen. Die Runde endet trotzdem nicht von
   * selbst – Aktionen wie der Extrawürfel dürfen danach noch eingesetzt
   * werden, und dafür müssen die Würfel der Runde liegen bleiben.
   */
  passivFertig?: boolean;
}

export function neueRunde<F extends string>(runde: number, farben: F[], rng: Rng): Zugstand<F> {
  return {
    runde,
    phase: 'aktiv',
    wurf: 1,
    offen: werfen(farben, rng),
    tablett: [],
    felder: [],
    passivFelder: [],
  };
}

/**
 * Alle Würfel dieser Runde, egal wo sie liegen. Die Aktion „Extrawürfel" darf
 * sich einen davon aussuchen – auch einen, der schon benutzt wurde.
 */
export function alleWuerfel<F extends string>(stand: Zugstand<F>): Wuerfel<F>[] {
  return [
    ...stand.offen,
    ...stand.tablett,
    ...stand.passivFelder,
    ...stand.felder.filter((w): w is Wuerfel<F> => w !== null),
  ];
}

// -------------------------------------------------------------- Aktive Phase

/**
 * Einen Würfel nehmen. Er kommt auf das nächste Würfelfeld, alle **niedrigeren**
 * wandern aufs Tablett – gleiche Werte bleiben, die sind nicht niedriger.
 * Danach wird mit dem Rest weitergewürfelt.
 */
export function nachWahl<F extends string>(stand: Zugstand<F>, index: number, rng: Rng): Zugstand<F> {
  if (stand.phase !== 'aktiv') throw new Error('Wahl nur in der aktiven Phase.');
  const gewaehlt = stand.offen[index];
  if (!gewaehlt) throw new Error('Diesen Würfel gibt es nicht.');

  const rest = stand.offen.filter((_, i) => i !== index);
  const abgelegt = rest.filter((w) => w.wert < gewaehlt.wert);
  const inHand = rest.filter((w) => w.wert >= gewaehlt.wert);

  const felder = [...stand.felder, gewaehlt];
  const tablett = [...stand.tablett, ...abgelegt];

  // Nach drei Würfeln oder wenn nichts mehr übrig ist, ist die aktive Phase
  // vorbei; alles Verbliebene kommt aufs Tablett.
  if (felder.length >= 3 || inHand.length === 0) {
    return { ...stand, felder, tablett: [...tablett, ...inHand], offen: [], wurf: stand.wurf };
  }

  return {
    ...stand,
    felder,
    tablett,
    wurf: stand.wurf + 1,
    offen: werfen(
      inHand.map((w) => w.farbe),
      rng,
    ),
  };
}

/**
 * Auf den Wurf verzichten. Der Wurf verfällt und ein Würfelfeld bleibt leer,
 * ist aber verbraucht – deshalb ist Verzichten teuer.
 */
export function verzichten<F extends string>(stand: Zugstand<F>, rng: Rng): Zugstand<F> {
  if (stand.phase !== 'aktiv') throw new Error('Verzicht nur in der aktiven Phase.');

  const felder = [...stand.felder, null];
  if (felder.length >= 3) {
    return { ...stand, felder, tablett: [...stand.tablett, ...stand.offen], offen: [] };
  }

  return {
    ...stand,
    felder,
    wurf: stand.wurf + 1,
    offen: werfen(
      stand.offen.map((w) => w.farbe),
      rng,
    ),
  };
}

export const aktivFertig = (stand: Zugstand) => stand.phase === 'aktiv' && stand.offen.length === 0;

/** Aktion „Neuwurf": die gerade geworfenen Würfel noch einmal werfen. */
export function neuWerfen<F extends string>(stand: Zugstand<F>, rng: Rng): Zugstand<F> {
  return {
    ...stand,
    offen: werfen(
      stand.offen.map((w) => w.farbe),
      rng,
    ),
  };
}

// ------------------------------------------------------------ Passive Phase

/**
 * Die passive Phase im Solospiel: alle sechs Würfel werfen, die drei
 * niedrigsten kommen aufs Tablett, die drei hohen liegen auf den Würfelfeldern
 * des gedachten aktiven Spielers. Gewählt wird einer vom Tablett.
 *
 * `farben` ist zugleich die Reihenfolge für Gleichstände: so wird derselbe
 * Wurf immer gleich aufgeteilt.
 */
export function startePassiv<F extends string>(stand: Zugstand<F>, farben: F[], rng: Rng): Zugstand<F> {
  const wurf = werfen(farben, rng);
  const sortiert = [...wurf].sort(
    (a, b) => a.wert - b.wert || farben.indexOf(a.farbe) - farben.indexOf(b.farbe),
  );

  return {
    ...stand,
    phase: 'passiv',
    offen: [],
    tablett: sortiert.slice(0, 3),
    passivFelder: sortiert.slice(3),
    felder: stand.felder,
    passivFertig: false,
  };
}

/**
 * In der passiven Phase wählbare Würfel. Normal ist das Tablett; nur wenn dort
 * nichts verwendbar ist, darf auf die Würfelfelder zurückgegriffen werden.
 * Ob ein Würfel verwendbar ist, weiß nur das jeweilige Spiel.
 */
export function passivWaehlbar<F extends string>(
  stand: Zugstand<F>,
  nutzbar: (w: Wuerfel<F>) => boolean,
): Wuerfel<F>[] {
  const vomTablett = stand.tablett.filter(nutzbar);
  if (vomTablett.length > 0) return vomTablett;
  return stand.passivFelder.filter(nutzbar);
}

// --------------------------------------------------------------- Rundenwechsel

/** Nach der passiven Phase: nächste Runde oder Spielende. */
export function naechsteRunde<F extends string>(
  stand: Zugstand<F>,
  runden: number,
  farben: F[],
  rng: Rng,
): Zugstand<F> {
  if (stand.runde >= runden) return { ...stand, phase: 'spielende', offen: [], tablett: [] };
  return neueRunde(stand.runde + 1, farben, rng);
}

// ------------------------------------------------------------------ Wertung

/** Endtitel ab einer Mindestpunktzahl, absteigend sortiert. */
export interface Titel {
  ab: number;
  text: string;
}

/** Zur Sicherheit der letzte Eintrag, falls die Tabelle je eine Lücke bekommt. */
export const titelFuer = (gesamt: number, titel: Titel[]) =>
  (titel.find((t) => gesamt >= t.ab) ?? titel[titel.length - 1]).text;

/** Jeder Fuchs zählt so viel wie der schwächste Bereich. */
export const fuchsPunkte = (fuechse: number, bereiche: number[]) => fuechse * Math.min(...bereiche);
