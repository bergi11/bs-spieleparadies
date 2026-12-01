/**
 * Prüft die erzeugten Rätsel von "Sudoku" gegen den Regelkern des Spiels.
 *
 *   npm run check:sudoku
 *
 * Der Erzeuger benutzt denselben Solver wie das Spiel. Was der Solver falsch
 * macht, würde der Erzeuger gutgläubig übernehmen – darum zählt hier
 * zusätzlich eine stumpfe Suche die Lösungen nach, ohne einen einzigen Kniff.
 */
import {
  FELDER,
  LEBEN,
  PARTNER,
  PUNKTE,
  aufgeben,
  aufgedeckt,
  bit,
  fertigeZiffern,
  brett,
  hinweisText,
  hinweisZiele,
  lernSchritt,
  lernwegFertig,
  loese,
  loesungVon,
  loesungswegWaehlen,
  naechsterHinweis,
  neuePartie,
  notizUmschalten,
  partieLaden,
  punkte,
  status,
  tippKaufen,
  vorgabeVon,
  zaehleLoesungen,
  zifferSetzen,
  type Daten,
  type Partie,
  type Raetsel,
} from '../src/games/sudoku/logic.ts';
import {
  LEKTIONEN,
  ersterSchluss,
  lektionsRaetsel,
  lektionsSeiten,
} from '../src/games/sudoku/kniffe.ts';
import raetselJson from '../src/games/sudoku/raetsel.json' with { type: 'json' };

const DATEN = raetselJson as Daten;

let fehler = 0;

function pruefe(name: string, ist: unknown, soll: unknown) {
  const gleich = JSON.stringify(ist) === JSON.stringify(soll);
  if (!gleich) fehler++;
  console.log(
    `${gleich ? '  ok  ' : 'FEHLER'}  ${name}` +
      `${gleich ? '' : `  ist=${JSON.stringify(ist)} soll=${JSON.stringify(soll)}`}`,
  );
}

const ids = (liste: Raetsel[]) => liste.map((r) => r.id);
const STUFEN = ['leicht', 'mittel', 'schwer'] as const;

// ---------------------------------------------------------------- Aufbau

pruefe(
  'Die Nummern laufen lückenlos ab 1',
  ids(DATEN.raetsel).sort((a, b) => a - b),
  DATEN.raetsel.map((_, i) => 1 + i),
);

pruefe(
  'Je Schwierigkeit steigen die Nummern',
  STUFEN.filter((s) => {
    const liste = ids(DATEN.raetsel.filter((r) => r.schwierigkeit === s));
    return liste.some((id, i) => i > 0 && id <= liste[i - 1]);
  }),
  [],
);

pruefe(
  'Jede Schwierigkeit hat Rätsel',
  STUFEN.map((s) => DATEN.raetsel.some((r) => r.schwierigkeit === s)),
  [true, true, true],
);

pruefe(
  'Vorgabe und Lösung sind 81 Ziffern lang',
  ids(
    DATEN.raetsel.filter(
      (r) => !/^[0-9]{81}$/.test(r.vorgabe) || !/^[1-9]{81}$/.test(r.loesung),
    ),
  ),
  [],
);

pruefe(
  'Kein Rätsel kommt doppelt vor',
  new Set(DATEN.raetsel.map((r) => r.vorgabe)).size,
  DATEN.raetsel.length,
);

// ---------------------------------------------------------------- Lösung

pruefe(
  'Die Lösung hält alle Regeln ein',
  ids(
    DATEN.raetsel.filter((r) => {
      const l = loesungVon(r);
      return l.some((z, feld) => PARTNER[feld].some((p) => l[p] === z));
    }),
  ),
  [],
);

pruefe(
  'Die Vorgabe passt zur Lösung',
  ids(DATEN.raetsel.filter((r) => vorgabeVon(r).some((z, f) => z && z !== loesungVon(r)[f]))),
  [],
);

pruefe(
  'Die stumpfe Suche findet genau eine Lösung',
  ids(DATEN.raetsel.filter((r) => zaehleLoesungen(vorgabeVon(r), 2) !== 1)),
  [],
);

