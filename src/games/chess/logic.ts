/**
 * Regelkern von "Schachmatt".
 *
 * Die Rätsel stammen aus der Rätsel-Datenbank von Lichess (CC0). Jedes ist ein
 * erzwungenes Matt in ein, zwei oder drei Zügen. Statt einer Schach-Engine
 * steht hier nur ein vollständiger Zuggenerator und eine Matt-Suche: Sie
 * bewertet nichts, sondern probiert bei so kurzen Matts schlicht alle Züge
 * durch. Das reicht, um
 *
 *   - jeden Zug zu erkennen, der ebenfalls mattsetzt (nicht nur den von Lichess),
 *   - zu einem falschen Zug die Widerlegung zu finden und zu erklären,
 *   - die zäheste Verteidigung des Gegners zu spielen.
 *
 * Das Erzeugerskript `scripts/build-chess.ts` importiert diese Datei und nimmt
 * nur Rätsel auf, die die Suche selbst als Matt in genau N bestätigt;
 * `npm run check:chess` prüft den Zuggenerator zusätzlich gegen bekannte
 * Zählungen (Perft).
 */

/* ------------------------------------------------------------------ *
 * Brett und Figuren                                                   *
 * ------------------------------------------------------------------ */

/** 1 ist Weiß, -1 Schwarz. Figuren tragen das Vorzeichen ihrer Farbe. */
export type Farbe = 1 | -1;

export const BAUER = 1;
export const SPRINGER = 2;
export const LAEUFER = 3;
export const TURM = 4;
export const DAME = 5;
export const KOENIG = 6;

/**
 * Eine Stellung. Feld 0 ist a1, 7 ist h1, 63 ist h8. `rochade` hält die
 * Rechte als Bits: 1 Weiß kurz, 2 Weiß lang, 4 Schwarz kurz, 8 Schwarz lang.
 */
export interface Stellung {
  brett: Int8Array;
  amZug: Farbe;
  rochade: number;
  /** Feld, auf dem en passant geschlagen werden kann, sonst -1. */
  ep: number;
}

export interface Zug {
  von: number;
  nach: number;
  /** Die ziehende Figur, mit Vorzeichen. */
  figur: number;
  /** Die geschlagene Figur mit Vorzeichen, sonst 0. */
  geschlagen: number;
  /** Umwandlung in diese Figurenart (ohne Vorzeichen), sonst 0. */
  umwandlung: number;
  art: 'normal' | 'ep' | 'kurz' | 'lang';
}

export const dateiVon = (feld: number): number => feld & 7;
export const reiheVon = (feld: number): number => feld >> 3;
export const feldName = (feld: number): string => 'abcdefgh'[feld & 7] + ((feld >> 3) + 1);
export const feldAus = (name: string): number =>
  name.charCodeAt(0) - 97 + (name.charCodeAt(1) - 49) * 8;

function zieleAus(feld: number, schritte: number[][]): number[] {
  const liste: number[] = [];
  for (const [dx, dy] of schritte) {
    const x = dateiVon(feld) + dx;
    const y = reiheVon(feld) + dy;
    if (x >= 0 && x < 8 && y >= 0 && y < 8) liste.push(y * 8 + x);
  }
  return liste;
}

function strahlenAus(feld: number, richtungen: number[][]): number[][] {
  return richtungen.map(([dx, dy]) => {
    const strahl: number[] = [];
    let x = dateiVon(feld) + dx;
    let y = reiheVon(feld) + dy;
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      strahl.push(y * 8 + x);
      x += dx;
      y += dy;
    }
    return strahl;
  });
}

const FELDER = Array.from({ length: 64 }, (_, f) => f);
const SPRINGER_ZIELE = FELDER.map((f) =>
  zieleAus(f, [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]),
);
export const NACHBARN = FELDER.map((f) =>
  zieleAus(f, [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]),
);
const GERADE = FELDER.map((f) => strahlenAus(f, [[1, 0], [-1, 0], [0, 1], [0, -1]]));
const SCHRAEG = FELDER.map((f) => strahlenAus(f, [[1, 1], [1, -1], [-1, 1], [-1, -1]]));

const FEN_FIGUR: Record<string, number> = { p: BAUER, n: SPRINGER, b: LAEUFER, r: TURM, q: DAME, k: KOENIG };

export function fenLesen(fen: string): Stellung {
  const [figuren, zug, rochade = '-', ep = '-'] = fen.trim().split(/\s+/);
  const brett = new Int8Array(64);
  const reihen = figuren.split('/');
  if (reihen.length !== 8) throw new Error(`FEN ohne acht Reihen: ${fen}`);
  reihen.forEach((reihe, i) => {
    let x = 0;
    for (const zeichen of reihe) {
      if (/\d/.test(zeichen)) x += Number(zeichen);
      else {
        const art = FEN_FIGUR[zeichen.toLowerCase()];
        if (!art || x > 7) throw new Error(`Unbekannte Figur in FEN: ${fen}`);
        brett[(7 - i) * 8 + x] = zeichen === zeichen.toUpperCase() ? art : -art;
        x++;
      }
    }
  });
  let rechte = 0;
  if (rochade.includes('K')) rechte |= 1;
  if (rochade.includes('Q')) rechte |= 2;
  if (rochade.includes('k')) rechte |= 4;
  if (rochade.includes('q')) rechte |= 8;
  return { brett, amZug: zug === 'b' ? -1 : 1, rochade: rechte, ep: ep === '-' ? -1 : feldAus(ep) };
}

export function fenSchreiben(st: Stellung): string {
  const reihen: string[] = [];
  for (let y = 7; y >= 0; y--) {
    let reihe = '';
    let leer = 0;
    for (let x = 0; x < 8; x++) {
      const p = st.brett[y * 8 + x];
      if (!p) {
        leer++;
        continue;
      }
      if (leer) reihe += leer;
      leer = 0;
      const z = ' pnbrqk'[Math.abs(p)];
      reihe += p > 0 ? z.toUpperCase() : z;
    }
    reihen.push(reihe + (leer || ''));
  }
  const r =
    (st.rochade & 1 ? 'K' : '') + (st.rochade & 2 ? 'Q' : '') + (st.rochade & 4 ? 'k' : '') + (st.rochade & 8 ? 'q' : '');
  return `${reihen.join('/')} ${st.amZug === 1 ? 'w' : 'b'} ${r || '-'} ${st.ep < 0 ? '-' : feldName(st.ep)}`;
}

