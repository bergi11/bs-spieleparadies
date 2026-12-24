/**
 * Prüft die erzeugten Rätsel von "Waudoku" gegen den Regelkern des Spiels.
 *
 *   npm run check:waudoku
 *
 * Der Erzeuger benutzt denselben Solver wie das Spiel. Was der Solver falsch
 * macht, würde der Erzeuger also gutgläubig übernehmen – darum zählt hier
 * zusätzlich eine stumpfe Suche die Lösungen nach, ohne einen einzigen Kniff.
 * Erst wenn beide auf genau die mitgelieferte Lösung kommen, gilt ein Rätsel.
 */
import {
  HUND,
  KREUZ,
  LEBEN,
  PUNKTE,
  aufgeben,
  aufgedeckt,
  lernSchritt,
  lernwegFertig,
  loesungswegWaehlen,
  bereicheZusammenhaengend,
  blockiert,
  hinweisText,
  hinweisZiele,
  hundTippen,
  kreuzTippen,
  loese,
  loesungsFelder,
  nachbarn,
  naechsterHinweis,
  neuePartie,
  partieLaden,
  punkte,
  status,
  tippKaufen,
  zaehleLoesungen,
  type Zelle,
  type Daten,
  type Partie,
  type Raetsel,
} from '../src/games/waudoku/logic.ts';
import {
  LEKTIONEN,
  ersterSchluss,
  lektionenMit,
  lektionsRaetsel,
  lektionsSeiten,
} from '../src/games/waudoku/kniffe.ts';
import { HUND_TIER, TIERE, mitTier, tierVon } from '../src/games/waudoku/tiere.ts';
import raetselJson from '../src/games/waudoku/raetsel.json' with { type: 'json' };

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

// ---------------------------------------------------------------- Aufbau

// Neue Auflagen hängen sich hinten an jede Schwierigkeit an. In der Datei
// stehen die Nummern darum nicht durchgehend, zusammen aber ohne Lücke.
pruefe(
  'Die Nummern laufen lückenlos ab 101',
  ids(DATEN.raetsel).sort((a, b) => a - b),
  DATEN.raetsel.map((_, i) => 101 + i),
);

// Die Stelle in der Liste ist die Rätselnummer, die das Spiel anzeigt. Steigen
// die IDs je Schwierigkeit, kann eine neue Auflage kein altes Rätsel verschieben.
pruefe(
  'Je Schwierigkeit steigen die Nummern',
  (['leicht', 'mittel', 'schwer'] as const).filter((s) => {
    const liste = ids(DATEN.raetsel.filter((r) => r.schwierigkeit === s));
    return liste.some((id, i) => i > 0 && id <= liste[i - 1]);
  }),
  [],
);

// Die Nummern 1 bis 90 gehörten der ersten Auflage und stehen womöglich noch
// in Spielständen – sie dürfen nie wieder ein anderes Gitter bezeichnen.
pruefe('Keine Nummer der ersten Auflage', ids(DATEN.raetsel.filter((r) => r.id <= 90)), []);

pruefe(
  'Kein Bereich besteht aus nur einem Feld',
  ids(
    DATEN.raetsel.filter((r) =>
      Array.from({ length: r.n }, (_, b) => r.bereiche.filter((x) => x === b).length).some(
        (groesse) => groesse < 2,
      ),
    ),
  ),
  [],
);

pruefe(
  'Alle Rätsel haben passende Feldzahlen',
  ids(
    DATEN.raetsel.filter(
      (r) => r.n < 5 || r.n > 10 || r.bereiche.length !== r.n * r.n || r.loesung.length !== r.n,
    ),
  ),
  [],
);

pruefe(
  'Jedes Rätsel hat genau n Bereiche',
  ids(
    DATEN.raetsel.filter((r) => {
      const benutzt = new Set(r.bereiche);
      return benutzt.size !== r.n || r.bereiche.some((b) => b < 0 || b >= r.n);
    }),
  ),
  [],
);

