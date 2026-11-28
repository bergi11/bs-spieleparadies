/**
 * Regelkern von "Waudoku".
 *
 * Ein Rätsel ist ein n×n-Gitter, aufgeteilt in n farbige Bereiche. Gesucht sind
 * n Hunde, so dass
 *
 *   - in jedem Bereich genau ein Hund sitzt,
 *   - in jeder Zeile und jeder Spalte genau einer,
 *   - sich keine zwei Hunde berühren, auch nicht über Eck.
 *
 * Der Solver arbeitet nur mit Ausschluss und probiert nie etwas durch. Seine
 * Kniffe sind in drei Stufen sortiert; die höchste Stufe, die ein Rätsel
 * verlangt, ist seine Schwierigkeit. Weil jeder Kniff nur Felder streicht, die
 * in keiner Lösung einen Hund tragen können, beweist ein vollständig gelöstes
 * Gitter zugleich, dass die Lösung eindeutig ist.
 *
 * Das Erzeugerskript `scripts/build-waudoku.ts` importiert diesen Solver
 * direkt, statt eine Kopie mitzuführen; `npm run check:waudoku` prüft die
 * fertige Datei zusätzlich mit einer stumpfen Suche, die von den Kniffen
 * nichts weiß.
 */

export type Schwierigkeit = 'leicht' | 'mittel' | 'schwer';

export interface Raetsel {
  id: number;
  /** Kantenlänge des Gitters und zugleich Zahl der Bereiche. */
  n: number;
  schwierigkeit: Schwierigkeit;
  /** Bereichsnummer 0..n-1 je Feld, zeilenweise. */
  bereiche: number[];
  /** Die Lösung: je Zeile die Spalte, in der der Hund sitzt. */
  loesung: number[];
}

export interface Daten {
  raetsel: Raetsel[];
}

/** So viele Fehlversuche verzeiht ein Rätsel. Angezeigt als Hundeknochen. */
export const LEBEN = 3;

/** So viele Hunde darf man sich pro Rätsel verraten lassen. */
export const TIPPS = 1;

export const zeileVon = (feld: number, n: number): number => Math.floor(feld / n);
export const spalteVon = (feld: number, n: number): number => feld % n;

/** Die bis zu acht Felder rund um ein Feld. */
export function nachbarn(feld: number, n: number): number[] {
  const r = zeileVon(feld, n);
  const c = spalteVon(feld, n);
  const liste: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) liste.push(rr * n + cc);
    }
  }
  return liste;
}

/**
 * Alle Felder, die ein Hund auf `feld` für weitere Hunde sperrt: seine Zeile,
 * seine Spalte, sein Bereich und die acht Nachbarn. Das Feld selbst gehört
 * nicht dazu.
 */
export function gesperrtDurch(feld: number, n: number, bereiche: number[]): number[] {
  const r = zeileVon(feld, n);
  const c = spalteVon(feld, n);
  const b = bereiche[feld];
  const menge = new Set<number>(nachbarn(feld, n));
  for (let i = 0; i < n * n; i++) {
    if (i !== feld && (zeileVon(i, n) === r || spalteVon(i, n) === c || bereiche[i] === b)) {
      menge.add(i);
    }
  }
  return [...menge];
}

/** Die Lösung als Feldnummern statt als Spalte je Zeile. */
export const loesungsFelder = (raetsel: Raetsel): number[] =>
  raetsel.loesung.map((c, r) => r * raetsel.n + c);

/* ------------------------------------------------------------------ *
 * Solver                                                              *
 * ------------------------------------------------------------------ */

/**
 * Die drei Einteilungen des Gitters, in denen je Teil genau ein Hund sitzt.
 * `einheiten[art][i]` sind die Felder der i-ten Zeile, Spalte oder des i-ten
 * Bereichs.
 */
type Art = 'zeile' | 'spalte' | 'bereich';
const ARTEN: Art[] = ['zeile', 'spalte', 'bereich'];

