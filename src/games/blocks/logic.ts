/**
 * Regelkern von "Klötzchen" – Formen auf ein 8×8-Brett legen, volle Reihen
 * und Spalten räumen.
 *
 * Das Vorbild steht im Ruf, die Formen nach dem Brett zu wählen: mal gnädig,
 * damit man dranbleibt, mal gemein, damit man für ein "Weiterspielen" Werbung
 * schaut. Hier gibt es nichts zu verkaufen, also auch keinen Grund dafür.
 * Jede Form wird für sich gezogen, nach festen Gewichten, ohne Blick aufs
 * Brett, auf den Punktestand oder auf die übrigen Formen der Hand. Ob drei
 * Formen zusammen noch passen, entscheidet allein der Zufall – das gehört dazu.
 *
 * Die Gewichte stehen offen bei den Grundformen: kleine Formen kommen öfter,
 * der 3×3-Block selten. Mit lauter gleich wahrscheinlichen Formen war eine
 * Partie nach gut zwanzig Zügen vorbei, weil die großen und sperrigen Formen
 * über ihre vielen Drehungen den Topf beherrschten.
 *
 * Als Zufallsquelle dient `crypto.getRandomValues` mit Verwerfen statt
 * Modulo: `Math.random` wäre für ein Spiel gut genug, aber so muss man der
 * Verteilung nicht erst glauben. `npm run check:blocks` zählt nach.
 */

export const GROESSE = 8;

/** Zeile und Spalte, von oben links. */
export type Zelle = readonly [number, number];

export interface Stueck {
  /** Belegte Zellen, nach oben links geschoben. */
  zellen: Zelle[];
  /** 1 bis `FARBEN`; nur fürs Auge. */
  farbe: number;
}

export interface Partie {
  /** `GROESSE²` Felder zeilenweise; 0 ist frei, sonst die Farbe. */
  feld: number[];
  /** Drei Plätze; gelegte Formen werden zu `null`. */
  hand: (Stueck | null)[];
  punkte: number;
  /** Aktueller Faktor fürs Räumen; 0, solange keine Serie läuft. */
  kombo: number;
  /** Gelegte Formen seit dem letzten Räumen. */
  seitRaeumen: number;
  /** Gelegte Formen insgesamt. */
  zuege: number;
  /** Fehlt in Ständen von vor den Extras; dann gilt `KEINE_EXTRAS`. */
  extras?: Extras;
  vorbei: boolean;
}

/** Verdiente Hilfen, die man einsetzen kann, wann man will. */
export interface Extras {
  /** Räumt ein 3×3-Feld auf dem Brett. */
  bombe: number;
  /** Ersetzt die offenen Formen der Hand durch frisch gezogene. */
  neu: number;
}

export type Extra = keyof Extras;

export const KEINE_EXTRAS: Extras = { bombe: 0, neu: 0 };

/**
 * Mehr wird nicht angespart. Ohne Deckel könnte man in einer langen Partie
 * einen Vorrat anlegen, mit dem man nie mehr festsitzt.
 */
export const EXTRA_MAX = 3;

export const extrasVon = (partie: Partie): Extras => partie.extras ?? KEINE_EXTRAS;

/** Ab dieser Kombo-Stufe (und bei jedem Vielfachen) gibt es eine Bombe. */
export const KOMBO_BOMBE = 3;

/**
 * Was ein räumender Zug einbringt. Zwei Linien auf einmal sind mit etwas
 * Planung gut machbar und bringen ein Neu-Ziehen. Drei und mehr sind so
 * selten, dass die Bombe zusätzlich an der Kombo hängt – sonst sähe man sie
 * kaum.
 */
export function belohnung(linien: number, kombo: number): Extra[] {
  const extras: Extra[] = [];
  if (linien === 2) extras.push('neu');
  if (linien >= 3 || (linien > 0 && kombo % KOMBO_BOMBE === 0)) extras.push('bombe');
  return extras;
}

export const FARBEN = 7;
export const HAND = 3;

/**
 * Die Grundformen mit ihrem Gewicht. Jede kommt in allen Drehungen in den
 * Katalog, gespiegelte Formen stehen eigens da – gedreht wird beim Spielen
 * nicht. Das Gewicht gilt für die Grundform als Ganzes und teilt sich auf ihre
 * Lagen auf; sonst käme ein L mit vier Lagen viermal so oft wie das Quadrat.
 */