pruefe(
  'Jeder Bereich hängt in sich zusammen',
  ids(DATEN.raetsel.filter((r) => !bereicheZusammenhaengend(r.n, r.bereiche))),
  [],
);

const STUFEN = ['leicht', 'mittel', 'schwer'];
pruefe(
  'Die Schwierigkeiten stehen in aufsteigender Reihenfolge',
  DATEN.raetsel.every(
    (r, i) =>
      i === 0 || STUFEN.indexOf(r.schwierigkeit) >= STUFEN.indexOf(DATEN.raetsel[i - 1].schwierigkeit),
  ),
  true,
);

// ---------------------------------------------------------------- Lösung

function regelwidrig(r: Raetsel): boolean {
  const felder = loesungsFelder(r);
  if (new Set(r.loesung).size !== r.n) return true;
  if (r.loesung.some((c) => c < 0 || c >= r.n)) return true;
  if (new Set(felder.map((f) => r.bereiche[f])).size !== r.n) return true;
  const hunde = new Set(felder);
  return felder.some((f) => nachbarn(f, r.n).some((x) => hunde.has(x)));
}

pruefe(
  'Die Lösung hält alle Regeln ein',
  ids(DATEN.raetsel.filter(regelwidrig)),
  [],
);

pruefe(
  'Die stumpfe Suche findet genau eine Lösung',
  ids(DATEN.raetsel.filter((r) => zaehleLoesungen(r.n, r.bereiche, 2) !== 1)),
  [],
);

const nichtLoesbar: number[] = [];
const andereLoesung: number[] = [];
const falscheStufe: number[] = [];
const STUFE_ZU = { leicht: 2, mittel: 3, schwer: 4 } as const;

for (const r of DATEN.raetsel) {
  const ergebnis = loese(r.n, r.bereiche);
  if (ergebnis.art !== 'geloest') {
    nichtLoesbar.push(r.id);
    continue;
  }
  if (ergebnis.hunde.join(',') !== loesungsFelder(r).join(',')) andereLoesung.push(r.id);
  if (ergebnis.stufe !== STUFE_ZU[r.schwierigkeit]) falscheStufe.push(r.id);
}

pruefe('Jedes Rätsel geht ohne Raten auf', nichtLoesbar, []);
pruefe('Es kommt die mitgelieferte Lösung heraus', andereLoesung, []);
pruefe('Die Schwierigkeit passt zum schwersten nötigen Kniff', falscheStufe, []);

// Die Gegenrichtung: Ein Rätsel einer Stufe darf mit den Kniffen darunter
// nicht aufgehen – sonst wäre es falsch einsortiert.
pruefe(
  'Kein Rätsel geht mit leichteren Kniffen auf',
  ids(
    DATEN.raetsel.filter(
      (r) =>
        loese(r.n, r.bereiche, (STUFE_ZU[r.schwierigkeit] - 1) as 1 | 2 | 3).art === 'geloest',
    ),
  ),
  [],
);

// Ein Gitter mit zwei Lösungen: Zwei Bereiche teilen sich die Felder so, dass
// der Solver nichts festmachen kann. Er muss "offen" melden, nicht raten.
{
  const n = 4;
  // Zwei senkrechte Hälften links und rechts, je zwei Bereiche – beide
  // Spiegelungen der Lösung 1,3,0,2 / 2,0,3,1 passen hinein.
  const bereiche = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
  pruefe('Die stumpfe Suche sieht beide Lösungen', zaehleLoesungen(n, bereiche, 5), 2);
  pruefe('Der Solver rät bei zwei Lösungen nicht', loese(n, bereiche).art, 'offen');
}

// ------------------------------------------------------- Spielen

const probe = DATEN.raetsel[0];
const richtig = loesungsFelder(probe);
const falsch = Array.from({ length: probe.n * probe.n }, (_, f) => f).filter(
  (f) => !richtig.includes(f),
);

let partie: Partie = neuePartie(probe);
pruefe('Eine neue Partie hat volle Leben', partie.leben, LEBEN);
pruefe('Eine neue Partie läuft', status(probe, partie), 'laeuft');