function einheitenVon(n: number, bereiche: number[]): Record<Art, number[][]> {
  const leer = () => Array.from({ length: n }, () => [] as number[]);
  const einheiten = { zeile: leer(), spalte: leer(), bereich: leer() };
  for (let feld = 0; feld < n * n; feld++) {
    einheiten.zeile[zeileVon(feld, n)].push(feld);
    einheiten.spalte[spalteVon(feld, n)].push(feld);
    einheiten.bereich[bereiche[feld]].push(feld);
  }
  return einheiten;
}

export type Loesungsstand =
  /**
   * Eindeutig und ohne Raten lösbar. `stufe` ist der schwerste Kniff, der
   * gebraucht wurde; `kniffe` zählt, wie oft Kniffe der Stufen 2 und 3 nötig
   * waren – ein grobes Maß dafür, wie zäh das Rätsel innerhalb seiner Stufe ist.
   */
  | { art: 'geloest'; hunde: number[]; stufe: 1 | 2 | 3; kniffe: number }
  /** Mit den erlaubten Kniffen geht es nicht weiter – hier müsste man raten. */
  | { art: 'offen' }
  /** Die Bereiche lassen keine Lösung zu. */
  | { art: 'leer' };

/**
 * Löst ein Rätsel durch Ausschluss. `hoechsteStufe` begrenzt, welche Kniffe
 * erlaubt sind:
 *
 *   1. Hat eine Zeile, Spalte oder ein Bereich nur noch ein freies Feld, sitzt
 *      der Hund dort. Jeder Hund sperrt Zeile, Spalte, Bereich und Nachbarn.
 *   2. Liegt ein Bereich ganz in einer Zeile (oder Spalte), gehört deren Hund
 *      ihm – der Rest der Zeile fällt weg. Ebenso umgekehrt: Liegen die freien
 *      Felder einer Zeile ganz in einem Bereich, fällt der Rest des Bereichs
 *      weg. Dazu: Ein Feld, dessen Hund alle freien Felder einer anderen
 *      Zeile, Spalte oder eines Bereichs sperren würde, fällt weg.
 *   3. Dasselbe Abzählen für mehrere auf einmal: Passen k Bereiche zusammen in
 *      k Zeilen, gehören diese Zeilen ganz ihnen. Das gilt für jedes Paar der
 *      drei Einteilungen.
 *
 * Stufe 1 wird immer zuerst ausgeschöpft, Stufe 3 nur angefasst, wenn 1 und 2
 * nichts mehr hergeben. So misst `stufe` wirklich, was nötig war.
 */
