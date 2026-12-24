/**
 * Das Tutorial von "Waudoku": die wichtigsten Kniffe, je an einem kleinen
 * Beispielbrett erklärt und Seite für Seite durchzuklicken.
 *
 * Die Schlüsse auf den Seiten stehen nicht von Hand hier, sondern kommen vom
 * Solver (`naechsterHinweis`) – mit demselben Text wie ein gekaufter Tipp.
 * Von Hand stehen nur die Bretter, die Einleitungen und das „Merke“. So kann
 * das Tutorial nichts erklären, was der Solver anders sieht, und
 * `npm run check:waudoku` prüft, dass jede Lektion noch den Kniff zeigt, den
 * ihr Text verspricht.
 *
 * Die Bretter sind eigene Rätsel, keine aus `raetsel.json`. Die Datei ist
 * erzeugt; hinge das Tutorial an ihr, könnte eine neue Auflage es umwerfen.
 */
import type { TutorialInhalt, TutorialLektion, TutorialSeite } from '../../components/Tutorial';
import {
  GEDACHT_NR,
  HUND,
  LEER,
  gedachteHunde,
  gesperrtDurch,
  hinweisAnwenden,
  hinweisText,
  hinweisZiele,
  loese,
  naechsterHinweis,
  type Hinweis,
  type Raetsel,
  type Zelle,
} from './logic';
import { mitTier, type Tier } from './tiere';

type Name = (bereich: number) => string;

export interface BrettLektion extends TutorialLektion {
  art: 'brett';
  /** Bereiche zeilenweise, `A` ist Bereich 0. */
  brett: string[];
  /**
   * So viele Schlüsse zieht der Solver, bevor die Lektion anfängt. Was dabei
   * herauskommt, steht schon auf dem Brett, wenn man die Lektion öffnet.
   */
  vorlauf: number;
  /** So viele Schlüsse zeigt die Lektion; `null` heißt bis zum letzten Hund. */
  schritte: number | null;
  /** Welche Art der erste gezeigte Schluss hat – nur für das Prüfskript. */
  erwartet: Hinweis['art'];
  /** Die erste Seite: der Kniff allgemein, das Brett noch unberührt. */
  einleitung: (name: Name) => string;
  /** Leuchten auf der ersten Seite die Felder, die schon gesetzte Hunde sperren? */
  zeigeSperre?: boolean;
  /**
   * Die Frage vor dem ersten Schluss – erst denken, dann weitertippen. Ohne
   * Frage bekommt in der Übung jeder Schluss eine allgemeine.
   */
  frage?: (name: Name) => string;
  merke: string;
}

export interface TextLektion extends TutorialLektion {
  art: 'text';
  punkte: string[];
}

export type Lektion = BrettLektion | TextLektion;

/** Was eine Seite auf dem Brett zeigt. */
export interface Seite extends TutorialSeite {
  zellen: Zelle[];
  /** Felder, die leuchten – auf sie kommt es an. */
  quelle: number[];
  /** Nur gedachte Hunde, mit Nummer bei einer Annahme. */
  gedacht: { feld: number; nr: string | null }[];
  /** Felder, die auf dieser Seite neu ein ✕ oder einen Hund bekommen. */
  neu: number[];
}