let zug = hundTippen(probe, partie, falsch[0]);
pruefe('Ein falscher Hund kostet ein Leben', zug.partie.leben, LEBEN - 1);
pruefe('Ein falscher Hund hinterlässt ein ✕', zug.partie.zellen[falsch[0]], KREUZ);
pruefe('Ein falscher Hund meldet einen Fehler', zug.ergebnis, 'fehler');

zug = hundTippen(probe, zug.partie, richtig[0]);
pruefe('Ein richtiger Hund bleibt sitzen', zug.partie.zellen[richtig[0]], HUND);
pruefe('Ein richtiger Hund kostet nichts', zug.partie.leben, LEBEN - 1);

const gesperrt = blockiert(probe, zug.partie.zellen);
pruefe(
  'Rund um einen Hund ist alles gesperrt',
  nachbarn(richtig[0], probe.n).every((f) => gesperrt[f]),
  true,
);
pruefe('Andere Lösungsfelder bleiben frei', richtig.slice(1).some((f) => gesperrt[f]), false);

zug = hundTippen(probe, zug.partie, richtig[0]);
pruefe('Nochmal tippen nimmt den Hund weg', zug.ergebnis, 'entfernt');

zug = kreuzTippen(probe, zug.partie, falsch[1]);
pruefe('Ein ✕ lässt sich setzen', zug.partie.zellen[falsch[1]], KREUZ);
zug = kreuzTippen(probe, zug.partie, falsch[1]);
pruefe('… und wieder wegnehmen', zug.ergebnis, 'geleert');

partie = zug.partie;
for (const f of richtig) partie = hundTippen(probe, partie, f).partie;
pruefe('Alle Hunde gesetzt heißt gewonnen', status(probe, partie), 'gewonnen');
pruefe(
  'Nach dem Sieg passiert beim Tippen nichts mehr',
  hundTippen(probe, partie, falsch[2]).ergebnis,
  'nichts',
);

partie = neuePartie(probe);
for (let i = 0; i < LEBEN; i++) partie = hundTippen(probe, partie, falsch[i]).partie;
pruefe('Ohne Leckerli geht es noch weiter', status(probe, partie), 'laeuft');
partie = hundTippen(probe, partie, falsch[LEBEN]).partie;
pruefe('Der Fehler danach beendet das Rätsel', status(probe, partie), 'verloren');
pruefe('Verloren bringt keine Punkte', punkte(probe, partie), 0);
pruefe('Vor der Wahl wird nichts aufgedeckt', aufgedeckt(probe, partie), []);
pruefe(
  'Verloren und alles gewählt deckt alle Hunde auf',
  aufgedeckt(probe, loesungswegWaehlen(partie, 'alles')),
  richtig,
);

// ------------------------------------------------------- Punkte

partie = neuePartie(probe);
for (const f of richtig) partie = hundTippen(probe, partie, f).partie;
pruefe('Fehlerfrei gibt die volle Punktzahl', punkte(probe, partie), PUNKTE[probe.schwierigkeit]);

partie = hundTippen(probe, neuePartie(probe), falsch[0]).partie;
for (const f of richtig) partie = hundTippen(probe, partie, f).partie;
pruefe(
  'Ein Fehler kostet ein Viertel',
  punkte(probe, partie),
  (PUNKTE[probe.schwierigkeit] * 3) / 4,
);

const schwer = DATEN.raetsel.find((r) => r.schwierigkeit === 'schwer')!;
pruefe('Schwer ist mehr wert als leicht', PUNKTE.schwer > PUNKTE.mittel && PUNKTE.mittel > PUNKTE.leicht, true);

partie = hundTippen(probe, neuePartie(probe), richtig[0]).partie;
partie = aufgeben(probe, partie);
pruefe('Aufgeben beendet das Rätsel', status(probe, partie), 'aufgegeben');
pruefe('Aufgeben bringt keine Punkte', punkte(probe, partie), 0);
pruefe(
  'Aufgedeckt werden nur die fehlenden Hunde',
  aufgedeckt(probe, loesungswegWaehlen(partie, 'alles')),
  richtig.slice(1),
);