export function loese(n: number, bereiche: number[], hoechsteStufe: 1 | 2 | 3 = 3): Loesungsstand {
  const einheiten = einheitenVon(n, bereiche);
  const sperren = Array.from({ length: n * n }, (_, feld) => gesperrtDurch(feld, n, bereiche));

  const frei = Array<boolean>(n * n).fill(true);
  const hund = Array<boolean>(n * n).fill(false);
  let stufe: 1 | 2 | 3 = 1;
  let kniffe = 0;

  const setzen = (feld: number) => {
    hund[feld] = true;
    frei[feld] = false;
    for (const f of sperren[feld]) frei[f] = false;
  };

  const kandidaten = (einheit: number[]) => einheit.filter((f) => frei[f]);
  const besetzt = (einheit: number[]) => einheit.some((f) => hund[f]);

  /** Stufe 1. Gibt `false` zurück, wenn sich ein Widerspruch zeigt. */
  const einzelne = (): boolean => {
    for (let bewegt = true; bewegt; ) {
      bewegt = false;
      for (const art of ARTEN) {
        for (const einheit of einheiten[art]) {
          if (besetzt(einheit)) continue;
          const k = kandidaten(einheit);
          if (k.length === 0) return false;
          if (k.length === 1) {
            setzen(k[0]);
            bewegt = true;
          }
        }
      }
    }
    return true;
  };

  /** Streicht Felder; sagt, ob sich etwas getan hat. */
  const streichen = (felder: number[]): boolean => {
    let getan = false;
    for (const f of felder) {
      if (frei[f]) {
        frei[f] = false;
        getan = true;
      }
    }
    return getan;
  };

  /**
   * Abzählen zwischen zwei Einteilungen: Teilmengen aus `von`, deren freie
   * Felder zusammen genau so viele Einheiten aus `nach` berühren, wie die
   * Teilmenge groß ist. `groesse` 1 ist Stufe 2, alles darüber Stufe 3.
   */
  const abzaehlen = (von: Art, nach: Art, nurEinzeln: boolean): boolean => {
    const nachIndex = (feld: number) =>
      nach === 'zeile' ? zeileVon(feld, n) : nach === 'spalte' ? spalteVon(feld, n) : bereiche[feld];

    const offen = einheiten[von]
      .map((einheit, i) => ({ i, k: kandidaten(einheit) }))
      .filter(({ i }) => !besetzt(einheiten[von][i]));
    const m = offen.length;
    if (m < 2) return false;

    // Je offener Einheit: Bitmaske der Einheiten aus `nach`, die sie berührt.
    const beruehrt = offen.map(({ k }) => k.reduce((maske, f) => maske | (1 << nachIndex(f)), 0));
    const zugehoerig = (feld: number, auswahl: number) =>
      offen.some(({ i }, j) => (auswahl & (1 << j)) !== 0 && einheiten[von][i].includes(feld));

    for (let auswahl = 1; auswahl < 1 << m; auswahl++) {
      const groesse = popcount(auswahl);
      if (nurEinzeln ? groesse !== 1 : groesse < 2 || groesse >= m) continue;

      let ziel = 0;
      for (let j = 0; j < m; j++) if (auswahl & (1 << j)) ziel |= beruehrt[j];
      if (popcount(ziel) !== groesse) continue;

      const weg: number[] = [];
      for (let t = 0; t < n; t++) {
        if (!(ziel & (1 << t))) continue;
        for (const f of kandidaten(einheiten[nach][t])) {
          if (!zugehoerig(f, auswahl)) weg.push(f);
        }
      }
      if (streichen(weg)) return true;
    }
    return false;
  };

  const PAARE: [Art, Art][] = [
    ['bereich', 'zeile'],
    ['bereich', 'spalte'],
    ['zeile', 'bereich'],
    ['spalte', 'bereich'],
    ['zeile', 'spalte'],
    ['spalte', 'zeile'],
  ];

  /** Stufe 2, zweiter Teil: Felder, die eine andere Einheit leerfegen würden. */
  const vorausschauen = (): boolean => {
    for (let feld = 0; feld < n * n; feld++) {
      if (!frei[feld]) continue;
      const gesperrt = new Set(sperren[feld]);
      const fegtLeer = ARTEN.some((art) =>
        einheiten[art].some(
          (einheit) =>
            !einheit.includes(feld) &&
            !besetzt(einheit) &&
            kandidaten(einheit).every((f) => gesperrt.has(f)),
        ),
      );
      if (fegtLeer) {
        frei[feld] = false;
        return true;
      }
    }
    return false;
  };

  for (;;) {
    if (!einzelne()) return { art: 'leer' };
    if (hund.filter(Boolean).length === n) break;

    let weiter = false;
    if (hoechsteStufe >= 2) {
      weiter = PAARE.some(([von, nach]) => abzaehlen(von, nach, true)) || vorausschauen();
      if (weiter && stufe < 2) stufe = 2;
    }
    if (!weiter && hoechsteStufe >= 3) {
      weiter = PAARE.some(([von, nach]) => abzaehlen(von, nach, false));
      if (weiter) stufe = 3;
    }
    if (!weiter) return { art: 'offen' };
    kniffe++;
  }

  const hunde = hund.flatMap((h, feld) => (h ? [feld] : []));
  return { art: 'geloest', hunde, stufe, kniffe };
}

function popcount(x: number): number {
  let anzahl = 0;
  for (; x; x &= x - 1) anzahl++;
  return anzahl;
}

/**
 * Zählt die Lösungen durch stumpfes Durchsuchen, Zeile für Zeile – höchstens
 * bis `grenze`. Das ist kein Werkzeug fürs Spiel, sondern die Gegenprobe für
 * das Prüfskript: Sie weiß nichts von den Kniffen und kann ihnen darum nicht
 * dieselben Fehler nachmachen.
 */
