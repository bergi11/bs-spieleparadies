/**
 * Das Tutorial von "Sudoku": die Kniffe des Solvers, je an einer echten
 * Stellung erklärt und Seite für Seite durchzuklicken.
 *
 * Wie bei Waudoku kommen die Schlüsse und ihre Texte vom Solver
 * (`naechsterHinweis`, `hinweisText`); von Hand stehen nur die Vorgaben, die
 * Einleitungen, Fragen und das „Merke“. `npm run check:sudoku` prüft, dass
 * jede Lektion noch den Kniff zeigt, den ihr Text verspricht.
 *
 * Die Vorgaben stammen aus früheren Läufen des Erzeugers, stehen aber als
 * Kopie hier: `raetsel.json` ist erzeugt, und eine neue Auflage soll das
 * Tutorial nicht umwerfen können.
 */
import type { TutorialInhalt, TutorialLektion, TutorialSeite } from '../../components/Tutorial';
import {
  FELDER,
  bit,
  brett,
  felderVon,
  hinweisAnwenden,
  hinweisText,
  hinweisZiele,
  hinweisZiffer,
  kandidaten,
  loese,
  naechsterHinweis,
  neuePartie,
  type Hinweis,
  type Partie,
  type Raetsel,
} from './logic';

export interface BrettLektion extends TutorialLektion {
  art: 'brett';
  /** 81 Zeichen, zeilenweise; `0` ist leer. */
  vorgabe: string;
  /** So viele Schlüsse zieht der Solver, bevor die Lektion anfängt. */
  vorlauf: number;
  /** So viele Schlüsse zeigt die Lektion. */
  schritte: number;
  /** Welche Art der erste gezeigte Schluss hat – nur für das Prüfskript. */
  erwartet: Hinweis['art'];
  /** Bei Gruppen: versteckt oder nackt – auch nur fürs Prüfskript. */
  versteckt?: boolean;
  einleitung: string;
  /** Die Frage vor dem ersten Schluss – erst denken, dann weitertippen. */
  frage: string;
  merke: string;
}

export interface TextLektion extends TutorialLektion {
  art: 'text';
  punkte: string[];
}

export type Lektion = BrettLektion | TextLektion;

export interface Seite extends TutorialSeite {
  werte: number[];
  /** Die Möglichkeiten, die die Seite als Notiz zeigt – je Feld eine Maske. */
  notizen: number[];
  /** Möglichkeiten, die auf dieser Seite wegfallen; sie erscheinen durchgestrichen. */
  weg: number[];
  /** Felder, die leuchten – auf sie kommt es an. */
  quelle: number[];
  /** Felder, die der Schluss verändert. */
  ziele: number[];
  /** Das Feld, in dem gerade eine Ziffer neu steht. */
  neu: number | null;
  /** Die Ziffer, um die es geht: Sie wird überall auf dem Brett hervorgehoben. */
  ziffer: number | null;
}