// Der Lernweg: Schritt für Schritt bis alle Hunde sitzen, ohne Kosten und
// ohne dass aus dem Aufgeben noch ein Sieg wird.
{
  pruefe('Ohne Wahl gibt es keinen Lernschritt', lernSchritt(probe, partie), null);
  let lern = loesungswegWaehlen(partie, 'schritte');
  let schritte = 0;
  for (let s = lernSchritt(probe, lern); s; s = lernSchritt(probe, lern)) {
    lern = s.partie;
    if (++schritte > 200) break;
  }
  pruefe('Der Lernweg führt bis zur Lösung', lernwegFertig(probe, lern), true);
  pruefe(
    'Am Ende des Lernwegs sitzen genau die Lösungshunde',
    lern.zellen.flatMap((z, f) => (z === HUND ? [f] : [])),
    richtig,
  );
  pruefe('Der Lernweg kostet keine Leckerlis', lern.leben, partie.leben);
  pruefe('Nach dem Lernweg bleibt es aufgegeben', [status(probe, lern), punkte(probe, lern)], [
    'aufgegeben',
    0,
  ]);
  pruefe('Im Lernweg wird nichts auf einmal aufgedeckt', aufgedeckt(probe, lern), []);
}

// ------------------------------------------------------- Tipps

partie = tippKaufen(probe, neuePartie(probe))!.partie;
pruefe('Ein Tipp kostet ein Leckerli', partie.leben, LEBEN - 1);
pruefe(
  'Ohne Leckerli gibt es keinen Tipp',
  tippKaufen(probe, { ...neuePartie(probe), leben: 0 }),
  null,
);

{
  const zellen: Zelle[] = neuePartie(probe).zellen;
  zellen[richtig[1]] = KREUZ;
  const h = naechsterHinweis(probe, zellen);
  pruefe('Ein ✕ auf einem Hundefeld wird zuerst gemeldet', [h.art, hinweisZiele(h)], [
    'falschesKreuz',
    [richtig[1]],
  ]);
}

{
  const zellen: Zelle[] = neuePartie(probe).zellen;
  zellen[richtig[0]] = HUND;
  const h = naechsterHinweis(probe, zellen);
  // Was ein Hund sperrt, zeigt das Brett selbst – dafür gibt es keinen Tipp.
  pruefe(
    'Ein Tipp streicht nie, was ein Hund schon sperrt',
    hinweisZiele(h).some((f) => blockiert(probe, zellen)[f]),
    false,
  );
  pruefe(
    'Gesperrte Felder stehen nicht im Spielstand, sie werden abgeleitet',
    hundTippen(probe, neuePartie(probe), richtig[0]).partie.zellen.filter((z) => z === KREUZ),
    [],
  );
}

/**
 * Tipp für Tipp vom leeren Brett bis zur Lösung: Jeder muss etwas bewegen,
 * darf nie ein Lösungsfeld streichen und muss ohne den Notnagel auskommen.
 * Leckerlis spielen hier keine Rolle – es geht um die Schlüsse selbst.
 */
const tippFehler: string[] = [];
const tippStufen = new Map<string, number>();
const name = (b: number) => `B${b + 1}`;