const STUFE_ZU = { leicht: [1, 1], mittel: [2, 2], schwer: [3, 4] } as const;
const nichtLoesbar: number[] = [];
const andereLoesung: number[] = [];
const falscheStufe: number[] = [];
const jeStufe: Record<number, number> = {};

for (const r of DATEN.raetsel) {
  const ergebnis = loese(vorgabeVon(r));
  if (ergebnis.art !== 'geloest') {
    nichtLoesbar.push(r.id);
    continue;
  }
  if (ergebnis.werte.join('') !== r.loesung) andereLoesung.push(r.id);
  const [von, bis] = STUFE_ZU[r.schwierigkeit];
  if (ergebnis.stufe < von || ergebnis.stufe > bis) falscheStufe.push(r.id);
  if (r.schwierigkeit === 'schwer') jeStufe[ergebnis.stufe] = (jeStufe[ergebnis.stufe] ?? 0) + 1;
}

pruefe('Jedes Rätsel geht ohne Raten auf', nichtLoesbar, []);
pruefe('Es kommt die mitgelieferte Lösung heraus', andereLoesung, []);
pruefe('Die Schwierigkeit passt zum schwersten nötigen Kniff', falscheStufe, []);
console.log(`        (Schwer nach Stufe: ${JSON.stringify(jeStufe)})`);

pruefe(
  'Kein Rätsel geht mit leichteren Kniffen auf',
  ids(
    DATEN.raetsel.filter((r) => {
      const unter = STUFE_ZU[r.schwierigkeit][0] - 1;
      return unter >= 1 && loese(vorgabeVon(r), unter as 1 | 2 | 3).art === 'geloest';
    }),
  ),
  [],
);

// Ein leeres Gitter hat unzählige Lösungen. Der Solver muss "offen" melden.
pruefe('Der Solver rät nicht', loese(Array<number>(FELDER).fill(0)).art, 'offen');
pruefe('Die stumpfe Suche sieht mehrere Lösungen', zaehleLoesungen(Array<number>(FELDER).fill(0), 3), 3);

// ------------------------------------------------------- Spielen

const r = DATEN.raetsel[0];
const vorgabe = vorgabeVon(r);
const loesung = loesungVon(r);
const leer = vorgabe.findIndex((z) => !z);
const richtig = loesung[leer];
const falsch = richtig === 9 ? 1 : richtig + 1;

{
  const p = neuePartie();
  const gut = zifferSetzen(r, p, leer, richtig);
  pruefe('Richtige Ziffer wird eingetragen', [gut.ergebnis, gut.partie.ziffern[leer]], ['gesetzt', richtig]);
  pruefe('… und kostet kein Leben', gut.partie.leben, LEBEN);

  const schlecht = zifferSetzen(r, p, leer, falsch);
  pruefe(
    'Falsche Ziffer wird nicht eingetragen und kostet ein Leben',
    [schlecht.ergebnis, schlecht.partie.ziffern[leer], schlecht.partie.leben],
    ['fehler', 0, LEBEN - 1],
  );
  pruefe('… und gilt danach im Feld als gestrichen', (schlecht.partie.gestrichen[leer] & bit(falsch)) > 0, true);
  pruefe('Das Rad blendet am Anfang nichts ab', fertigeZiffern(r, schlecht.partie), 0);

  const vorgabeFeld = vorgabe.findIndex(Boolean);
  pruefe('Auf Vorgaben lässt sich nichts setzen', zifferSetzen(r, p, vorgabeFeld, 1).ergebnis, 'nichts');

  // Ohne Leben darf man weiter, aber der nächste Fehler beendet das Rätsel.
  const ohne: Partie = { ...p, leben: 0 };
  const letzter = zifferSetzen(r, ohne, leer, falsch);
  pruefe('Fehler ohne Leben beendet das Rätsel', status(r, letzter.partie), 'verloren');
  pruefe('… ohne Punkte', punkte(r, letzter.partie), 0);
}

{
  // Eine richtige Ziffer räumt sich aus den Notizen ringsum.
  let p = neuePartie();
  const partner = PARTNER[leer].find((f) => !vorgabe[f])!;
  p = notizUmschalten(r, p, partner, richtig);
  p = notizUmschalten(r, p, leer, richtig);
  pruefe('Notiz wird gesetzt', (p.notizen[partner] & bit(richtig)) > 0, true);
  p = zifferSetzen(r, p, leer, richtig).partie;
  pruefe('Eingetragene Ziffer räumt Notizen ringsum', [p.notizen[partner] & bit(richtig), p.notizen[leer]], [0, 0]);
}