/* ------------------------------------------------------------------ *
 * Angriffe und Züge                                                   *
 * ------------------------------------------------------------------ */

/** Die Felder aller Figuren der Farbe `farbe`, die `feld` angreifen. */
export function angreifer(brett: Int8Array, feld: number, farbe: Farbe): number[] {
  const liste: number[] = [];
  const x = dateiVon(feld);
  // Ein weißer Bauer greift schräg nach oben an, kommt also von unten.
  const bauernReihe = farbe === 1 ? -8 : 8;
  for (const dx of [-1, 1]) {
    const q = feld + bauernReihe + dx;
    if (x + dx >= 0 && x + dx < 8 && q >= 0 && q < 64 && brett[q] === farbe * BAUER) liste.push(q);
  }
  for (const q of SPRINGER_ZIELE[feld]) if (brett[q] === farbe * SPRINGER) liste.push(q);
  for (const q of NACHBARN[feld]) if (brett[q] === farbe * KOENIG) liste.push(q);
  for (const strahl of GERADE[feld]) {
    for (const q of strahl) {
      const p = brett[q];
      if (!p) continue;
      if (p === farbe * TURM || p === farbe * DAME) liste.push(q);
      break;
    }
  }
  for (const strahl of SCHRAEG[feld]) {
    for (const q of strahl) {
      const p = brett[q];
      if (!p) continue;
      if (p === farbe * LAEUFER || p === farbe * DAME) liste.push(q);
      break;
    }
  }
  return liste;
}

/** Wie `angreifer`, aber hört beim ersten Treffer auf – das braucht die Suche ständig. */
function bedroht(brett: Int8Array, feld: number, farbe: Farbe): boolean {
  const x = dateiVon(feld);
  const bauernReihe = farbe === 1 ? -8 : 8;
  if (x > 0) {
    const q = feld + bauernReihe - 1;
    if (q >= 0 && q < 64 && brett[q] === farbe * BAUER) return true;
  }
  if (x < 7) {
    const q = feld + bauernReihe + 1;
    if (q >= 0 && q < 64 && brett[q] === farbe * BAUER) return true;
  }
  for (const q of SPRINGER_ZIELE[feld]) if (brett[q] === farbe * SPRINGER) return true;
  for (const q of NACHBARN[feld]) if (brett[q] === farbe * KOENIG) return true;
  for (const strahl of GERADE[feld]) {
    for (const q of strahl) {
      const p = brett[q];
      if (!p) continue;
      if (p === farbe * TURM || p === farbe * DAME) return true;
      break;
    }
  }
  for (const strahl of SCHRAEG[feld]) {
    for (const q of strahl) {
      const p = brett[q];
      if (!p) continue;
      if (p === farbe * LAEUFER || p === farbe * DAME) return true;
      break;
    }
  }
  return false;
}

export const koenigFeld = (brett: Int8Array, farbe: Farbe): number => brett.indexOf(farbe * KOENIG);

export function imSchach(st: Stellung): boolean {
  const k = koenigFeld(st.brett, st.amZug);
  return k >= 0 && bedroht(st.brett, k, (-st.amZug) as Farbe);
}

function pseudoZuege(st: Stellung): Zug[] {
  const { brett, amZug: c } = st;
  const liste: Zug[] = [];
  const push = (von: number, nach: number, art: Zug['art'] = 'normal', umwandlung = 0) =>
    liste.push({
      von,
      nach,
      figur: brett[von],
      geschlagen: art === 'ep' ? -c * BAUER : brett[nach],
      umwandlung,
      art,
    });
  const bauer = (von: number, nach: number, art: Zug['art'] = 'normal') => {
    if (reiheVon(nach) === (c === 1 ? 7 : 0)) {
      for (const u of [DAME, TURM, LAEUFER, SPRINGER]) push(von, nach, art, u);
    } else push(von, nach, art);
  };

  for (let f = 0; f < 64; f++) {
    const p = brett[f];
    if (p * c <= 0) continue;
    const art = Math.abs(p);
    if (art === BAUER) {
      const schritt = c * 8;
      const eins = f + schritt;
      if (eins >= 0 && eins < 64 && !brett[eins]) {
        bauer(f, eins);
        const zwei = eins + schritt;
        if (reiheVon(f) === (c === 1 ? 1 : 6) && !brett[zwei]) push(f, zwei);
      }
      for (const dx of [-1, 1]) {
        const x = dateiVon(f) + dx;
        if (x < 0 || x > 7) continue;
        const ziel = eins + dx;
        if (ziel < 0 || ziel >= 64) continue;
        if (brett[ziel] * c < 0) bauer(f, ziel);
        else if (ziel === st.ep && !brett[ziel]) push(f, ziel, 'ep');
      }
    } else if (art === SPRINGER || art === KOENIG) {
      for (const q of art === SPRINGER ? SPRINGER_ZIELE[f] : NACHBARN[f]) if (brett[q] * c <= 0) push(f, q);
    } else {
      const strahlen =
        art === TURM ? GERADE[f] : art === LAEUFER ? SCHRAEG[f] : [...GERADE[f], ...SCHRAEG[f]];
      for (const strahl of strahlen) {
        for (const q of strahl) {
          if (brett[q] * c > 0) break;
          push(f, q);
          if (brett[q]) break;
        }
      }
    }
  }

  // Rochade: König und Turm auf ihren Feldern, dazwischen frei, und der König
  // steht weder im Schach noch zieht er über ein angegriffenes Feld.
  const basis = c === 1 ? 0 : 56;
  const kurz = c === 1 ? 1 : 4;
  const lang = c === 1 ? 2 : 8;
  const gegner = (-c) as Farbe;
  if (st.rochade & (kurz | lang) && brett[basis + 4] === c * KOENIG && !bedroht(brett, basis + 4, gegner)) {
    if (
      st.rochade & kurz &&
      brett[basis + 7] === c * TURM &&
      !brett[basis + 5] &&
      !brett[basis + 6] &&
      !bedroht(brett, basis + 5, gegner) &&
      !bedroht(brett, basis + 6, gegner)
    ) {
      push(basis + 4, basis + 6, 'kurz');
    }
    if (
      st.rochade & lang &&
      brett[basis] === c * TURM &&
      !brett[basis + 1] &&
      !brett[basis + 2] &&
      !brett[basis + 3] &&
      !bedroht(brett, basis + 3, gegner) &&
      !bedroht(brett, basis + 2, gegner)
    ) {
      push(basis + 4, basis + 2, 'lang');
    }
  }
  return liste;
}