export const LEKTIONEN: Lektion[] = [
  {
    art: 'brett',
    id: 'block',
    titel: 'Wo passt die Ziffer?',
    kurz: 'Eine Ziffer, ein Block: Bleibt nur ein Feld, steht sie dort.',
    ab: 'leicht',
    vorgabe:
      '000102350270830196000690000030000789090010030487000010000081000359026071041309000',
    vorlauf: 0,
    schritte: 1,
    erwartet: 'versteckt',
    einleitung:
      'Der wichtigste Kniff überhaupt: Nimm dir eine Ziffer und einen Block vor. Jede 3 auf dem ' +
      'Brett sperrt ihre Zeile und ihre Spalte für alle anderen 3er. Was im Block dann noch ' +
      'übrig bleibt, sind die Plätze, an denen die 3 stehen kann. Die 3er sind hervorgehoben.',
    frage:
      'Schau auf den Block oben links. Welche Zeilen und Spalten sind dort für die 3 schon ' +
      'gesperrt – und wie viele Felder bleiben übrig?',
    merke:
      'Geh die Ziffern der Reihe nach durch und frag für jeden Block: Wo kann sie hier noch hin? ' +
      'Ziffern, die schon oft auf dem Brett stehen, sperren am meisten – mit ihnen anzufangen ' +
      'lohnt sich.',
  },
  {
    art: 'brett',
    id: 'linie',
    titel: 'Auch Zeilen und Spalten',
    kurz: 'Dieselbe Frage für eine ganze Zeile oder Spalte.',
    ab: 'leicht',
    vorgabe:
      '030008100000060043061020090005004080000709000080600300010070430750090000003800070',
    vorlauf: 1,
    schritte: 1,
    erwartet: 'versteckt',
    einleitung:
      'Was für Blöcke gilt, gilt genauso für Zeilen und Spalten: Jede Ziffer steht in jeder ' +
      'Zeile genau einmal. Findest du in den Blöcken nichts mehr, nimm dir eine Zeile oder ' +
      'Spalte vor und frag dort.',
    frage:
      'Wohin kann die 3 in Zeile 5? Prüf für jedes leere Feld der Zeile, ob in seiner Spalte ' +
      'oder seinem Block schon eine 3 steht.',
    merke:
      'Eine fast volle Zeile, Spalte oder ein fast voller Block ist eine Einladung: Welche ' +
      'Ziffern fehlen noch, und wohin passt jede davon?',
  },
  {
    art: 'brett',
    id: 'feld',
    titel: 'Nur noch eine Ziffer',
    kurz: 'Andersherum: Ein Feld, in das nur noch eine einzige Ziffer passt.',
    ab: 'leicht',
    vorgabe:
      '048010607001400050700900008000002706000000000407100000600001003030004200109030560',
    vorlauf: 2,
    schritte: 1,
    erwartet: 'nackt',
    einleitung:
      'Manchmal hilft die Frage „Wo passt die Ziffer?“ nirgends weiter. Dann dreh sie um und ' +
      'frag ein einzelnes Feld: Welche Ziffern stehen schon in seiner Zeile, seiner Spalte und ' +
      'seinem Block? Fehlt nur noch eine, gehört sie hierher.',
    frage:
      'Schau auf das Feld in Zeile 8, Spalte 3. Die leuchtenden Felder sehen es alle. Welche ' +
      'Ziffer von 1 bis 9 kommt unter ihnen nicht vor?',
    merke:
      'Felder in vollen Zeilen und Spalten, die sich mit einem vollen Block kreuzen, sind gute ' +
      'Kandidaten: Dort sehen viele Ziffern auf einmal hin.',
  },
  {
    art: 'brett',
    id: 'block-zeigt',
    titel: 'Ein Block zeigt auf eine Zeile',
    kurz: 'Liegen alle Plätze im Block auf einer Linie, fällt die Ziffer dort sonst weg.',
    ab: 'mittel',
    vorgabe:
      '002007690000030005061080270900170040000000000010093007059020760200060000083700400',
    vorlauf: 3,
    schritte: 1,
    erwartet: 'liegtIn',
    einleitung:
      'Ab Mittel reichen die einfachen Fragen nicht immer. Dann helfen Notizen: die Ziffern, ' +
      'die in einem Feld noch möglich sind. Hier stehen nur die Plätze der 4 – überall dort, wo ' +
      'eine 4 noch hinpasst.',
    frage:
      'Schau auf den Block unten links: Wo kann die 4 dort hin? Und was heißt das für den Rest ' +
      'dieser Zeile?',
    merke:
      'Liegen in einem Block alle Plätze einer Ziffer in derselben Zeile (oder Spalte), steht ' +
      'die Ziffer dieser Zeile sicher in diesem Block. Im Rest der Zeile kannst du sie ' +
      'streichen – auch wenn du noch nicht weißt, in welchem Feld genau sie landet.',
  },
  {
    art: 'brett',
    id: 'zeile-zeigt',
    titel: 'Eine Zeile zeigt auf einen Block',
    kurz: 'Umgekehrt: Liegen alle Plätze einer Zeile in einem Block, fällt die Ziffer im Block sonst weg.',
    ab: 'mittel',
    vorgabe:
      '060100070000005002720400600003000100900201005008000900002008043400500000030004090',
    vorlauf: 2,
    schritte: 1,
    erwartet: 'liegtIn',
    einleitung:
      'Der Kniff von eben geht auch andersherum. Die Notizen zeigen wieder nur die Plätze einer ' +
      'Ziffer, diesmal der 3.',
    frage:
      'In Zeile 3 passt die 3 nur noch in zwei Felder. In welchem Block liegen beide – und wo ' +
      'kann die 3 in diesem Block dann nicht mehr stehen?',
    merke:
      'Liegen in einer Zeile oder Spalte alle Plätze einer Ziffer im selben Block, gehört die ' +
      'Ziffer des Blocks dorthin. Im übrigen Block fällt sie weg.',
  },
  {
    art: 'brett',
    id: 'paar',
    titel: 'Zwei Felder, zwei Ziffern',
    kurz: 'Ein Paar: Zwei Felder, die nur dieselben zwei Ziffern haben, teilen sie sich.',
    ab: 'schwer',
    vorgabe:
      '002400030040520600900010000090000307130000089708000040000080003001035090050007100',
    vorlauf: 6,
    schritte: 1,
    erwartet: 'gruppe',
    versteckt: false,
    einleitung:
      'Auf Schwer lohnt es sich, in einem Block alle Möglichkeiten zu notieren. Hier stehen sie ' +
      'für den Block rechts in der Mitte – je Feld die Ziffern, die dort noch gehen.',
    frage:
      'Zwei Felder im Block haben genau dieselben zwei Möglichkeiten. Was heißt das für die ' +
      'übrigen Felder des Blocks?',
    merke:
      'Haben zwei Felder einer Zeile, Spalte oder eines Blocks nur dieselben zwei Ziffern, ' +
      'stehen genau diese beiden dort – nur die Reihenfolge ist offen. Überall sonst in der ' +
      'Einheit fallen die zwei Ziffern weg. Mit drei Feldern und drei Ziffern geht es genauso.',
  },
  {
    art: 'brett',
    id: 'verstecktes-paar',
    titel: 'Das versteckte Paar',
    kurz: 'Zwei Ziffern, die nur in dieselben zwei Felder passen, verdrängen alles andere.',
    ab: 'schwer',
    vorgabe:
      '043020900000089030700300100004000701090000050206000400001008009020610000005090210',
    vorlauf: 4,
    schritte: 1,
    erwartet: 'gruppe',
    versteckt: true,
    einleitung:
      'Das Paar gibt es auch versteckt: Diesmal schaut man nicht auf die Felder, sondern auf die ' +
      'Ziffern. Die Notizen zeigen alle Möglichkeiten in Zeile 2.',
    frage:
      'Die 4 und die 7 passen in Zeile 2 nur in dieselben zwei Felder. Was bleibt dann für die ' +
      'anderen Notizen in diesen beiden Feldern?',
    merke:
      'Passen zwei Ziffern in einer Einheit nur in dieselben zwei Felder, belegen sie diese ' +
      'Felder ganz – alle anderen Ziffern dort fallen weg. Oft kommt danach gleich ein ' +
      'Einzelner zum Vorschein.',
  },
  {
    art: 'brett',
    id: 'x-wing',
    titel: 'Das Kreuz (X-Wing)',
    kurz: 'Eine Ziffer in zwei Spalten, jeweils nur in denselben zwei Zeilen.',
    ab: 'schwer',
    vorgabe:
      '043020900000089030700300100004000701090000050206000400001008009020610000005090210',
    vorlauf: 7,
    schritte: 1,
    erwartet: 'fisch',
    einleitung:
      'Der seltenste Kniff, den der Solver kennt. Wir bleiben beim Brett von eben, ein paar ' +
      'Schritte später. Die Notizen zeigen nur die Plätze der 8.',
    frage:
      'In Spalte 3 und Spalte 7 passt die 8 nur noch in zwei Felder – und zwar in denselben ' +
      'beiden Zeilen. Wo kann die 8 in diesen Zeilen sonst noch stehen?',
    merke:
      'Zwei Spalten, in denen eine Ziffer nur in denselben zwei Zeilen Platz hat, bilden ein ' +
      'Rechteck. Die Ziffer steht an zwei gegenüberliegenden Ecken – welche, ist egal: In ' +
      'beiden Zeilen ist sie damit vergeben und fällt dort überall sonst weg. Mit drei Spalten ' +
      'und drei Zeilen heißt das Schwertfisch.',
  },
  {
    art: 'text',
    id: 'vorgehen',
    titel: 'So gehst du vor',
    kurz: 'Eine Reihenfolge, die fast immer weiterhilft.',
    ab: null,
    punkte: [
      'Nimm dir die Ziffern der Reihe nach vor, am besten die, die schon am häufigsten stehen, ' +
        'und frag für jeden Block: Wo kann sie hier noch hin?',
      'Dann dasselbe für Zeilen und Spalten, in denen schon viel steht.',
      'Findest du so nichts mehr, frag einzelne Felder: Welche Ziffer fehlt hier als einzige?',
      'Bleibst du hängen, notiere die Möglichkeiten – erst in einem Block, nicht gleich überall. ' +
        'Eine Notiz, die fehlt, heißt nicht „geht nicht“.',
      'In den Notizen suchst du: Plätze, die in einer Linie liegen, und Paare aus zwei Feldern ' +
        'mit denselben zwei Ziffern.',
      'Nach jedem neuen Eintrag die Notizen ringsum aufräumen – das macht das Spiel für dich.',
      'Raten kostet Leben, Denken nicht. Jedes Rätsel geht ohne Raten auf.',
      'Ein Tipp 💡 erklärt den nächsten Schluss genauso wie hier – kostet aber ein Leben.',
    ],
  },
];