const GRUNDFORMEN: [muster: string, gewicht: number][] = [
  ['#', 4],
  ['##', 6],
  ['###', 6],
  ['####', 4],
  ['#####', 1],
  ['##\n##', 6],
  ['###\n###\n###', 1],
  ['##\n##\n##', 1],
  ['#.\n##', 6],
  ['#.\n#.\n##', 3],
  ['.#\n.#\n##', 3],
  ['#..\n#..\n###', 1],
  ['###\n.#.', 4],
  ['##.\n.##', 3],
  ['.##\n##.', 3],
];

function lesen(muster: string): Zelle[] {
  const zellen: Zelle[] = [];
  muster.split('\n').forEach((zeile, r) =>
    [...zeile].forEach((zeichen, c) => {
      if (zeichen === '#') zellen.push([r, c]);
    }),
  );
  return zellen;
}

/** Nach oben links schieben und sortieren – so lassen sich Formen vergleichen. */
export function normieren(zellen: readonly Zelle[]): Zelle[] {
  const r0 = Math.min(...zellen.map(([r]) => r));
  const c0 = Math.min(...zellen.map(([, c]) => c));
  return zellen
    .map(([r, c]): Zelle => [r - r0, c - c0])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

const drehen = (zellen: readonly Zelle[]) => normieren(zellen.map(([r, c]): Zelle => [c, -r]));

const schluessel = (zellen: readonly Zelle[]) => zellen.map(([r, c]) => `${r},${c}`).join(' ');

/** Alle Lagen je Grundform, jede Lage genau einmal. */
function lagen(): Zelle[][][] {
  const gesehen = new Set<string>();
  return GRUNDFORMEN.map(([muster]) => {
    const eigene: Zelle[][] = [];
    let form = normieren(lesen(muster));
    for (let i = 0; i < 4; i++) {
      const k = schluessel(form);
      if (!gesehen.has(k)) {
        gesehen.add(k);
        eigene.push(form);
      }
      form = drehen(form);
    }
    return eigene;
  });
}

const LAGEN = lagen();
const GESAMTGEWICHT = GRUNDFORMEN.reduce((summe, [, g]) => summe + g, 0);

/** Alle Formen in allen Lagen, jede genau einmal. */
export const FORMEN: readonly Zelle[][] = LAGEN.flat();

/** Wahrscheinlichkeit jeder Form aus `FORMEN`, gleicher Index. */
export const ANTEILE: readonly number[] = LAGEN.flatMap((eigene, i) =>
  eigene.map(() => GRUNDFORMEN[i][1] / GESAMTGEWICHT / eigene.length),
);

/** Ganzzahl in [0, n). */
export type Zufall = (n: number) => number;

/**
 * Gleichverteilt in [0, n). Werte aus dem überzähligen Rest von 2³² werden
 * verworfen, sonst kämen die kleinen Zahlen bei `% n` minimal öfter.
 */
export const sichererZufall: Zufall = (n) => {
  const grenze = Math.floor(0x1_0000_0000 / n) * n;
  const puffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(puffer);
    if (puffer[0] < grenze) return puffer[0] % n;
  }
};

/**
 * Erst die Grundform nach Gewicht, dann eine ihrer Lagen gleichverteilt. Zwei
 * ganzzahlige Würfe statt einer Kommazahl, damit die Anteile exakt stimmen.
 */
export function ziehen(zufall: Zufall = sichererZufall): Stueck {
  let wurf = zufall(GESAMTGEWICHT);
  let grundform = 0;
  while (wurf >= GRUNDFORMEN[grundform][1]) wurf -= GRUNDFORMEN[grundform++][1];
  const eigene = LAGEN[grundform];
  return {
    zellen: eigene[zufall(eigene.length)].map(([r, c]): Zelle => [r, c]),
    farbe: zufall(FARBEN) + 1,
  };
}

export const neueHand = (zufall: Zufall = sichererZufall): Stueck[] =>
  Array.from({ length: HAND }, () => ziehen(zufall));

export function neuePartie(zufall: Zufall = sichererZufall): Partie {
  return {
    feld: Array<number>(GROESSE * GROESSE).fill(0),
    hand: neueHand(zufall),
    punkte: 0,
    kombo: 0,
    seitRaeumen: 0,
    zuege: 0,
    extras: KEINE_EXTRAS,
    vorbei: false,
  };
}

export const masse = (zellen: readonly Zelle[]) => ({
  hoehe: Math.max(...zellen.map(([r]) => r)) + 1,
  breite: Math.max(...zellen.map(([, c]) => c)) + 1,
});