/** Welche Rochaderechte ein Feld trägt – zieht oder fällt dort etwas, sind sie weg. */
const ROCHADE_FELD: Record<number, number> = { 0: 2, 4: 3, 7: 1, 56: 8, 60: 12, 63: 4 };

export function ziehen(st: Stellung, z: Zug): Stellung {
  const brett = st.brett.slice();
  const c = st.amZug;
  brett[z.von] = 0;
  brett[z.nach] = z.umwandlung ? c * z.umwandlung : z.figur;
  if (z.art === 'ep') brett[z.nach - c * 8] = 0;
  if (z.art === 'kurz') {
    brett[z.nach + 1] = 0;
    brett[z.nach - 1] = c * TURM;
  } else if (z.art === 'lang') {
    brett[z.nach - 2] = 0;
    brett[z.nach + 1] = c * TURM;
  }
  const rochade = st.rochade & ~(ROCHADE_FELD[z.von] ?? 0) & ~(ROCHADE_FELD[z.nach] ?? 0);
  const ep = Math.abs(z.figur) === BAUER && Math.abs(z.nach - z.von) === 16 ? (z.von + z.nach) / 2 : -1;
  return { brett, amZug: (-c) as Farbe, rochade, ep };
}

/** Alle legalen Züge: kein Zug darf den eigenen König im Schach lassen. */
export function zuege(st: Stellung): Zug[] {
  return pseudoZuege(st).filter((z) => {
    const nach = ziehen(st, z);
    const k = koenigFeld(nach.brett, st.amZug);
    return k >= 0 && !bedroht(nach.brett, k, (-st.amZug) as Farbe);
  });
}

function hatZug(st: Stellung): boolean {
  for (const z of pseudoZuege(st)) {
    const nach = ziehen(st, z);
    if (!bedroht(nach.brett, koenigFeld(nach.brett, st.amZug), (-st.amZug) as Farbe)) return true;
  }
  return false;
}

export const istMatt = (st: Stellung): boolean => imSchach(st) && !hatZug(st);
export const istPatt = (st: Stellung): boolean => !imSchach(st) && !hatZug(st);

export const uci = (z: Zug): string =>
  feldName(z.von) + feldName(z.nach) + (z.umwandlung ? ' nbrq'[z.umwandlung - 1] : '');

export function zugAus(st: Stellung, text: string): Zug | null {
  return zuege(st).find((z) => uci(z) === text) ?? null;
}

/* ------------------------------------------------------------------ *
 * Notation                                                            *
 * ------------------------------------------------------------------ */

/** Deutsche Kürzel: König, Dame, Turm, Läufer, Springer. Bauern haben keins. */
export const KUERZEL: Record<number, string> = { 2: 'S', 3: 'L', 4: 'T', 5: 'D', 6: 'K' };

/** Ein Zug in kurzer algebraischer Notation, deutsch: `Sxf7+`, `exd8=D#`. */
export function san(st: Stellung, z: Zug): string {
  let text: string;
  if (z.art === 'kurz') text = 'O-O';
  else if (z.art === 'lang') text = 'O-O-O';
  else {
    const art = Math.abs(z.figur);
    const schlag = z.geschlagen ? 'x' : '';
    if (art === BAUER) {
      text =
        (schlag ? 'abcdefgh'[dateiVon(z.von)] + 'x' : '') +
        feldName(z.nach) +
        (z.umwandlung ? `=${KUERZEL[z.umwandlung]}` : '');
    } else {
      const andere = zuege(st).filter(
        (o) => o.figur === z.figur && o.nach === z.nach && o.von !== z.von,
      );
      let zusatz = '';
      if (andere.length) {
        if (andere.every((o) => dateiVon(o.von) !== dateiVon(z.von))) zusatz = feldName(z.von)[0];
        else if (andere.every((o) => reiheVon(o.von) !== reiheVon(z.von))) zusatz = feldName(z.von)[1];
        else zusatz = feldName(z.von);
      }
      text = KUERZEL[art] + zusatz + schlag + feldName(z.nach);
    }
  }
  const nach = ziehen(st, z);
  if (imSchach(nach)) text += hatZug(nach) ? '+' : '#';
  return text;
}

/* ------------------------------------------------------------------ *
 * Matt-Suche                                                          *
 * ------------------------------------------------------------------ */

/**
 * Bereits durchgerechnete Stellungen. Die Suche fragt dieselben Stellungen
 * über verschiedene Zugfolgen oft mehrmals; ohne Speicher dauert ein Matt in
 * drei auf dem Handy spürbar.
 */
const SPEICHER = new Map<string, boolean>();
const SPEICHER_MAX = 300_000;

function schluessel(st: Stellung, art: string, tiefe: number): string {
  return `${String.fromCharCode(...Array.from(st.brett, (p) => p + 72))}${st.amZug}${st.rochade}.${st.ep}${art}${tiefe}`;
}

function merken(key: string, wert: boolean): boolean {
  if (SPEICHER.size > SPEICHER_MAX) SPEICHER.clear();
  SPEICHER.set(key, wert);
  return wert;
}

/** Wer am Zug ist, kann in höchstens `n` eigenen Zügen mattsetzen – gegen jede Verteidigung. */
export function mattIn(st: Stellung, n: number): boolean {
  if (n < 1) return false;
  const key = schluessel(st, 'm', n);
  const bekannt = SPEICHER.get(key);
  if (bekannt !== undefined) return bekannt;
  const kinder = zuege(st).map((z) => ziehen(st, z));
  if (n === 1) return merken(key, kinder.some(istMatt));
  // Schachs zuerst: Sie führen am häufigsten zum Ziel, und die Suche hört beim
  // ersten Treffer auf.
  const schach = kinder.filter(imSchach);
  const still = kinder.filter((k) => !imSchach(k));
  for (const kind of [...schach, ...still]) if (zwingtMatt(kind, n - 1)) return merken(key, true);
  return merken(key, false);
}

/**
 * Der Verteidiger ist am Zug: Geht jede seiner Antworten in höchstens `m`
 * weiteren Zügen des Angreifers ins Matt? Bei `m = 0` muss er schon matt sein.
 * Ein Patt zählt nie als Erfolg.
 */