export function zaehleLoesungen(n: number, bereiche: number[], grenze = 2): number {
  const spalteFrei = Array<boolean>(n).fill(true);
  const bereichFrei = Array<boolean>(n).fill(true);
  let anzahl = 0;

  const suche = (r: number, vorige: number) => {
    if (anzahl >= grenze) return;
    if (r === n) {
      anzahl++;
      return;
    }
    for (let c = 0; c < n; c++) {
      const b = bereiche[r * n + c];
      if (!spalteFrei[c] || !bereichFrei[b] || Math.abs(c - vorige) <= 1) continue;
      spalteFrei[c] = bereichFrei[b] = false;
      suche(r + 1, c);
      spalteFrei[c] = bereichFrei[b] = true;
    }
  };

  suche(0, -2);
  return anzahl;
}

/** Hängt jeder Bereich in sich zusammen (über Kanten, nicht über Ecken)? */
export function bereicheZusammenhaengend(n: number, bereiche: number[]): boolean {
  for (let b = 0; b < n; b++) {
    const felder = bereiche.flatMap((x, feld) => (x === b ? [feld] : []));
    if (felder.length === 0) return false;
    const erreicht = new Set([felder[0]]);
    const stapel = [felder[0]];
    while (stapel.length) {
      const feld = stapel.pop()!;
      const r = zeileVon(feld, n);
      const c = spalteVon(feld, n);
      const daneben = [
        r > 0 ? feld - n : -1,
        r < n - 1 ? feld + n : -1,
        c > 0 ? feld - 1 : -1,
        c < n - 1 ? feld + 1 : -1,
      ];
      for (const f of daneben) {
        if (f >= 0 && bereiche[f] === b && !erreicht.has(f)) {
          erreicht.add(f);
          stapel.push(f);
        }
      }
    }
    if (erreicht.size !== felder.length) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ *
 * Was das Spiel beim Spielen braucht                                  *
 * ------------------------------------------------------------------ */

export const LEER = 0;
export const KREUZ = 1;
export const HUND = 2;
export type Zelle = typeof LEER | typeof KREUZ | typeof HUND;

/** Der Stand eines einzelnen Rätsels, so wie er gespeichert wird. */
export interface Partie {
  zellen: Zelle[];
  leben: number;
  /** Wie viele Hunde schon verraten wurden. */
  tipps: number;
}

export const neuePartie = (raetsel: Raetsel): Partie => ({
  zellen: Array<Zelle>(raetsel.n * raetsel.n).fill(LEER),
  leben: LEBEN,
  tipps: 0,
});

/**
 * Macht aus einem geladenen Stand eine gültige Partie. Passt er nicht zum
 * Rätsel (falsche Feldzahl, kaputte Werte), wird neu angefangen statt
 * abzustürzen; einzelne unbekannte Zellwerte werden zu leeren Feldern.
 */
export function partieLaden(raetsel: Raetsel, roh: unknown): Partie {
  const p = roh as Partial<Partie> | null;
  if (!p || !Array.isArray(p.zellen) || p.zellen.length !== raetsel.n * raetsel.n) {
    return neuePartie(raetsel);
  }
  const loesung = new Set(loesungsFelder(raetsel));
  const zellen = p.zellen.map((z, feld): Zelle => {
    if (z === KREUZ) return KREUZ;
    // Ein Hund kann nur liegen, wo er hingehört – falsche werden nie gesetzt.
    if (z === HUND && loesung.has(feld)) return HUND;
    return LEER;
  });
  const zahl = (wert: unknown, standard: number, max: number) =>
    typeof wert === 'number' && Number.isInteger(wert) ? Math.min(Math.max(wert, 0), max) : standard;
  return {
    zellen,
    leben: zahl(p.leben, LEBEN, LEBEN),
    tipps: zahl(p.tipps, 0, TIPPS),
  };
}

export type Status = 'laeuft' | 'gewonnen' | 'verloren';

export function status(raetsel: Raetsel, partie: Partie): Status {
  if (partie.leben <= 0) return 'verloren';
  const hunde = partie.zellen.filter((z) => z === HUND).length;
  return hunde === raetsel.n ? 'gewonnen' : 'laeuft';
}

export type Ergebnis =
  | 'gesetzt'
  | 'entfernt'
  /** Dort gehört kein Hund hin: ein Leben weg, das Feld bekommt ein ✕. */
  | 'fehler'
  | 'gekreuzt'
  | 'geleert'
  /** Nichts zu tun, etwa weil das Rätsel schon vorbei ist. */
  | 'nichts';

export interface Zug {
  partie: Partie;
  ergebnis: Ergebnis;
}

/**
 * Tippen im Hundemodus: setzt einen Hund oder nimmt ihn wieder weg.
 *
 * Geprüft wird gegen die Lösung, nicht nur gegen die Regeln. Weil es genau eine
 * Lösung gibt, ist ein Hund an falscher Stelle sicher falsch – auch wenn er
 * gerade noch niemanden berührt. Wer rät, zahlt dafür ein Leben.
 */
export function hundTippen(raetsel: Raetsel, partie: Partie, feld: number): Zug {
  if (status(raetsel, partie) !== 'laeuft') return { partie, ergebnis: 'nichts' };
  const zellen = [...partie.zellen];

  if (zellen[feld] === HUND) {
    zellen[feld] = LEER;
    return { partie: { ...partie, zellen }, ergebnis: 'entfernt' };
  }

  const richtig = raetsel.loesung[zeileVon(feld, raetsel.n)] === spalteVon(feld, raetsel.n);
  if (!richtig) {
    // Das ✕ ist bezahlt: Der Spieler weiß jetzt, dass hier keiner sitzt.
    zellen[feld] = KREUZ;
    return { partie: { ...partie, zellen, leben: partie.leben - 1 }, ergebnis: 'fehler' };
  }

  zellen[feld] = HUND;
  return { partie: { ...partie, zellen }, ergebnis: 'gesetzt' };
}

/** Tippen im Kreuzmodus: ✕ setzen oder wegnehmen. Auf Hunden passiert nichts. */
export function kreuzTippen(raetsel: Raetsel, partie: Partie, feld: number): Zug {
  if (status(raetsel, partie) !== 'laeuft') return { partie, ergebnis: 'nichts' };
  const zelle = partie.zellen[feld];
  if (zelle === HUND) return { partie, ergebnis: 'nichts' };

  const zellen = [...partie.zellen];
  zellen[feld] = zelle === KREUZ ? LEER : KREUZ;
  return { partie: { ...partie, zellen }, ergebnis: zelle === KREUZ ? 'geleert' : 'gekreuzt' };
}

/**
 * Felder, die durch die schon gesetzten Hunde ohnehin ausscheiden: gleiche
 * Zeile, Spalte, gleicher Bereich oder direkt daneben. Das Spiel kann sie
 * abblenden – es verrät nichts, was nicht schon auf dem Brett steht.
 */
export function blockiert(raetsel: Raetsel, zellen: Zelle[]): boolean[] {
  const { n, bereiche } = raetsel;
  const treffer = Array<boolean>(n * n).fill(false);
  zellen.forEach((z, feld) => {
    if (z !== HUND) return;
    for (const f of gesperrtDurch(feld, n, bereiche)) treffer[f] = true;
  });
  return treffer;
}

/**
 * Ein Tipp verrät einen Hund, der noch fehlt – den obersten, damit derselbe
 * Stand immer denselben Tipp ergibt.
 */
export function tippen(raetsel: Raetsel, partie: Partie): Zug {
  if (status(raetsel, partie) !== 'laeuft' || partie.tipps >= TIPPS) {
    return { partie, ergebnis: 'nichts' };
  }
  const feld = loesungsFelder(raetsel).find((f) => partie.zellen[f] !== HUND);
  if (feld === undefined) return { partie, ergebnis: 'nichts' };

  const zellen = [...partie.zellen];
  zellen[feld] = HUND;
  return { partie: { ...partie, zellen, tipps: partie.tipps + 1 }, ergebnis: 'gesetzt' };
}