export function passt(feld: readonly number[], zellen: readonly Zelle[], r: number, c: number) {
  return zellen.every(([dr, dc]) => {
    const zr = r + dr;
    const zc = c + dc;
    return (
      zr >= 0 && zr < GROESSE && zc >= 0 && zc < GROESSE && feld[zr * GROESSE + zc] === 0
    );
  });
}

export function irgendwoPlatz(feld: readonly number[], zellen: readonly Zelle[]) {
  for (let r = 0; r < GROESSE; r++)
    for (let c = 0; c < GROESSE; c++) if (passt(feld, zellen, r, c)) return true;
  return false;
}

/** Keine der noch offenen Formen passt irgendwo hin. */
export function festgefahren(feld: readonly number[], hand: readonly (Stueck | null)[]) {
  const offen = hand.filter((s): s is Stueck => s !== null);
  return offen.length > 0 && offen.every((s) => !irgendwoPlatz(feld, s.zellen));
}

/**
 * Vorbei ist es erst, wenn auch kein Extra mehr hilft. Festgefahren heißt,
 * dass etwas auf dem Brett liegt – eine Bombe hat also immer ein Ziel.
 */
const istVorbei = (feld: readonly number[], hand: readonly (Stueck | null)[], extras: Extras) =>
  extras.bombe === 0 && extras.neu === 0 && festgefahren(feld, hand);

/** Volle Zeilen und Spalten eines Feldes. */
export function volleLinien(feld: readonly number[]) {
  const zeilen: number[] = [];
  const spalten: number[] = [];
  for (let i = 0; i < GROESSE; i++) {
    let zeileVoll = true;
    let spalteVoll = true;
    for (let k = 0; k < GROESSE; k++) {
      if (feld[i * GROESSE + k] === 0) zeileVoll = false;
      if (feld[k * GROESSE + i] === 0) spalteVoll = false;
    }
    if (zeileVoll) zeilen.push(i);
    if (spalteVoll) spalten.push(i);
  }
  return { zeilen, spalten };
}

/** Felder, die beim Legen an dieser Stelle verschwinden würden. */
export function wuerdeRaeumen(
  feld: readonly number[],
  zellen: readonly Zelle[],
  r: number,
  c: number,
): Set<number> {
  const probe = [...feld];
  for (const [dr, dc] of zellen) probe[(r + dr) * GROESSE + c + dc] = 1;
  return linienFelder(volleLinien(probe));
}

function linienFelder({ zeilen, spalten }: { zeilen: number[]; spalten: number[] }) {
  const felder = new Set<number>();
  for (const z of zeilen) for (let k = 0; k < GROESSE; k++) felder.add(z * GROESSE + k);
  for (const s of spalten) for (let k = 0; k < GROESSE; k++) felder.add(k * GROESSE + s);
  return felder;
}

/**
 * Punkte fürs Räumen. Mehrere Linien auf einmal zählen überproportional
 * (10, 30, 60, 100, …), die Kombo multipliziert das Ganze.
 */
export const raeumPunkte = (linien: number, kombo: number) =>
  ((10 * linien * (linien + 1)) / 2) * Math.max(kombo, 1);

/** Bonus, wenn nach dem Räumen kein einziges Feld mehr belegt ist. */
export const LEER_BONUS = 300;

/** Nach so vielen gelegten Formen ohne Räumen reißt die Kombo ab. */
export const KOMBO_LUFT = 3;

export interface Zug {
  partie: Partie;
  /** Geräumte Felder mit ihrer Farbe davor – für die Animation. */
  geraeumt: { feld: number; farbe: number }[];
  linien: number;
  gewinn: number;
  /** Was dieser Zug eingebracht hat – auch wenn der Vorrat schon voll war. */
  verdient: Extra[];
}

/**
 * Legt die Form aus Platz `index` mit ihrer oberen linken Ecke auf (r, c).
 * `null`, wenn sie dort nicht passt.
 */