for (const r of DATEN.raetsel) {
  const loesung = new Set(loesungsFelder(r));
  const zellen: Zelle[] = neuePartie(r).zellen;
  for (let runde = 0; zellen.filter((z) => z === HUND).length < r.n; runde++) {
    if (runde > r.n * r.n) {
      tippFehler.push(`${r.id}: kein Ende`);
      break;
    }
    const h = naechsterHinweis(r, zellen);
    const text = hinweisText(h, r.n, name);
    tippStufen.set(h.art, (tippStufen.get(h.art) ?? 0) + 1);
    if (h.art === 'verraten' || h.art === 'falschesKreuz') {
      tippFehler.push(`${r.id}: ${h.art}`);
      break;
    }
    if (!text || text.includes('undefined')) tippFehler.push(`${r.id}: Text "${text}"`);
    const ziele = hinweisZiele(h);
    if (ziele.length === 0) tippFehler.push(`${r.id}: Tipp ohne Wirkung`);
    if (h.art === 'einzeln') {
      if (!loesung.has(h.hund)) tippFehler.push(`${r.id}: falscher Hund`);
      zellen[h.hund] = HUND;
    } else {
      if (ziele.some((f) => loesung.has(f))) tippFehler.push(`${r.id}: Lösungsfeld gestrichen`);
      if (ziele.some((f) => zellen[f] !== 0)) tippFehler.push(`${r.id}: schon belegtes Feld`);
      for (const f of ziele) zellen[f] = KREUZ;
    }
  }
}
pruefe('Tipps allein führen jedes Rätsel sauber zur Lösung', tippFehler.slice(0, 5), []);
console.log(
  '        Tipparten:',
  [...tippStufen.entries()].map(([art, anzahl]) => `${art} ${anzahl}`).join(', '),
);

// Ein paar Erklärungen zum Anschauen.
for (const r of [DATEN.raetsel[40], schwer]) {
  const zellen: Zelle[] = neuePartie(r).zellen;
  for (let i = 0; i < 200; i++) {
    const h = naechsterHinweis(r, zellen);
    if (h.art !== 'einzeln' && h.art !== 'verraten' && h.art !== 'falschesKreuz') {
      if (h.art === 'annahme' || h.stufe === 3) console.log('        »' + hinweisText(h, r.n, name) + '«');
      for (const f of h.weg) zellen[f] = KREUZ;
    } else if (h.art === 'einzeln') zellen[h.hund] = HUND;
    else break;
    if (zellen.filter((z) => z === HUND).length === r.n) break;
  }
}

// ------------------------------------------------------- Laden

pruefe('Kaputter Stand ergibt eine neue Partie', partieLaden(probe, { zellen: [1, 2] }), neuePartie(probe));
pruefe('Gar kein Stand ergibt eine neue Partie', partieLaden(probe, null), neuePartie(probe));

const geschummelt = neuePartie(probe);
geschummelt.zellen[falsch[0]] = HUND;
geschummelt.zellen[richtig[0]] = HUND;
const geladen = partieLaden(probe, { ...geschummelt, leben: 99 });
pruefe('Ein falscher Hund im Stand wird nicht übernommen', geladen.zellen[falsch[0]], 0);
pruefe('Ein richtiger Hund im Stand bleibt', geladen.zellen[richtig[0]], HUND);
pruefe('Leben werden auf das Erlaubte begrenzt', geladen.leben, LEBEN);

const alt = { zellen: neuePartie(probe).zellen, leben: 0, tipps: 0 };
pruefe('Ein alter Stand ohne Leckerli bleibt verloren', status(probe, partieLaden(probe, alt)), 'verloren');
pruefe(
  'Ein neuer Stand ohne Leckerli läuft weiter',
  status(probe, partieLaden(probe, { ...alt, ende: null })),
  'laeuft',
);
pruefe(
  'Ein alter verlorener Stand bleibt ganz aufgedeckt',
  partieLaden(probe, alt).loesungsweg,
  'alles',
);
pruefe(
  'Ein neuer verlorener Stand wartet auf die Wahl',
  partieLaden(probe, { ...alt, ende: 'verloren', loesungsweg: null }).loesungsweg,
  null,
);

// ------------------------------------------------------------------ Tutorial