export const LEKTIONEN: Lektion[] = [
  {
    art: 'brett',
    id: 'sperren',
    titel: '{Tiere} sperren',
    kurz: 'Was {ein|eine} {Tier} ausschließt – und wo nur noch ein Platz bleibt.',
    ab: 'leicht',
    brett: ['ABBBB', 'BBBCC', 'BBBCC', 'DDBCC', 'DEEEE'],
    vorlauf: 1,
    schritte: null,
    erwartet: 'einzeln',
    zeigeSperre: true,
    einleitung: () =>
      'In jede Zeile, jede Spalte und jeden Bereich gehört genau {ein|eine} {Tier}, und {Tiere} berühren ' +
      'sich nicht – auch nicht über Eck. {Jeder|Jede} {Tier} sperrt also {seine|ihre} Zeile, {seine|ihre} Spalte, ' +
      '{seinen|ihren} Bereich und die acht Felder rundherum. Oben links sitzt schon {einer|eine}; die ' +
      'leuchtenden Felder sind für alle anderen tabu. Im Spiel bekommen sie von selbst ein ' +
      'blasses ✕.',
    frage: (name) =>
      `Schau dir den Bereich ${name(3)} unten links an. Wie viele seiner Felder sind noch frei?`,
    merke:
      'Nach {jedem neuen|jeder neuen} {Tier} lohnt ein Blick übers Brett: Hat eine Zeile, eine Spalte oder ein ' +
      'Bereich nur noch ein freies Feld, sitzt {der|die} {Tier} dort. {Ein|Eine} {Tier} zieht so oft ' +
      '{den nächsten|die nächste} nach sich – hier ging das bis zum Schluss.',
  },
  {
    art: 'brett',
    id: 'bereich-in-zeile',
    titel: 'Bereich in einer Zeile',
    kurz: 'Kleine Bereiche zuerst: Sie bestimmen ganze Zeilen und Spalten.',
    ab: 'leicht',
    brett: ['AABBB', 'CCBBB', 'CCDBB', 'DDDDE', 'DDEEE'],
    vorlauf: 0,
    schritte: 1,
    erwartet: 'liegtIn',
    einleitung: () =>
      'Fang bei den kleinsten Bereichen an – sie haben die wenigsten Möglichkeiten. Liegt ein ' +
      'Bereich ganz in einer Zeile, muss {sein|seine} {Tier} in dieser Zeile sitzen. Und weil jede Zeile ' +
      'nur {einen|eine} {Tier} hat, ist {er dort der|sie dort die} einzige.',
    frage: (name) =>
      `Der Bereich ${name(0)} oben links hat nur zwei Felder, und beide liegen in Zeile 1. ` +
      'Welche Felder der Zeile scheiden damit aus?',
    merke:
      'Liegt ein Bereich ganz in einer Zeile oder Spalte, bekommt der Rest dieser Zeile oder ' +
      'Spalte ein ✕. Dabei zählen nur die freien Felder: Ein Bereich, der nach ein paar ✕ nur ' +
      'noch in einer Zeile Platz hat, verhält sich genauso.',
  },
  {
    art: 'brett',
    id: 'fegt-leer',
    titel: 'Was alles zusperrt',
    kurz: 'Ein Feld, dessen {Tier} einen Bereich leer fegen würde, fällt weg.',
    ab: 'leicht',
    brett: ['AABBB', 'CCBBB', 'CCDBB', 'DDDDE', 'DDEEE'],
    vorlauf: 1,
    schritte: 1,
    erwartet: 'fegtLeer',
    einleitung: () =>
      'Wir bleiben beim Brett von eben. Frag dich bei einem Feld: Was würde {ein|eine} {Tier} hier ' +
      'sperren? Nimmt er einem anderen Bereich alle freien Felder weg, hätte der keinen Platz ' +
      'mehr für {seinen|seine} {Tier} – also kann hier {keiner|keine} sitzen.',
    frage: (name) =>
      `${name(0)} hat noch zwei freie Felder nebeneinander. Welche Felder in Zeile 2 berühren ` +
      'beide auf einmal?',
    merke:
      'Schau dir die Felder rund um kleine Bereiche an: Was alle ihre freien Felder berührt, ' +
      'bekommt ein ✕. Zwei Felder nebeneinander streichen so die beiden Felder direkt darüber ' +
      'und darunter. Das gilt genauso für eine Zeile oder Spalte mit wenigen freien Feldern.',
  },
  {
    art: 'brett',
    id: 'zeile-in-bereich',
    titel: 'Zeile in einem Bereich',
    kurz: 'Andersherum: Gehört eine ganze Zeile einem Bereich, gehört ihm deren {Tier}.',
    ab: 'leicht',
    brett: ['AAABC', 'ADBBC', 'DDDEC', 'DDEEE', 'EEEEE'],
    vorlauf: 1,
    schritte: 1,
    erwartet: 'liegtIn',
    einleitung: (name) =>
      'Der Kniff mit dem Bereich in einer Zeile geht auch andersherum. Liegen alle freien Felder ' +
      'einer Zeile in einem einzigen Bereich, sitzt {der|die} {Tier} dieser Zeile in diesem Bereich – ' +
      `und der Bereich hat keinen Platz für {einen zweiten|eine zweite}. Die ✕ rechts stehen schon: ${name(2)} ` +
      'liegt ganz in Spalte 5.',
    frage: () =>
      'Schau auf Zeile 5 ganz unten. Zu welchem Bereich gehören ihre Felder – und was folgt ' +
      'daraus für den Rest dieses Bereichs?',
    merke:
      'Prüf Zeilen und Spalten genauso wie Bereiche: Wo liegen ihre freien Felder? Stecken sie ' +
      'alle in einem Bereich, bekommt der übrige Bereich ein ✕.',
  },
  {
    art: 'brett',
    id: 'abzaehlen',
    titel: 'Zwei Bereiche, zwei Zeilen',
    kurz: 'Abzählen: Teilen sich zwei Bereiche zwei Zeilen, gehören die Zeilen ihnen.',
    ab: 'mittel',
    brett: ['AAABB', 'AAABB', 'AACCC', 'DDCEE', 'DCCEE'],
    vorlauf: 3,
    schritte: 1,
    erwartet: 'liegtIn',
    einleitung: () =>
      'Manchmal hilft ein Bereich allein nicht weiter, zwei zusammen aber schon. Die ✕ auf dem ' +
      'Brett kommen aus dem Kniff „Was alles zusperrt“ – sie sind schon eingetragen.',
    frage: (name) =>
      `${name(3)} und ${name(4)} unten haben nur noch freie Felder in den Zeilen 4 und 5. Zwei ` +
      'Bereiche, zwei Zeilen – wem gehören dann die beiden {Tiere} dieser Zeilen?',
    merke:
      'Zähl ab: Passen die freien Felder von zwei Bereichen zusammen in zwei Zeilen (oder ' +
      'Spalten), brauchen sie beide {Tiere} dieser Zeilen. Für alle anderen ist dort kein Platz. ' +
      'Das klappt auch mit drei Bereichen in drei Zeilen – und mit Zeilen, die sich zwei ' +
      'Bereiche teilen.',
  },
  {
    art: 'brett',
    id: 'annahme',
    titel: 'Was wäre, wenn …',
    kurz: 'Eine Annahme zu Ende denken – führt sie in die Sackgasse, fällt das Feld weg.',
    ab: 'schwer',
    brett: [
      'AABBBBCCC',
      'ABBBCBBCC',
      'ADDDCCCCC',
      'AEEDEECCC',
      'AEEEEECFC',
      'AAAEAFFFC',
      'GAAAAAAFC',
      'GAGGHHIII',
      'GGGGGHHHH',
    ],
    vorlauf: 6,
    schritte: 1,
    erwartet: 'annahme',
    einleitung: () =>
      'Auf Schwer reichen die Kniffe bis hierhin nicht immer. Dann hilft eine Probe im Kopf: ' +
      'Setz gedanklich {einen|eine} {Tier} und schau, was {er|sie} erzwingt. Bleibt danach für eine Zeile, ' +
      'eine Spalte oder einen Bereich kein Platz mehr, war die Annahme falsch. Die ✕ der ' +
      'einfachen Kniffe sind hier schon eingetragen.',
    frage: () =>
      'Probier es mit {dem|der} blassen {Tier} ①: Säße dort wirklich {einer|eine} – welche Felder wären dann ' +
      'gesperrt, und wo bliebe nur noch ein Platz?',
    merke:
      'Nimm für eine Annahme ein Feld, das viel sperrt, etwa eines neben einem kleinen Bereich. ' +
      'Als Gedankenstütze kannst du {Tiere} per Doppeltipp vormerken – das kostet nichts, und ' +
      '„Abbrechen“ räumt sie wieder weg. Was sie sperren würden, musst du selbst sehen.',
  },
  {
    art: 'brett',
    id: 'uebung',
    titel: 'Ein ganzes Rätsel',
    kurz: 'Alle Kniffe zusammen, Schluss für Schluss bis {zum|zur} letzten {Tier}.',
    ab: null,
    brett: ['AABBC', 'DDBBC', 'DDDEC', 'DDDEC', 'DDDEE'],
    vorlauf: 0,
    schritte: null,
    erwartet: 'liegtIn',
    einleitung: () =>
      'Zum Schluss ein ganzes Rätsel. Such jeden Schluss erst selbst, bevor du weitertippst – ' +
      'die leuchtenden Felder verraten, wo du hinschauen musst.',
    merke:
      'Geschafft! So läuft jedes Rätsel: erst die kleinen Bereiche, dann nach jedem Schluss ' +
      'wieder von vorn schauen, ob irgendwo nur noch ein Feld frei ist.',
  },
  {
    art: 'text',
    id: 'vorgehen',
    titel: 'So gehst du vor',
    kurz: 'Eine Reihenfolge, die fast immer weiterhilft.',
    ab: null,
    punkte: [
      'Fang bei den kleinsten Bereichen an und bei denen am Rand – sie haben die wenigsten ' +
        'Möglichkeiten.',
      'Such Bereiche, die ganz in einer Zeile oder Spalte liegen, und Zeilen oder Spalten, die ' +
        'ganz in einem Bereich liegen.',
      'Schau rund um kleine Bereiche: Was alle ihre freien Felder berührt, bekommt ein ✕.',
      'Setz ✕ großzügig – Wischen geht schneller als Tippen. Jedes ✕ macht den nächsten Schluss ' +
        'leichter sichtbar.',
      'Nach {jedem neuen|jeder neuen} {Tier} und jedem neuen ✕: Hat irgendwo nur noch ein Feld Platz?',
      'Hängst du fest, zähl ab: Welche zwei oder drei Bereiche teilen sich dieselben Zeilen oder ' +
        'Spalten?',
      'Erst ganz zum Schluss eine Annahme durchdenken. Raten kostet Leckerlis, Denken nicht.',
      'Ein Tipp 💡 erklärt den nächsten Schluss genauso wie hier – kostet aber ein Leckerli.',
    ],
  },
];