export function zwingtMatt(st: Stellung, m: number): boolean {
  if (m === 0) return istMatt(st);
  const key = schluessel(st, 'z', m);
  const bekannt = SPEICHER.get(key);
  if (bekannt !== undefined) return bekannt;
  const antworten = zuege(st);
  if (!antworten.length) return merken(key, imSchach(st));
  for (const a of antworten) if (!mattIn(ziehen(st, a), m)) return merken(key, false);
  return merken(key, true);
}

/** In wie vielen Zügen der Spieler am Zug mattsetzen kann, höchstens `max`; sonst `null`. */
export function mattDistanz(st: Stellung, max: number): number | null {
  for (let n = 1; n <= max; n++) if (mattIn(st, n)) return n;
  return null;
}

/** Wie `mattDistanz`, aber mit dem Verteidiger am Zug: so viele Züge braucht der Angreifer noch. */
function restDistanz(st: Stellung, max: number): number | null {
  for (let m = 0; m <= max; m++) if (zwingtMatt(st, m)) return m;
  return null;
}

/* ------------------------------------------------------------------ *
 * Sprache                                                             *
 * ------------------------------------------------------------------ */

export const farbName = (farbe: Farbe): string => (farbe === 1 ? 'Weiß' : 'Schwarz');

const NAMEN: Record<number, string> = {
  1: 'Bauer',
  2: 'Springer',
  3: 'Läufer',
  4: 'Turm',
  5: 'Dame',
  6: 'König',
};

type Fall = 'nom' | 'akk' | 'dat';

/** „der Turm“, „den Bauern“, „der Dame“ – mit Artikel im passenden Fall. */
export function figurName(figur: number, fall: Fall = 'nom'): string {
  const art = Math.abs(figur);
  if (art === DAME) return `${fall === 'dat' ? 'der' : 'die'} Dame`;
  const artikel = fall === 'nom' ? 'der' : fall === 'akk' ? 'den' : 'dem';
  // „Bauer“ wird schwach gebeugt: den Bauern, dem Bauern.
  const name = art === BAUER && fall !== 'nom' ? 'Bauern' : NAMEN[art];
  return `${artikel} ${name}`;
}

const gross = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function aufzaehlen(teile: string[]): string {
  if (teile.length <= 1) return teile.join('');
  return `${teile.slice(0, -1).join(', ')} und ${teile[teile.length - 1]}`;
}

const ZAHLWORT = ['null', 'einem', 'zwei', 'drei'];
const ZAHLEN = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];

/** „im nächsten Zug“ oder „in zwei Zügen“ – für Sätze über das, was noch geht. */
const inZuegen = (n: number) => (n === 1 ? 'im nächsten Zug' : `in ${ZAHLWORT[n] ?? n} Zügen`);

/** Was ein Hinweis auf dem Brett zeigt: Pfeile für Züge, leuchtende Felder. */
export interface Pfeil {
  von: number;
  nach: number;
  art: 'gut' | 'schlecht' | 'gegner';
}

/** Was das Brett zu einer Erklärung oder einem Verweis darin zeigt. */
export interface Anzeige {
  pfeile: Pfeil[];
  felder: number[];
}

/** Ein Stück Erklärungstext; mit `zeigt` ist es ein Verweis, den man antippen kann. */
export interface Teil {
  text: string;
  zeigt?: Anzeige;
}

export interface Erklaerung extends Anzeige {
  /** Der Text ohne Verweise – für Prüfskript und Bildschirmleser. */
  text: string;
  teile: Teil[];
}

/*
 * Verweise stehen beim Zusammensetzen als `⟦Text|Code⟧` im Satz. So bleiben
 * die Sätze lesbar gebaut, und erst `erklaerung` zerlegt sie in Teile. Die
 * Klammern kommen in keinem Zug und keinem Feldnamen vor.
 */
const VERWEIS = /⟦([^|⟧]*)\|([^⟧]*)⟧/g;

function verweis(text: string, pfeile: Pfeil[], felder: number[] = []): string {
  const code = `${pfeile.map((p) => `${p.von}-${p.nach}-${p.art}`).join(',')};${felder.join(',')}`;
  return `⟦${text}|${code}⟧`;
}

const zugVerweis = (text: string, z: Zug, art: Pfeil['art']): string =>
  verweis(text, [{ von: z.von, nach: z.nach, art }]);

/** Ein Feld; mit `decker` zeigt der Verweis, welche Figur es deckt. */
const feldVerweis = (feld: number, decker?: number): string =>
  verweis(feldName(feld), decker === undefined ? [] : [{ von: decker, nach: feld, art: 'gut' }], [feld]);

function anzeigeAus(code: string): Anzeige {
  const [pfeile = '', felder = ''] = code.split(';');
  return {
    pfeile: pfeile
      ? pfeile.split(',').map((p) => {
          const [von, nach, art] = p.split('-');
          return { von: Number(von), nach: Number(nach), art: art as Pfeil['art'] };
        })
      : [],
    felder: felder ? felder.split(',').map(Number) : [],
  };
}

export const klartext = (roh: string): string => roh.replace(VERWEIS, '$1');

export function zerlegen(roh: string): Teil[] {
  const teile: Teil[] = [];
  let bis = 0;
  for (const treffer of roh.matchAll(VERWEIS)) {
    if (treffer.index > bis) teile.push({ text: roh.slice(bis, treffer.index) });
    teile.push({ text: treffer[1], zeigt: anzeigeAus(treffer[2]) });
    bis = treffer.index + treffer[0].length;
  }
  if (bis < roh.length) teile.push({ text: roh.slice(bis) });
  return teile;
}

function erklaerung(roh: string, pfeile: Pfeil[], felder: number[] = []): Erklaerung {
  return { text: klartext(roh), teile: zerlegen(roh), pfeile, felder };
}

/**
 * Warum der König matt ist: wer Schach gibt, warum er nicht fliehen kann und
 * warum niemand schlagen oder dazwischenziehen kann.
 */
export const mattErklaerung = (st: Stellung): string => klartext(mattGruende(st));