// Die Seiten kommen vom Solver; von Hand stehen nur Bretter und Texte. Hier
// wird geprüft, dass beides noch zusammenpasst: Jedes Brett ist ein echtes
// Rätsel, und jede Lektion zeigt den Kniff, von dem ihr Text spricht.
console.log('\nTutorial');
const STUFE_AB = { leicht: [1, 2], mittel: [3], schwer: [4] } as const;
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
  const n = lektion.brett.length;
  pruefe(
    `Tutorial „${lektion.id}“: Brett ist ${n}×${n}`,
    lektion.brett.every((zeile) => zeile.length === n),
    true,
  );
  const raetsel = lektionsRaetsel(lektion);
  pruefe(
    `Tutorial „${lektion.id}“: ${n} zusammenhängende Bereiche`,
    new Set(raetsel.bereiche).size === n &&
      raetsel.bereiche.every((b) => b >= 0 && b < n) &&
      bereicheZusammenhaengend(n, raetsel.bereiche),
    true,
  );
  pruefe(`Tutorial „${lektion.id}“: genau eine Lösung`, zaehleLoesungen(n, raetsel.bereiche), 1);

  const erster = ersterSchluss(lektion);
  pruefe(`Tutorial „${lektion.id}“: zeigt den erwarteten Kniff`, erster.art, lektion.erwartet);
  if (lektion.ab) {
    pruefe(
      `Tutorial „${lektion.id}“: Kniff passt zu „${lektion.ab}“`,
      (STUFE_AB[lektion.ab] as readonly number[]).includes(erster.stufe),
      true,
    );
  }

  const seiten = lektionsSeiten(lektion, (b) => `B${b}`, HUND_TIER);
  const loesung = new Set(loesungsFelder(raetsel));
  pruefe(
    `Tutorial „${lektion.id}“: ✕ nur neben, Hunde nur auf der Lösung`,
    seiten.every((seite) =>
      seite.zellen.every((z, feld) => (z === KREUZ ? !loesung.has(feld) : z !== HUND || loesung.has(feld))),
    ),
    true,
  );
  pruefe(
    `Tutorial „${lektion.id}“: Einleitung, mindestens ein Schluss, Merke am Ende`,
    seiten[0].art === 'einleitung' &&
      seiten.some((seite) => seite.art === 'schluss') &&
      !!seiten[seiten.length - 1].merke,
    true,
  );
}

// ------------------------------------------------------------------ Tiere

pruefe('Ein Stand ohne Tier bekommt den Hund', tierVon(undefined).id, 'hund');
pruefe('Ein unbekanntes Tier im Stand wird zum Hund', tierVon('einhorn').id, 'hund');
const katze = tierVon('katze');
pruefe('Texte beugen nach dem Geschlecht', mitTier('{Ein|Eine} {Tier}, zwei {Tiere}', katze), 'Eine Katze, zwei Katzen');

// Kein Platzhalter darf stehen bleiben, und bei keinem anderen Tier darf noch
// von Hunden die Rede sein.
for (const tier of TIERE) {
  const texte: string[] = [];
  for (const lektion of lektionenMit(tier)) {
    texte.push(lektion.titel, lektion.kurz);
    if (lektion.art === 'text') texte.push(...lektion.punkte);
    else {
      for (const seite of lektionsSeiten(lektion, name, tier)) texte.push(seite.text, seite.merke ?? '');
    }
  }
  for (const r of DATEN.raetsel.filter((_, i) => i % 20 === 0)) {
    let partie = aufgeben(r, neuePartie(r));
    for (let s = lernSchritt(r, partie); s; s = lernSchritt(r, partie)) {
      texte.push(hinweisText(s.hinweis, r.n, name, tier));
      partie = s.partie;
    }
  }
  pruefe(
    `Tier „${tier.id}“: Texte sind vollständig (${texte.length})`,
    texte.filter((t) => /[{}|]/.test(t) || (tier.id !== 'hund' && /Hund/.test(t))).slice(0, 3),
    [],
  );
}

// ------------------------------------------------------------------ Fazit

const zaehlung = new Map<string, number>();
for (const r of DATEN.raetsel) {
  const schluessel = `${r.schwierigkeit} ${r.n}×${r.n}`;
  zaehlung.set(schluessel, (zaehlung.get(schluessel) ?? 0) + 1);
}
console.log(
  `\n${DATEN.raetsel.length} Rätsel geprüft: ` +
    [...zaehlung.entries()].map(([k, anzahl]) => `${anzahl}× ${k}`).join(', '),
);
console.log(fehler === 0 ? 'Alle Prüfungen bestanden.' : `${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