{
  // Ganz ausgefüllt ist gewonnen, mit voller Punktzahl.
  const p: Partie = { ...neuePartie(), ziffern: vorgabe.map((v, f) => (v ? 0 : loesung[f])) };
  pruefe('Volles Brett ist gewonnen', status(r, p), 'gewonnen');
  pruefe('… und jede Ziffer ist fertig', fertigeZiffern(r, p), 0x1ff);
  const ohneEine: Partie = { ...p, ziffern: p.ziffern.map((z, f) => (f === leer ? 0 : z)) };
  pruefe(
    'Fehlt eine Ziffer, ist nur sie nicht fertig',
    fertigeZiffern(r, ohneEine),
    0x1ff & ~bit(richtig),
  );
  pruefe('… mit voller Punktzahl', punkte(r, p), PUNKTE[r.schwierigkeit]);
  pruefe('… und je verlorenem Leben ein Viertel weniger', punkte(r, { ...p, leben: 1 }), PUNKTE[r.schwierigkeit] / 2);
}

{
  // Laden: kaputte und falsche Werte fallen weg, Lösungsziffern bleiben.
  const roh = {
    ziffern: vorgabe.map((v, f) => (f === leer ? falsch : v ? 5 : 0)),
    notizen: 'kaputt',
    gestrichen: Array(FELDER).fill(bit(richtig)),
    leben: 7,
  };
  const p = partieLaden(r, roh);
  pruefe('Laden verwirft falsche Ziffern und Ziffern auf Vorgaben', p.ziffern.every((z) => z === 0), true);
  pruefe('Laden streicht nie die Lösungsziffer', p.gestrichen[leer] & bit(richtig), 0);
  pruefe('Laden begrenzt die Leben', p.leben, LEBEN);
  pruefe('Unbrauchbarer Stand fängt neu an', partieLaden(r, { ziffern: [1, 2] }), neuePartie());
}

// ------------------------------------------------------- Tipps und Lernweg

{
  // Ein falsche Notiz kommt zuerst zur Sprache.
  let p = neuePartie();
  p = notizUmschalten(r, p, leer, falsch);
  const h = naechsterHinweis(r, p);
  pruefe('Fehlt die Lösung in den Notizen, kommt das zuerst', [h.art, hinweisZiele(h)], ['falscheNotiz', [leer]]);
}

/**
 * Spielt jedes Rätsel nur mit Tipps durch – mit beliebig vielen Leben – und
 * prüft dabei, dass jeder Tipp stimmt und keiner den Notnagel braucht.
 */
let verraten = 0;
let falscherTipp = 0;
let ohneText = 0;
let zuLang = 0;
for (const raetsel of DATEN.raetsel) {
  const l = loesungVon(raetsel);
  let p: Partie = neuePartie();
  for (let runde = 0; runde < 400 && status(raetsel, p) === 'laeuft'; runde++) {
    const gekauft = tippKaufen(raetsel, { ...p, leben: LEBEN });
    if (!gekauft) break;
    const h = gekauft.hinweis;
    if (h.art === 'verraten') verraten++;
    if (!hinweisText(h)) ohneText++;
    p = gekauft.partie;
    if (p.gestrichen.some((m, f) => m & bit(l[f]))) falscherTipp++;
    if (p.ziffern.some((z, f) => z && z !== l[f])) falscherTipp++;
  }
  if (status(raetsel, p) !== 'gewonnen') zuLang++;
}
pruefe('Nur mit Tipps geht jedes Rätsel auf', zuLang, 0);
pruefe('Kein Tipp streicht oder setzt etwas Falsches', falscherTipp, 0);
pruefe('Kein Tipp braucht den Notnagel', verraten, 0);
pruefe('Jeder Tipp hat einen Text', ohneText, 0);