/** Wie `mattErklaerung`, aber mit Verweisen auf Schachgeber, Decker und Felder. */
function mattGruende(st: Stellung): string {
  const verteidiger = st.amZug;
  const angreiferFarbe = (-verteidiger) as Farbe;
  const k = koenigFeld(st.brett, verteidiger);
  const schachgeber = angreifer(st.brett, k, angreiferFarbe);
  const saetze: string[] = [];
  const figurAuf = (feld: number, fall: Fall = 'nom') => `${figurName(st.brett[feld], fall)} auf ${feldName(feld)}`;

  const schach = (feld: number, text: string) =>
    verweis(text, [{ von: feld, nach: k, art: 'gut' }], [k]);

  if (schachgeber.length > 1) {
    saetze.push(
      `Doppelschach durch ${aufzaehlen(schachgeber.map((f) => schach(f, figurAuf(f, 'akk'))))} – dagegen hilft nur ein Königszug.`,
    );
  } else {
    saetze.push(`${schach(schachgeber[0], gross(figurAuf(schachgeber[0])))} gibt Schach.`);
  }

  // Ohne den König auf dem Brett, damit ein Turm auch durch das Feld
  // hindurch deckt, auf dem der König gerade steht.
  const ohneKoenig = st.brett.slice();
  ohneKoenig[k] = 0;
  const gedeckt = new Map<number, number[]>();
  const verstellt: number[] = [];
  const einzigerGeber = schachgeber.length === 1 ? schachgeber[0] : -1;
  let geberGedeckt: number | null = null;
  for (const n of NACHBARN[k]) {
    const p = st.brett[n];
    if (p * verteidiger > 0) {
      verstellt.push(n);
      continue;
    }
    const wer = angreifer(ohneKoenig, n, angreiferFarbe);
    if (!wer.length) continue;
    if (n === einzigerGeber) {
      geberGedeckt = wer[0];
      continue;
    }
    const liste = gedeckt.get(wer[0]) ?? [];
    liste.push(n);
    gedeckt.set(wer[0], liste);
  }

  const gruppen = [...gedeckt].map(([wer, felder]) => ({
    wer,
    namen: aufzaehlen(felder.sort((a, b) => a - b).map((f) => feldVerweis(f, wer))),
  }));
  if (gruppen.length > 2) {
    // Bei vielen Deckern läse sich Satz für Satz wie eine Inventur.
    const kurz = gruppen.map(
      ({ wer, namen }) => `${namen} (${NAMEN[Math.abs(st.brett[wer])]} ${feldName(wer)})`,
    );
    saetze.push(`Alle Fluchtfelder sind gedeckt: ${kurz.join(' · ')}.`);
  } else {
    for (const { wer, namen } of gruppen) {
      saetze.push(
        wer === einzigerGeber
          ? `${gross(figurName(st.brett[wer]))} deckt dabei auch ${namen}.`
          : `${gross(figurAuf(wer))} deckt ${namen}.`,
      );
    }
  }
  if (verstellt.length) {
    saetze.push(
      `${aufzaehlen(verstellt.sort((a, b) => a - b).map((f) => feldVerweis(f)))} ${verstellt.length === 1 ? 'ist von einer eigenen Figur' : 'sind von eigenen Figuren'} zugestellt.`,
    );
  }

  if (einzigerGeber >= 0) {
    const geber = st.brett[einzigerGeber];
    if (geberGedeckt !== null) {
      saetze.push(
        `Schlagen darf der König ${figurName(geber, 'akk')} nicht – ${verweis(
          figurAuf(geberGedeckt),
          [{ von: geberGedeckt, nach: einzigerGeber, art: 'gut' }],
          [einzigerGeber],
        )} deckt.`,
      );
    } else {
      const schlaeger = angreifer(st.brett, einzigerGeber, verteidiger).filter((f) => f !== k);
      if (schlaeger.length) {
        saetze.push(
          `${verweis(gross(figurAuf(schlaeger[0])), [], [schlaeger[0]])} könnte ${figurName(geber, 'akk')} schlagen, ist aber gefesselt.`,
        );
      } else if (!NACHBARN[k].includes(einzigerGeber)) {
        saetze.push(`${gross(figurName(geber, 'akk'))} kann niemand schlagen.`);
      }
    }
    const art = Math.abs(geber);
    const abstand = Math.max(
      Math.abs(dateiVon(k) - dateiVon(einzigerGeber)),
      Math.abs(reiheVon(k) - reiheVon(einzigerGeber)),
    );
    if ((art === TURM || art === LAEUFER || art === DAME) && abstand > 1) {
      saetze.push('Und dazwischenziehen geht auch nicht.');
    }
  }
  return saetze.join(' ');
}

/** Ordnet Antworten so, wie man sie als Mensch zuerst prüft: Schlagen, Schach, König. */
function antwortRang(st: Stellung, z: Zug, gezogenNach: number): number {
  if (z.nach === gezogenNach && z.geschlagen) return 0;
  if (z.geschlagen) return 1;
  if (imSchach(ziehen(st, z))) return 2;
  if (Math.abs(z.figur) === KOENIG) return 3;
  return 4;
}

/**
 * Warum ein Zug nicht zum Ziel führt. `rest` sind die Züge, die der Spieler
 * bis zum Matt noch hat, diesen eingeschlossen.
 */