/** Die Lektionen, in allen Texten mit dem gewählten Tier. */
export function lektionenMit(tier: Tier): Lektion[] {
  const t = (text: string) => mitTier(text, tier);
  return LEKTIONEN.map((lektion) => {
    const kopf = { titel: t(lektion.titel), kurz: t(lektion.kurz) };
    if (lektion.art === 'text') return { ...lektion, ...kopf, punkte: lektion.punkte.map(t) };
    const { einleitung, frage } = lektion;
    return {
      ...lektion,
      ...kopf,
      einleitung: (name) => t(einleitung(name)),
      frage: frage && ((name) => t(frage(name))),
      merke: t(lektion.merke),
    };
  });
}

/** Macht aus den Buchstaben ein Rätsel; die Lösung rechnet der Solver aus. */
export function lektionsRaetsel(lektion: BrettLektion): Raetsel {
  const n = lektion.brett.length;
  const bereiche = lektion.brett.join('').split('').map((b) => b.charCodeAt(0) - 65);
  const geloest = loese(n, bereiche);
  if (geloest.art !== 'geloest') throw new Error(`Tutorial „${lektion.id}“: Brett nicht lösbar`);
  const loesung = Array.from({ length: n }, (_, r) => {
    const feld = geloest.hunde.find((f) => Math.floor(f / n) === r);
    return (feld ?? 0) % n;
  });
  return { id: 0, n, schwierigkeit: lektion.ab ?? 'leicht', bereiche, loesung };
}