/** Macht aus der Vorgabe ein Rätsel; die Lösung rechnet der Solver aus. */
export function lektionsRaetsel(lektion: BrettLektion): Raetsel {
  const vorgabe = [...lektion.vorgabe].map(Number);
  const geloest = loese(vorgabe);
  if (geloest.art !== 'geloest') throw new Error(`Tutorial „${lektion.id}“: Vorgabe nicht lösbar`);
  return {
    id: 0,
    schwierigkeit: lektion.ab ?? 'leicht',
    vorgabe: lektion.vorgabe,
    loesung: geloest.werte.join(''),
  };
}

/** Der Stand, an dem eine Lektion anfängt: die Vorgabe plus `vorlauf` Schlüsse. */
function startVon(raetsel: Raetsel, lektion: BrettLektion): Partie {
  let partie = neuePartie();
  for (let i = 0; i < lektion.vorlauf; i++) {
    partie = hinweisAnwenden(raetsel, partie, naechsterHinweis(raetsel, partie));
  }
  return partie;
}

/**
 * Welche Notizen eine Seite zeigt. Nicht alle: Ein Brett voller Notizen
 * verdeckt den Kniff. Für Einzelne gar keine, für Linien und Kreuz nur die
 * Plätze der einen Ziffer, für Paare die Möglichkeiten in ihrer Einheit.
 */