export function fehlerErklaerung(st: Stellung, z: Zug, rest: number): Erklaerung {
  const zugText = zugVerweis(san(st, z), z, 'schlecht');
  const nach = ziehen(st, z);
  const gegner = farbName(nach.amZug);
  const falsch: Pfeil = { von: z.von, nach: z.nach, art: 'schlecht' };

  if (istPatt(nach)) {
    return erklaerung(
      `${zugText} wäre Patt: ${gegner} hat keinen Zug mehr, steht aber nicht im Schach – damit endet die Partie remis.`,
      [falsch],
      [koenigFeld(nach.brett, nach.amZug)],
    );
  }

  const antworten = zuege(nach).sort(
    (a, b) => antwortRang(nach, a, z.nach) - antwortRang(nach, b, z.nach),
  );

  if (rest === 1) {
    if (!imSchach(nach)) {
      return erklaerung(
        `${zugText} gibt kein Schach – also auch kein Matt. Gesucht ist ein Zug, der Schach bietet und dem König jeden Ausweg nimmt.`,
        [falsch],
        [koenigFeld(nach.brett, nach.amZug)],
      );
    }
    const a = antworten[0];
    const antwort = zugVerweis(san(nach, a), a, 'gegner');
    let warum: string;
    if (Math.abs(a.figur) === KOENIG && !a.geschlagen)
      warum = `der König entkommt nach ${zugVerweis(feldName(a.nach), a, 'gegner')}`;
    else if (a.geschlagen && a.nach === z.nach)
      warum = `${gegner} schlägt ${figurName(nach.brett[z.nach], 'akk')} mit ${antwort}`;
    else if (a.geschlagen) warum = `${gegner} schlägt mit ${antwort}`;
    else warum = `${gegner} zieht ${antwort} dazwischen`;
    return erklaerung(`${zugText} ist Schach, aber kein Matt: ${warum}.`, [
      falsch,
      { von: a.von, nach: a.nach, art: 'gegner' },
    ]);
  }

  const widerlegung = antworten.find((a) => !mattIn(ziehen(nach, a), rest - 1)) ?? antworten[0];
  const antwort = zugVerweis(san(nach, widerlegung), widerlegung, 'gegner');
  const danach = `Danach gibt es kein Matt ${inZuegen(rest - 1)} mehr.`;
  let text: string;
  if (widerlegung.geschlagen && widerlegung.nach === z.nach) {
    text = `${zugText}? ${gegner} schlägt ${figurName(nach.brett[z.nach], 'akk')} einfach mit ${antwort}. ${danach}`;
  } else if (widerlegung.geschlagen) {
    text = `${zugText}? ${gegner} antwortet ${antwort} und schlägt ${figurName(widerlegung.geschlagen, 'akk')} auf ${feldName(widerlegung.nach)}. ${danach}`;
  } else if (imSchach(ziehen(nach, widerlegung))) {
    text = `${zugText}? ${gegner} gibt mit ${antwort} selbst Schach und gewinnt Zeit. ${danach}`;
  } else if (Math.abs(widerlegung.figur) === KOENIG) {
    text = `${zugText}? Der König läuft mit ${antwort} aus dem Netz. ${danach}`;
  } else {
    text = `${zugText}? ${gegner} antwortet ${antwort}. ${danach}`;
  }
  return erklaerung(text, [falsch, { von: widerlegung.von, nach: widerlegung.nach, art: 'gegner' }]);
}

/** Was der Spieler nach `st` droht, wenn der Gegner einfach aussetzen dürfte. */
function drohung(st: Stellung): Zug | null {
  const ausgesetzt: Stellung = { ...st, amZug: (-st.amZug) as Farbe, ep: -1 };
  if (imSchach(ausgesetzt)) return null;
  return zuege(ausgesetzt).find((z) => istMatt(ziehen(ausgesetzt, z))) ?? null;
}

/**
 * Die Erklärung zu einem richtigen Zug, der noch nicht mattsetzt, samt der
 * Antwort des Gegners.
 */
export function gutErklaerung(st: Stellung, z: Zug, antwort: Zug): Erklaerung {
  const zugText = zugVerweis(san(st, z), z, 'gut');
  const nach = ziehen(st, z);
  const gegner = farbName(nach.amZug);
  const moeglich = zuege(nach).length;
  const antwortText = zugVerweis(san(nach, antwort), antwort, 'gegner');
  const saetze: string[] = [];

  if (imSchach(nach)) {
    saetze.push(
      moeglich === 1
        ? `${zugText} – Schach, und ${gegner} bleibt nur ein einziger Zug.`
        : `${zugText} – Schach, und ${gegner} bleiben nur ${ZAHLEN[moeglich] ?? moeglich} Züge.`,
    );
  } else {
    const droht = drohung(nach);
    saetze.push(
      droht
        ? `${zugText} – kein Schach, aber jetzt droht ${zugVerweis(san({ ...nach, amZug: st.amZug, ep: -1 }, droht), droht, 'gut')}.`
        : `${zugText} – ein stiller Zug: ${gegner} muss ziehen, und jeder Zug macht es schlimmer.`,
    );
  }

  const opfer = antwort.geschlagen && antwort.nach === z.nach;
  saetze.push(
    opfer
      ? `${gegner} nimmt das Opfer mit ${antwortText} an – es hilft nicht.`
      : moeglich === 1
        ? `Also ${antwortText}.`
        : `${gegner} wehrt sich mit ${antwortText}.`,
  );
  return erklaerung(saetze.join(' '), [
    { von: z.von, nach: z.nach, art: 'gut' },
    { von: antwort.von, nach: antwort.nach, art: 'gegner' },
  ]);
}

/**
 * Die Schläge aller Figuren, die gerade Schach geben – das zeigt ein gelöstes
 * Brett von sich aus, damit man das Matt ohne Lesen erkennt.
 */
export function schachAnzeige(st: Stellung): Anzeige {
  const k = koenigFeld(st.brett, st.amZug);
  if (k < 0 || !imSchach(st)) return { pfeile: [], felder: [] };
  return {
    pfeile: angreifer(st.brett, k, (-st.amZug) as Farbe).map((von) => ({ von, nach: k, art: 'gut' as const })),
    felder: [k],
  };
}

export function mattText(st: Stellung, z: Zug): Erklaerung {
  const nach = ziehen(st, z);
  return erklaerung(
    `${zugVerweis(san(st, z), z, 'gut')} – Matt! ${mattGruende(nach)}`,
    schachAnzeige(nach).pfeile,
    schachAnzeige(nach).felder,
  );
}

/* ------------------------------------------------------------------ *
 * Rätsel                                                              *
 * ------------------------------------------------------------------ */

export type Schwierigkeit = 'leicht' | 'mittel' | 'schwer';

/** Leicht ist Matt in eins, Mittel in zwei, Schwer in drei. */
export const MATT_IN: Record<Schwierigkeit, number> = { leicht: 1, mittel: 2, schwer: 3 };

export interface Raetsel {
  id: number;
  schwierigkeit: Schwierigkeit;
  /** Die Stellung mit dem Spieler am Zug – der Zug des Gegners davor ist schon gespielt. */
  fen: string;
  /** Der Zug des Gegners, der zur Stellung geführt hat (UCI), für die Markierung. */
  zuletzt: string;
  /** Die Lösung von Lichess in UCI, abwechselnd Spieler und Gegner. */
  loesung: string[];
  /** Kennung des Rätsels bei Lichess – damit man es dort wiederfindet. */
  lichess: string;
  /** Wertung bei Lichess; das Spiel ordnet danach. */
  wertung: number;
}

export interface Daten {
  raetsel: Raetsel[];
}

const STARTS = new Map<string, Stellung>();
export function startVon(r: Raetsel): Stellung {
  let st = STARTS.get(r.fen);
  if (!st) {
    st = fenLesen(r.fen);
    STARTS.set(r.fen, st);
  }
  return st;
}

export const spielerVon = (r: Raetsel): Farbe => startVon(r).amZug;