export function legen(
  partie: Partie,
  index: number,
  r: number,
  c: number,
  zufall: Zufall = sichererZufall,
): Zug | null {
  const stueck = partie.hand[index];
  if (partie.vorbei || !stueck || !passt(partie.feld, stueck.zellen, r, c)) return null;

  const feld = [...partie.feld];
  for (const [dr, dc] of stueck.zellen) feld[(r + dr) * GROESSE + c + dc] = stueck.farbe;

  const voll = volleLinien(feld);
  const linien = voll.zeilen.length + voll.spalten.length;
  const geraeumt = [...linienFelder(voll)].map((f) => ({ feld: f, farbe: feld[f] }));
  for (const { feld: f } of geraeumt) feld[f] = 0;

  let { kombo, seitRaeumen } = partie;
  let gewinn = stueck.zellen.length;
  if (linien > 0) {
    kombo = kombo > 0 && seitRaeumen < KOMBO_LUFT ? kombo + 1 : 1;
    seitRaeumen = 0;
    gewinn += raeumPunkte(linien, kombo);
    if (feld.every((f) => f === 0)) gewinn += LEER_BONUS;
  } else {
    seitRaeumen += 1;
    if (seitRaeumen >= KOMBO_LUFT) kombo = 0;
  }

  let hand = partie.hand.map((s, i) => (i === index ? null : s));
  if (hand.every((s) => s === null)) hand = neueHand(zufall);

  const verdient = belohnung(linien, kombo);
  const extras = { ...extrasVon(partie) };
  for (const e of verdient) extras[e] = Math.min(extras[e] + 1, EXTRA_MAX);

  return {
    partie: {
      feld,
      hand,
      punkte: partie.punkte + gewinn,
      kombo,
      seitRaeumen,
      zuege: partie.zuege + 1,
      extras,
      vorbei: istVorbei(feld, hand, extras),
    },
    geraeumt,
    linien,
    gewinn,
    verdient,
  };
}

/**
 * Bombe auf (r, c): räumt das 3×3-Feld darum, am Rand entsprechend kleiner.
 * Bringt keine Punkte und zählt nicht als gelegte Form – die Kombo läuft
 * also weder weiter noch ab. `null`, wenn keine Bombe da ist oder in dem
 * Bereich nichts liegt; eine Bombe ins Leere wäre nur ein Fehltipp.
 */
export function sprengen(partie: Partie, r: number, c: number): Zug | null {
  const extras = extrasVon(partie);
  if (partie.vorbei || extras.bombe === 0) return null;

  const feld = [...partie.feld];
  const geraeumt: Zug['geraeumt'] = [];
  for (let zr = Math.max(r - 1, 0); zr <= Math.min(r + 1, GROESSE - 1); zr++)
    for (let zc = Math.max(c - 1, 0); zc <= Math.min(c + 1, GROESSE - 1); zc++) {
      const f = zr * GROESSE + zc;
      if (feld[f] > 0) geraeumt.push({ feld: f, farbe: feld[f] });
      feld[f] = 0;
    }
  if (geraeumt.length === 0) return null;

  const neu = { ...extras, bombe: extras.bombe - 1 };
  return {
    partie: { ...partie, feld, extras: neu, vorbei: istVorbei(feld, partie.hand, neu) },
    geraeumt,
    linien: 0,
    gewinn: 0,
    verdient: [],
  };
}

/**
 * Ersetzt die offenen Formen durch frisch gezogene, aus demselben Topf wie
 * immer. Schon gelegte Plätze bleiben leer, sonst gäbe es eine Form geschenkt.
 */
export function neuZiehen(partie: Partie, zufall: Zufall = sichererZufall): Partie | null {
  const extras = extrasVon(partie);
  if (partie.vorbei || extras.neu === 0) return null;
  const hand = partie.hand.map((s) => (s ? ziehen(zufall) : null));
  const neu = { ...extras, neu: extras.neu - 1 };
  return { ...partie, hand, extras: neu, vorbei: istVorbei(partie.feld, hand, neu) };
}

/**
 * Prüft einen geladenen Stand. Was nicht passt, gilt als nicht vorhanden –
 * lieber eine neue Partie als ein Brett, auf dem nichts mehr stimmt.
 */
export function gueltig(partie: unknown): partie is Partie {
  const p = partie as Partie | null;
  if (!p || !Array.isArray(p.feld) || p.feld.length !== GROESSE * GROESSE) return false;
  if (!p.feld.every((f) => Number.isInteger(f) && f >= 0 && f <= FARBEN)) return false;
  if (!Array.isArray(p.hand) || p.hand.length !== HAND) return false;
  if (p.extras !== undefined) {
    const e = p.extras as Partial<Extras> | null;
    const zahl = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= EXTRA_MAX;
    if (!e || !zahl(e.bombe) || !zahl(e.neu)) return false;
  }
  return p.hand.every(
    (s) =>
      s === null ||
      (Array.isArray(s.zellen) &&
        s.zellen.length > 0 &&
        s.zellen.every(
          (z) => Array.isArray(z) && z.every((n) => Number.isInteger(n) && n >= 0 && n < 5),
        )),
  );
}