const ALLGEMEINE_FRAGE =
  'Findest du den nächsten Schluss? Die leuchtenden Felder zeigen, wo du hinschauen musst.';

/**
 * Die Seiten einer Lektion: Einleitung, dann je Schluss eine Frage (sofern es
 * eine gibt) und die Auflösung. Die letzte Seite trägt das „Merke“.
 */
export function lektionsSeiten(lektion: BrettLektion, name: Name, tier: Tier): Seite[] {
  const raetsel = lektionsRaetsel(lektion);
  const { n, bereiche } = raetsel;
  const fertig = (zellen: Zelle[]) => zellen.filter((z) => z === HUND).length === n;

  let zellen: Zelle[] = Array<Zelle>(n * n).fill(LEER);
  for (let i = 0; i < lektion.vorlauf && !fertig(zellen); i++) {
    zellen = hinweisAnwenden(zellen, naechsterHinweis(raetsel, zellen));
  }

  const sperre = lektion.zeigeSperre
    ? [...new Set(zellen.flatMap((z, feld) => (z === HUND ? gesperrtDurch(feld, n, bereiche) : [])))]
    : [];
  const seiten: Seite[] = [
    {
      zellen,
      quelle: sperre,
      gedacht: [],
      neu: [],
      art: 'einleitung',
      text: lektion.einleitung(name),
    },
  ];

  const anzahl = lektion.schritte ?? n * n;
  for (let i = 0; i < anzahl && !fertig(zellen); i++) {
    const hinweis = naechsterHinweis(raetsel, zellen);
    const gedacht = gedachtVon(hinweis);
    // Die Frage zeigt nur, wo es losgeht: bei einer Annahme den ersten
    // gedachten Hund, sonst die Felder, aus denen der Schluss folgt. Die Kette
    // und die leere Einheit wären schon die Antwort.
    const frage = lektion.frage ? (i === 0 ? lektion.frage(name) : null) : ALLGEMEINE_FRAGE;
    if (frage) {
      seiten.push({
        zellen,
        quelle: hinweis.art === 'annahme' ? [] : quelleOhne(hinweis, gedacht),
        gedacht: hinweis.art === 'annahme' ? gedacht.slice(0, 1) : [],
        neu: [],
        art: 'frage',
        text: frage,
      });
    }
    zellen = hinweisAnwenden(zellen, hinweis);
    seiten.push({
      zellen,
      quelle: quelleOhne(hinweis, gedacht),
      gedacht,
      neu: hinweisZiele(hinweis),
      art: 'schluss',
      text: hinweisText(hinweis, n, name, tier),
    });
  }

  seiten[seiten.length - 1].merke = lektion.merke;
  return seiten;
}