/** Spielt UCI-Züge nach. Bricht ein Zug die Regeln, endet die Folge davor. */
export function nachspielen(start: Stellung, folge: string[]): { stellung: Stellung; gueltig: number } {
  let st = start;
  for (let i = 0; i < folge.length; i++) {
    const z = zugAus(st, folge[i]);
    if (!z) return { stellung: st, gueltig: i };
    st = ziehen(st, z);
  }
  return { stellung: st, gueltig: folge.length };
}

/**
 * Prüft, ob ein Rätsel wirklich ein Matt in genau `n` ist und die Lösung von
 * Lichess dazu passt. Das benutzen Erzeuger und Prüfskript.
 */
export function raetselPruefen(r: Raetsel): string | null {
  const n = MATT_IN[r.schwierigkeit];
  const start = startVon(r);
  if (imSchach({ ...start, amZug: (-start.amZug) as Farbe })) return 'Gegner steht im Schach, obwohl er nicht am Zug ist';
  if (r.loesung.length !== 2 * n - 1) return `Lösung hat ${r.loesung.length} Halbzüge statt ${2 * n - 1}`;
  if (!mattIn(start, n)) return `kein Matt in ${n}`;
  if (n > 1 && mattIn(start, n - 1)) return `schon Matt in ${n - 1}`;
  const { stellung, gueltig } = nachspielen(start, r.loesung);
  if (gueltig !== r.loesung.length) return `Lösungszug ${gueltig + 1} ist nicht legal`;
  if (!istMatt(stellung)) return 'Lösung endet nicht im Matt';
  return null;
}

/* ------------------------------------------------------------------ *
 * Was das Spiel beim Spielen braucht                                  *
 * ------------------------------------------------------------------ */

export const LEBEN = 3;

export type Ende = 'verloren' | 'aufgegeben';

export interface Partie {
  /** Die gespielten Halbzüge seit der Rätselstellung (UCI), abwechselnd Spieler und Gegner. */
  zuege: string[];
  leben: number;
  tipps: number;
  /**
   * Für den Zug, der gerade ansteht, wurde schon die Figur verraten. Der
   * nächste Tipp spielt dann den ganzen Zug.
   */
  figurVerraten: boolean;
  /**
   * Schon versuchte falsche Züge als `halbzug:uci`. Ein zweites Mal kostet
   * derselbe Fehler nichts – er wird nur noch einmal erklärt.
   */
  falsch: string[];
  ende: Ende | null;
  /** Nach einem Ende ohne Sieg: Die Lösung wird Schritt für Schritt gezeigt. */
  lernweg: boolean;
}

export const PUNKTE: Record<Schwierigkeit, number> = { leicht: 100, mittel: 200, schwer: 400 };
export const abzugJeLeben = (s: Schwierigkeit): number => PUNKTE[s] / 4;

export const moeglichePunkte = (r: Raetsel, p: Partie): number =>
  Math.max(0, PUNKTE[r.schwierigkeit] - (LEBEN - p.leben) * abzugJeLeben(r.schwierigkeit));

export const neuePartie = (): Partie => ({
  zuege: [],
  leben: LEBEN,
  tipps: 0,
  figurVerraten: false,
  falsch: [],
  ende: null,
  lernweg: false,
});

export const stellungVon = (r: Raetsel, p: Partie): Stellung => nachspielen(startVon(r), p.zuege).stellung;

/** So viele Züge hat der Spieler noch bis zum Matt, den anstehenden eingeschlossen. */
export const restVon = (r: Raetsel, p: Partie): number =>
  MATT_IN[r.schwierigkeit] - Math.ceil(p.zuege.length / 2);

/**
 * Macht aus einem geladenen Stand eine gültige Partie. Züge, die nicht mehr
 * passen, werden abgeschnitten statt die ganze Partie zu verwerfen.
 */
export function partieLaden(r: Raetsel, roh: unknown): Partie {
  const p = roh as (Partial<Partie> & Record<string, unknown>) | null;
  if (!p || typeof p !== 'object') return neuePartie();
  const folge = Array.isArray(p.zuege) ? p.zuege.filter((z): z is string => typeof z === 'string') : [];
  const n = MATT_IN[r.schwierigkeit];
  let st = startVon(r);
  let gueltig = 0;
  for (let i = 0; i < folge.length && i < 2 * n - 1; i++) {
    const z = zugAus(st, folge[i]);
    if (!z) break;
    const nach = ziehen(st, z);
    // Ein Zug des Spielers zählt nur, wenn er das Matt rechtzeitig erzwingt.
    if (i % 2 === 0 && !zwingtMatt(nach, n - i / 2 - 1)) break;
    st = nach;
    gueltig = i + 1;
  }
  // Steht am Ende ein Zug des Spielers ohne Antwort, obwohl noch nicht matt, fehlt die Antwort.
  if (gueltig % 2 === 1 && !istMatt(st)) gueltig--;
  const zahl = (wert: unknown, standard: number, max: number) =>
    typeof wert === 'number' && Number.isInteger(wert) ? Math.min(Math.max(wert, 0), max) : standard;
  const ende = p.ende === 'verloren' || p.ende === 'aufgegeben' ? p.ende : null;
  return {
    zuege: folge.slice(0, gueltig),
    leben: zahl(p.leben, LEBEN, LEBEN),
    tipps: zahl(p.tipps, 0, Number.MAX_SAFE_INTEGER),
    figurVerraten: p.figurVerraten === true && gueltig === folge.length,
    falsch: Array.isArray(p.falsch) ? p.falsch.filter((f): f is string => typeof f === 'string') : [],
    ende,
    lernweg: ende !== null && p.lernweg === true,
  };
}

export type Status = 'laeuft' | 'gewonnen' | Ende;

export function status(r: Raetsel, p: Partie): Status {
  if (p.ende) return p.ende;
  return p.zuege.length % 2 === 1 && istMatt(stellungVon(r, p)) ? 'gewonnen' : 'laeuft';
}

export const punkte = (r: Raetsel, p: Partie): number =>
  status(r, p) === 'gewonnen' ? moeglichePunkte(r, p) : 0;

const aufLinie = (r: Raetsel, p: Partie): string | undefined =>
  p.zuege.every((z, i) => r.loesung[i] === z) ? r.loesung[p.zuege.length] : undefined;