function ansicht(hinweis: Hinweis, kand: number[]): { notizen: number[]; ziffer: number | null } {
  const leer = Array<number>(FELDER).fill(0);
  switch (hinweis.art) {
    case 'versteckt':
      return { notizen: leer, ziffer: hinweis.ziffer };
    case 'liegtIn':
    case 'fisch':
      return { notizen: kand.map((m) => m & bit(hinweis.ziffer)), ziffer: hinweis.ziffer };
    case 'gruppe': {
      const einheit = new Set(felderVon(hinweis.einheit));
      return { notizen: kand.map((m, feld) => (einheit.has(feld) ? m : 0)), ziffer: null };
    }
    default:
      return { notizen: leer, ziffer: null };
  }
}

/**
 * Die Seiten einer Lektion: Einleitung, Frage, Auflösung. Zeigt eine Lektion
 * mehrere Schlüsse, bekommt nur der erste eine Frage.
 */
export function lektionsSeiten(lektion: BrettLektion): Seite[] {
  const raetsel = lektionsRaetsel(lektion);
  let partie = startVon(raetsel, lektion);
  const seiten: Seite[] = [];

  for (let i = 0; i < lektion.schritte; i++) {
    const werte = brett(raetsel, partie);
    if (werte.every(Boolean)) break;
    const kand = kandidaten(werte, partie.gestrichen);
    const hinweis = naechsterHinweis(raetsel, partie);
    const { notizen, ziffer } = ansicht(hinweis, kand);
    const vorher = { werte, notizen, weg: Array<number>(FELDER).fill(0), ziele: [], neu: null, ziffer };

    if (i === 0) {
      seiten.push({ ...vorher, quelle: [], art: 'einleitung', text: lektion.einleitung });
      seiten.push({ ...vorher, quelle: hinweis.quelle, art: 'frage', text: lektion.frage });
    }

    partie = hinweisAnwenden(raetsel, partie, hinweis);
    const gesetzt = hinweisZiffer(hinweis);
    const weg = Array<number>(FELDER).fill(0);
    if ('weg' in hinweis) for (const w of hinweis.weg) weg[w.feld] |= w.maske;
    seiten.push({
      werte: brett(raetsel, partie),
      notizen: gesetzt ? notizen.map((m, feld) => (feld === gesetzt.feld ? 0 : m)) : notizen,
      weg,
      quelle: hinweis.quelle,
      ziele: hinweisZiele(hinweis),
      neu: gesetzt?.feld ?? null,
      ziffer,
      art: 'schluss',
      text: hinweisText(hinweis),
    });
  }

  seiten[seiten.length - 1].merke = lektion.merke;
  return seiten;
}

export function lektionsInhalt(lektion: Lektion): TutorialInhalt<Seite> {
  return lektion.art === 'text'
    ? { art: 'punkte', punkte: lektion.punkte }
    : { art: 'seiten', seiten: lektionsSeiten(lektion) };
}

/** Der erste Schluss, den eine Lektion zeigt – für das Prüfskript. */
export function ersterSchluss(lektion: BrettLektion): Hinweis {
  const raetsel = lektionsRaetsel(lektion);
  return naechsterHinweis(raetsel, startVon(raetsel, lektion));
}