function gedachtVon(hinweis: Hinweis): Seite['gedacht'] {
  const nummeriert = hinweis.art === 'annahme';
  return gedachteHunde(hinweis).map((feld, i) => ({ feld, nr: nummeriert ? GEDACHT_NR[i] : null }));
}

/** Wie im Spiel: Wo ein gedachter Hund sitzt, leuchtet nichts – sonst sähe man ihn nicht. */
function quelleOhne(hinweis: Hinweis, gedacht: Seite['gedacht']): number[] {
  const belegt = new Set(gedacht.map((g) => g.feld));
  return hinweis.quelle.filter((feld) => !belegt.has(feld));
}

export function lektionsInhalt(
  lektion: Lektion,
  name: Name,
  tier: Tier,
): TutorialInhalt<Seite> {
  return lektion.art === 'text'
    ? { art: 'punkte', punkte: lektion.punkte }
    : { art: 'seiten', seiten: lektionsSeiten(lektion, name, tier) };
}

/** Der erste Schluss, den eine Lektion zeigt – für das Prüfskript. */
export function ersterSchluss(lektion: BrettLektion): Hinweis {
  const raetsel = lektionsRaetsel(lektion);
  let zellen: Zelle[] = Array<Zelle>(raetsel.n * raetsel.n).fill(LEER);
  for (let i = 0; i < lektion.vorlauf; i++) {
    zellen = hinweisAnwenden(zellen, naechsterHinweis(raetsel, zellen));
  }
  return naechsterHinweis(raetsel, zellen);
}