/** Der Zug, den Tipp und Lernweg zeigen: das schnellste Matt, bevorzugt das von Lichess. */
export function besterZug(r: Raetsel, p: Partie): Zug | null {
  const st = stellungVon(r, p);
  const rest = restVon(r, p);
  if (rest < 1) return null;
  const lichess = aufLinie(r, p);
  let beste: Zug[] = [];
  let kuerzeste = Infinity;
  for (const z of zuege(st)) {
    const d = restDistanz(ziehen(st, z), rest - 1);
    if (d === null) continue;
    if (d < kuerzeste) {
      kuerzeste = d;
      beste = [z];
    } else if (d === kuerzeste) beste.push(z);
  }
  return beste.find((z) => uci(z) === lichess) ?? beste[0] ?? null;
}

/**
 * Die Antwort des Gegners: die zäheste Verteidigung, also die, nach der das
 * Matt am längsten braucht. Unter gleich zähen nimmt sie die von Lichess.
 */
function verteidigung(nach: Stellung, rest: number, lichess: string | undefined): Zug {
  const antworten = zuege(nach);
  let beste: Zug[] = [];
  let laengste = -1;
  for (const a of antworten) {
    const d = mattDistanz(ziehen(nach, a), rest) ?? rest + 1;
    if (d > laengste) {
      laengste = d;
      beste = [a];
    } else if (d === laengste) beste.push(a);
  }
  return beste.find((a) => uci(a) === lichess) ?? beste[0];
}

export type Ergebnis = 'gut' | 'matt' | 'fehler' | 'bekannt' | 'nichts';

export interface Versuch {
  ergebnis: Ergebnis;
  partie: Partie;
  erklaerung: Erklaerung | null;
}

/** Spielt einen Zug des Spielers mitsamt der Antwort des Gegners – oder erklärt, warum er nicht geht. */
function weiter(r: Raetsel, p: Partie, z: Zug): { partie: Partie; erklaerung: Erklaerung; matt: boolean } {
  const st = stellungVon(r, p);
  const nach = ziehen(st, z);
  if (istMatt(nach)) {
    return {
      partie: { ...p, zuege: [...p.zuege, uci(z)], figurVerraten: false },
      erklaerung: mattText(st, z),
      matt: true,
    };
  }
  const folge = [...p.zuege, uci(z)];
  const lichess = folge.every((u, i) => r.loesung[i] === u) ? r.loesung[folge.length] : undefined;
  const antwort = verteidigung(nach, restVon(r, p) - 1, lichess);
  return {
    partie: { ...p, zuege: [...folge, uci(antwort)], figurVerraten: false },
    erklaerung: gutErklaerung(st, z, antwort),
    matt: false,
  };
}

export function zugVersuchen(r: Raetsel, p: Partie, text: string): Versuch {
  if (status(r, p) !== 'laeuft') return { ergebnis: 'nichts', partie: p, erklaerung: null };
  const st = stellungVon(r, p);
  const z = zugAus(st, text);
  if (!z) return { ergebnis: 'nichts', partie: p, erklaerung: null };
  const rest = restVon(r, p);
  if (zwingtMatt(ziehen(st, z), rest - 1)) {
    const w = weiter(r, p, z);
    return { ergebnis: w.matt ? 'matt' : 'gut', partie: w.partie, erklaerung: w.erklaerung };
  }
  const erklaerung = fehlerErklaerung(st, z, rest);
  const merkmal = `${p.zuege.length}:${text}`;
  if (p.falsch.includes(merkmal)) return { ergebnis: 'bekannt', partie: p, erklaerung };
  const falsch = [...p.falsch, merkmal];
  const partie: Partie =
    p.leben === 0 ? { ...p, falsch, ende: 'verloren' } : { ...p, falsch, leben: p.leben - 1 };
  return { ergebnis: 'fehler', partie, erklaerung };
}

/** War ein Zug an dieser Stelle schon einmal falsch? Dann zeigt das Brett ihn blass. */
export const schonFalsch = (p: Partie, text: string): boolean => p.falsch.includes(`${p.zuege.length}:${text}`);

export interface Tipp {
  partie: Partie;
  erklaerung: Erklaerung;
  /** Der Tipp hat den Zug gleich gespielt – das Spiel zeigt ihn wie einen eigenen. */
  gespielt: boolean;
  matt: boolean;
}

/**
 * Ein Tipp kostet ein Leben. Der erste zu einem Zug verrät nur die Figur, der
 * zweite spielt den Zug und erklärt ihn.
 */
export function tippKaufen(r: Raetsel, p: Partie): Tipp | null {
  if (status(r, p) !== 'laeuft' || p.leben < 1) return null;
  const z = besterZug(r, p);
  if (!z) return null;
  const bezahlt: Partie = { ...p, leben: p.leben - 1, tipps: p.tipps + 1 };
  const st = stellungVon(r, p);
  if (!p.figurVerraten) {
    const schach = imSchach(ziehen(st, z));
    return {
      partie: { ...bezahlt, figurVerraten: true },
      erklaerung: erklaerung(
        `Zieh mit ${figurName(z.figur, 'dat')} auf ${feldVerweis(z.von)}. ${
          schach ? 'Der Zug gibt Schach.' : 'Diesmal ist es kein Schach – ein stiller Zug.'
        }`,
        [],
        [z.von],
      ),
      gespielt: false,
      matt: false,
    };
  }
  const w = weiter(r, bezahlt, z);
  return { partie: w.partie, erklaerung: w.erklaerung, gespielt: true, matt: w.matt };
}

/** Welches Feld der Figurentipp gerade zeigt, falls einer gekauft ist. */
export function verrateneFigur(r: Raetsel, p: Partie): number | null {
  if (!p.figurVerraten || status(r, p) !== 'laeuft') return null;
  return besterZug(r, p)?.von ?? null;
}

export function aufgeben(r: Raetsel, p: Partie): Partie {
  return status(r, p) === 'laeuft' ? { ...p, ende: 'aufgegeben' } : p;
}

export function lernwegStarten(p: Partie): Partie {
  return p.ende ? { ...p, lernweg: true } : p;
}

export const lernwegFertig = (r: Raetsel, p: Partie): boolean => istMatt(stellungVon(r, p));

/** Ein Schritt im Lernweg: der beste Zug samt Antwort, kostenlos und erklärt. */
export function lernSchritt(r: Raetsel, p: Partie): { partie: Partie; erklaerung: Erklaerung } | null {
  if (!p.ende || lernwegFertig(r, p)) return null;
  const z = besterZug(r, p);
  if (!z) return null;
  const w = weiter(r, p, z);
  return { partie: w.partie, erklaerung: w.erklaerung };
}