{
  const p = neuePartie();
  const gekauft = tippKaufen(r, p)!;
  pruefe('Ein Tipp kostet ein Leben', [gekauft.partie.leben, gekauft.partie.tipps], [LEBEN - 1, 1]);
  pruefe('Ohne Leben gibt es keinen Tipp', tippKaufen(r, { ...p, leben: 0 }), null);

  const auf = aufgeben(r, p);
  pruefe('Aufgeben beendet das Rätsel', status(r, auf), 'aufgegeben');
  pruefe('Vor der Wahl wird nichts aufgedeckt', aufgedeckt(r, auf), []);
  const alles = loesungswegWaehlen(auf, 'alles');
  pruefe(
    '"Alles aufdecken" deckt jedes leere Feld auf',
    aufgedeckt(r, alles).length,
    vorgabe.filter((z) => !z).length,
  );

  let lern = loesungswegWaehlen(auf, 'schritte');
  let schritte = 0;
  for (; schritte < 400; schritte++) {
    const s = lernSchritt(r, lern);
    if (!s) break;
    lern = s.partie;
  }
  pruefe('Der Lernweg füllt das Brett', lernwegFertig(r, lern), true);
  pruefe('… mit der richtigen Lösung', brett(r, lern).join(''), r.loesung);
  pruefe('… und das Rätsel bleibt aufgegeben', status(r, lern), 'aufgegeben');
  pruefe('Danach gibt es keinen Schritt mehr', lernSchritt(r, lern), null);
}

// ------------------------------------------------------- Tutorial

// Die Seiten kommen vom Solver; von Hand stehen nur Vorgaben und Texte. Hier
// wird geprüft, dass beides noch zusammenpasst: Jede Vorgabe ist ein echtes
// Rätsel, und jede Lektion zeigt den Kniff, von dem ihr Text spricht.
const STUFE_AB = { leicht: [1], mittel: [2], schwer: [3, 4] } as const;
pruefe(
  'Tutorial: Lektionen haben verschiedene IDs',
  new Set(LEKTIONEN.map((l) => l.id)).size,
  LEKTIONEN.length,
);
for (const lektion of LEKTIONEN) {
  if (lektion.art === 'text') {
    pruefe(`Tutorial „${lektion.id}“: hat Punkte`, lektion.punkte.length > 0, true);
    continue;
  }
  const vorgabe = [...lektion.vorgabe].map(Number);
  pruefe(
    `Tutorial „${lektion.id}“: Vorgabe hat 81 Ziffern`,
    lektion.vorgabe.length === FELDER && /^[0-9]+$/.test(lektion.vorgabe),
    true,
  );
  pruefe(`Tutorial „${lektion.id}“: genau eine Lösung`, zaehleLoesungen(vorgabe), 1);

  const erster = ersterSchluss(lektion);
  pruefe(`Tutorial „${lektion.id}“: zeigt den erwarteten Kniff`, erster.art, lektion.erwartet);
  if (lektion.versteckt !== undefined) {
    pruefe(
      `Tutorial „${lektion.id}“: Gruppe ${lektion.versteckt ? 'versteckt' : 'nackt'}`,
      erster.art === 'gruppe' && erster.versteckt,
      lektion.versteckt,
    );
  }
  if (lektion.ab) {
    pruefe(
      `Tutorial „${lektion.id}“: Kniff passt zu „${lektion.ab}“`,
      (STUFE_AB[lektion.ab] as readonly number[]).includes(erster.stufe),
      true,
    );
  }

  const r = lektionsRaetsel(lektion);
  const loesung = loesungVon(r);
  const seiten = lektionsSeiten(lektion);
  pruefe(
    `Tutorial „${lektion.id}“: Ziffern richtig, nichts Richtiges gestrichen`,
    seiten.every(
      (seite) =>
        seite.werte.every((w, feld) => !w || w === loesung[feld]) &&
        seite.weg.every((m, feld) => !(m & bit(loesung[feld]))),
    ),
    true,
  );
  pruefe(
    `Tutorial „${lektion.id}“: Einleitung, Frage, Schluss, Merke am Ende`,
    seiten[0].art === 'einleitung' &&
      seiten[1]?.art === 'frage' &&
      seiten.some((seite) => seite.art === 'schluss') &&
      !!seiten[seiten.length - 1].merke,
    true,
  );
}

if (fehler) {
  console.error(`\n${fehler} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log(`\nAlles in Ordnung – ${DATEN.raetsel.length} Rätsel geprüft.`);
