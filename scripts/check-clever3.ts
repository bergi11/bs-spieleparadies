/**
 * Prüft den Regelkern von Clever hoch drei gegen die Beispiele aus der
 * Anleitung und spielt eine ganze Partie mit festem Zufall durch.
 *
 *   npm run check:clever3
 *
 * Bewusst ohne Testframework, wie `check-clever.ts`.
 */
import {
  aktionBenutzen,
  aktionFrei,
  beliebigBenutzen,
  beliebigFeld,
  beliebigWerte,
  blauErlaubt,
  blauWerte,
  boniBereinigen,
  braunFelder,
  eintragen,
  fuchsQuellen,
  gelbFelder,
  leeresBlatt,
  punkteBlau,
  punkteBraun,
  punkteGelb,
  punktePink,
  punkteTuerkis,
  verbuchen,
  werten,
  type Blatt,
  type Eintrag,
} from '../src/games/clever3/logic.ts';
import { AKTION_LAENGE, BRAUN_ZAHLEN, RUNDEN, RUNDEN_BONI, type Bonus } from '../src/games/clever3/sheet.ts';
import {
  BONUS_KONTEXT,
  kontextFuer,
  moeglicheZiele,
  naechsteRunde,
  neueRunde,
  passivWaehlbar,
  startePassiv,
  zieleImStand,
  type Rng,
  type Zugstand,
} from '../src/games/clever3/wuerfel.ts';
import { nachWahl, verzichten } from '../src/games/clever-shared/wuerfel.ts';

let fehler = 0;

function pruefe(name: string, ist: unknown, soll: unknown) {
  const gleich = JSON.stringify(ist) === JSON.stringify(soll);
  if (!gleich) fehler++;
  console.log(`${gleich ? '  ok  ' : 'FEHLER'}  ${name}${gleich ? '' : `  ist=${JSON.stringify(ist)} soll=${JSON.stringify(soll)}`}`);
}

/** Eintragen und alle Boni verbuchen – wie die Oberfläche es tut. */
function setze(blatt: Blatt, eintrag: Eintrag): { blatt: Blatt; offen: Bonus[] } {
  const e = eintragen(blatt, eintrag);
  return verbuchen(e.blatt, e.boni);
}

// ---------------------------------------------------------------- Wertung

{
  // Anleitung Gelb: 3 Kreuze in Reihe I (12), je 2 in II und III (6 + 6) = 24.
  const b = leeresBlatt();
  b.gelb[0] = [false, true, false, true, false, true];
  b.gelb[1] = [false, false, true, true, false, false];
  b.gelb[2] = [true, false, false, true, false, false];
  pruefe('Gelb: Beispiel aus der Anleitung', punkteGelb(b), 24);
}

{
  // Anleitung Türkis: 5 Kreuze in der obersten Reihe geben 15.
  const b = leeresBlatt();
  b.tuerkis[0] = [true, true, true, true, true, false];
  pruefe('Türkis: Beispiel aus der Anleitung', punkteTuerkis(b), 15);
}

{
  // Anleitung Blau: links 6, 7, 6 (äußerstes Feld 9 Punkte), rechts 8, 9, 10,
  // 11 (13 Punkte), dazu je 4 für die 10 und die 11 = 30.
  const b = leeresBlatt();
  b.blauLinks = [6, 7, 6, null, null, null];
  b.blauRechts = [8, 9, 10, 11, null, null];
  pruefe('Blau: Beispiel aus der Anleitung', punkteBlau(b), 30);
}

{
  const b = leeresBlatt();
  b.braun = BRAUN_ZAHLEN.map((_, i) => i < 5);
  pruefe('Braun: 5 Kreuze geben 20', punkteBraun(b), 20);
  b.braun = BRAUN_ZAHLEN.map(() => true);
  pruefe('Braun: alle 12 geben 90', punkteBraun(b), 90);
}

{
  const b = leeresBlatt();
  b.pink = [2, 3, 10, 12, 4, null, null, null, null, null, null, null];
  pruefe('Pink: Summe der Einträge', punktePink(b), 31);
}

// --------------------------------------------------------------- Gelb: Regeln

{
  const b = leeresBlatt();
  pruefe('Gelb: aktiv nur in der Reihe des Wurfs', gelbFelder(b, 3, { reihe: 1 }), [[1, 2]]);
  pruefe('Gelb: passiv nur graue Felder (die 3 ist in Reihe II grau)', gelbFelder(b, 3, 'grau'), [[1, 2]]);
  pruefe('Gelb: passiv mit 5 nur Reihe I', gelbFelder(b, 5, 'grau'), [[0, 4]]);
  pruefe('Gelb: ?-Bonus darf in jede Reihe', gelbFelder(b, 2, 'alle').length, 3);

  // Bonus liegt zwischen zwei Reihen: Reihe I und II in Spalte 1 → Neuwurf.
  let x = setze(b, { bereich: 'gelb', wert: 1, ziel: [0, 0] });
  pruefe('Gelb: ein Kreuz allein bringt nichts', x.blatt.aktionen.neuwurf.frei, 0);
  x = setze(x.blatt, { bereich: 'gelb', wert: 1, ziel: [1, 0] });
  pruefe('Gelb: darüber und darunter gekreuzt bringt den Bonus', x.blatt.aktionen.neuwurf.frei, 1);
  x = setze(x.blatt, { bereich: 'gelb', wert: 1, ziel: [2, 0] });
  pruefe('Gelb: Reihe II/III Spalte 1 bringt „Beliebige Zahl“', x.blatt.aktionen.beliebig.frei, 1);
}

// --------------------------------------------------------------- Türkis: Regeln

{
  // Zwei weitere gleiche Würfel geben zwei weitere Kreuze in derselben Spalte.
  const b = leeresBlatt();
  const ziele = moeglicheZiele(b, { farbe: 'tuerkis', wert: 4 }, { herkunft: { art: 'tablett' }, partner: null, gleiche: 2 });
  pruefe('Türkis: fünf Felder zur Wahl', ziele.length, 5);
  const ziel = ziele[0] as Eintrag & { extraKreuze?: number };
  pruefe('Türkis: zwei weitere Kreuze', ziel.extraKreuze, 2);
  const e = eintragen(b, ziel);
  pruefe('Türkis: weitere Kreuze stehen als Boni an', e.boni.filter((x) => x.art === 'kreuz').length, 2);

  // Ein ?-Bonus bringt kein weiteres Kreuz.
  const bonus = moeglicheZiele(b, { farbe: 'tuerkis', wert: 4 }, { ...BONUS_KONTEXT, gleiche: 3 });
  pruefe('Türkis: ?-Bonus ohne weitere Kreuze', (bonus[0] as { extraKreuze?: number }).extraKreuze, 0);

  // Reihe 1 ist ganz türkis: sechs Kreuze geben den Fuchs.
  let x: { blatt: Blatt; offen: Bonus[] } = { blatt: b, offen: [] };
  for (let c = 0; c < 6; c++) x = setze(x.blatt, { bereich: 'tuerkis', wert: c + 1, ziel: [0, c] });
  pruefe('Türkis: volle erste Reihe gibt einen Fuchs', x.blatt.fuechse, 1);
  // Spalte 6 hat nur ein türkises Feld (in Reihe 1) – das gibt den Neuwurf.
  pruefe('Türkis: Spalte 6 ist mit einem Feld komplett', x.blatt.aktionen.neuwurf.frei, 1);

  // Mehr weitere Kreuze als Platz in der Spalte fallen aus der Warteschlange.
  const voll = leeresBlatt();
  for (let r = 0; r < 4; r++) voll.tuerkis[r][2] = true;
  const rest = boniBereinigen(voll, [
    { art: 'kreuz', wert: 3 },
    { art: 'kreuz', wert: 3 },
    { art: 'frage', farbe: 'gelb' },
  ]);
  pruefe('Türkis: nur so viele Kreuze wie freie Felder', rest.length, 2);
}

// ---------------------------------------------------------------- Blau: Regeln

{
  const b = leeresBlatt();
  pruefe('Blau: links zuerst 6', blauErlaubt(b, 'links', 6), true);
  pruefe('Blau: links nicht 5 als erstes', blauErlaubt(b, 'links', 5), false);
  pruefe('Blau: rechts zuerst 8', blauErlaubt(b, 'rechts', 8), true);
  pruefe('Blau: die 7 geht immer', blauErlaubt(b, 'rechts', 7), true);
  pruefe('Blau: passende Summen auf leerem Blatt', blauWerte(b), [6, 7, 8]);

  const x = setze(b, { bereich: 'blau', wert: 6, ziel: 'links' });
  pruefe('Blau: nach der 6 links die 5', blauErlaubt(x.blatt, 'links', 5), true);
  pruefe('Blau: nach der 6 links nicht die 4', blauErlaubt(x.blatt, 'links', 4), false);
  pruefe('Blau: nach der 6 links wieder die 7', blauErlaubt(x.blatt, 'links', 7), true);

  // Blau zählt immer mit dem weißen Würfel zusammen.
  const ziele = moeglicheZiele(b, { farbe: 'blau', wert: 3 }, { herkunft: { art: 'aktiv', feld: 0 }, partner: 5, gleiche: 0 });
  pruefe('Blau: Summe aus blau und weiß', ziele.map((z) => [z.wert, z.ziel]), [[8, 'rechts']]);
  const weiss = moeglicheZiele(b, { farbe: 'weiss', wert: 4 }, { herkunft: { art: 'aktiv', feld: 0 }, partner: 3, gleiche: 0 });
  pruefe('Blau: weißer Würfel mit dem blauen', weiss.filter((z) => z.bereich === 'blau').map((z) => z.wert), [7, 7]);
}

// --------------------------------------------------------------- Braun: Regeln

{
  const b = leeresBlatt();
  pruefe('Braun: die 4 steht zweimal', braunFelder(b, 4), [3, 6]);
  const x = setze(b, { bereich: 'braun', wert: 4, ziel: 6 });
  pruefe('Braun: links vom letzten Kreuz ist gesperrt', braunFelder(x.blatt, 4), []);
  pruefe('Braun: rechts davon geht es weiter', braunFelder(x.blatt, 1), [9]);

  // Bonus zwischen zwei Feldern braucht beide Kreuze: 4 und 5 → Extrawürfel.
  const y = setze(x.blatt, { bereich: 'braun', wert: 5, ziel: 7 });
  pruefe('Braun: Nachbarn gekreuzt geben den Bonus', y.blatt.aktionen.extra.frei, 1);
}

// ---------------------------------------------------------------- Pink: Regeln

{
  const b = leeresBlatt();
  const ziele = moeglicheZiele(b, { farbe: 'pink', wert: 5 }, BONUS_KONTEXT);
  pruefe('Pink: im ersten Feld keine Wahl', ziele.map((z) => z.ziel), ['halb']);
  let x = setze(b, { bereich: 'pink', wert: 5, ziel: 'halb' });
  pruefe('Pink: erstes Feld halbiert, aufgerundet', x.blatt.pink[0], 3);

  x = setze(x.blatt, { bereich: 'pink', wert: 5, ziel: 'mal' });
  pruefe('Pink: mal Faktor ohne Bonus', [x.blatt.pink[1], x.blatt.aktionen.neuwurf.frei], [5, 0]);
  x = setze(x.blatt, { bereich: 'pink', wert: 6, ziel: 'halb' });
  pruefe('Pink: halb mit Bonus (blaues ?)', [x.blatt.pink[2], x.offen], [3, [{ art: 'frage', farbe: 'blau' }]]);
  x = setze(x.blatt, { bereich: 'pink', wert: 6, ziel: 'mal' });
  pruefe('Pink: ×2', x.blatt.pink[3], 12);
}

// ------------------------------------------------------------ Aktionsleisten

{
  let b = leeresBlatt();
  b = verbuchen(b, Array.from({ length: AKTION_LAENGE }, () => ({ art: 'neuwurf' }) as Bonus)).blatt;
  pruefe('Neuwurf-Leiste voll gibt einen Fuchs', b.fuechse, 1);
  b = verbuchen(b, [{ art: 'neuwurf' }]).blatt;
  pruefe('Volle Leiste nimmt nichts mehr auf', b.aktionen.neuwurf.frei, AKTION_LAENGE);
  b = aktionBenutzen(b, 'neuwurf');
  pruefe('Neuwurf benutzen', aktionFrei(b, 'neuwurf'), AKTION_LAENGE - 1);

  const v = verbuchen(leeresBlatt(), Array.from({ length: AKTION_LAENGE }, () => ({ art: 'extra' }) as Bonus));
  pruefe('Extrawürfel-Leiste voll gibt braunes ?', v.offen, [{ art: 'frage', farbe: 'braun' }]);

  // Beliebige Zahl: die ersten Felder tragen feste Zahlen.
  let c = verbuchen(leeresBlatt(), [{ art: 'beliebig' }, { art: 'beliebig' }]).blatt;
  pruefe('Beliebig: zwei Felder → 3 und 4', beliebigWerte(c), [3, 4]);
  c = beliebigBenutzen(c, 4);
  pruefe('Beliebig: die 4 verbraucht ihr eigenes Feld', c.aktionen.beliebig.benutzt.slice(0, 2), [false, true]);
  c = verbuchen(c, [{ art: 'beliebig' }, { art: 'beliebig' }, { art: 'beliebig' }]).blatt;
  pruefe('Beliebig: mit einem „?“ ist alles möglich', beliebigWerte(c), [1, 2, 3, 4, 5, 6]);
  pruefe('Beliebig: die 3 nimmt das 3er-Feld, nicht das „?“', beliebigFeld(c, 3), 0);
  pruefe('Beliebig: die 1 nimmt das „?“', beliebigFeld(c, 1), 4);
}

// ---------------------------------------------------------- Herkunft und Kontext

/** Liefert genau die angegebenen Würfelwerte, der Reihe nach. */
function festeWuerfel(werte: number[]): Rng {
  let i = 0;
  return () => (werte[i++ % werte.length] - 1 + 0.5) / 6;
}

{
  // Farben: gelb, türkis, blau, braun, pink, weiß.
  const stand = neueRunde(1, festeWuerfel([4, 4, 3, 2, 1, 5]));
  const k = kontextFuer(stand, stand.offen[0], 4);
  pruefe('Kontext: erster Wurf liegt auf Würfelfeld I', k.herkunft, { art: 'aktiv', feld: 0 });
  pruefe('Kontext: Blau bekommt den weißen als Partner', kontextFuer(stand, stand.offen[2], 3).partner, 5);
  pruefe('Kontext: Weiß bekommt den blauen als Partner', kontextFuer(stand, stand.offen[5], 5).partner, 3);

  // Türkis 4 nehmen; im zweiten Wurf zählt die 4 auf dem Würfelfeld als gleicher.
  const zwei = nachWahl(stand, 1, festeWuerfel([4, 6]));
  pruefe('Kontext: gleicher Würfel auf dem Würfelfeld', kontextFuer(zwei, zwei.offen[0], 4).gleiche, 1);
  pruefe('Kontext: zweiter Wurf → Würfelfeld II', kontextFuer(zwei, zwei.offen[0], 4).herkunft, { art: 'aktiv', feld: 1 });

  // Passiv: Tablett, gleiche Werte auf dem Tablett zählen.
  const passiv = startePassiv(stand, festeWuerfel([2, 2, 6, 6, 1, 5]));
  const tablettZwei = passiv.tablett.find((w) => w.farbe === 'gelb')!;
  pruefe('Kontext: passiv vom Tablett', kontextFuer(passiv, tablettZwei, 2).herkunft, { art: 'tablett' });
  pruefe('Kontext: passiv zählt gleiche auf dem Tablett', kontextFuer(passiv, tablettZwei, 2).gleiche, 1);

  // Extrawürfel: auf eigenem Würfelfeld zählt dessen Reihe.
  let aktiv: Zugstand = neueRunde(1, festeWuerfel([6, 6, 6, 6, 6, 6]));
  aktiv = nachWahl(aktiv, 0, festeWuerfel([6]));
  aktiv = nachWahl(aktiv, 0, festeWuerfel([6]));
  aktiv = nachWahl(aktiv, 0, festeWuerfel([6]));
  const gelbAufFeld = aktiv.felder[0]!;
  pruefe('Extra: gelb auf Würfelfeld I → Reihe I', kontextFuer(aktiv, gelbAufFeld, 6, true).herkunft, { art: 'aktiv', feld: 0 });
  const tablettWuerfel = aktiv.tablett[0];
  pruefe('Extra: vom Tablett → nur grau', kontextFuer(aktiv, tablettWuerfel, 6, true).herkunft, { art: 'tablett' });
}

// ---------------------------------------------------------------- Rundenboni

{
  pruefe('Rundenboni', RUNDEN_BONI.map((b) => (b ? (b.art === 'frage' ? b.farbe : b.art) : null)), [
    'neuwurf',
    'extra',
    'beliebig',
    'schwarz',
    null,
    null,
  ]);
}

// ------------------------------------------------- Ein ganzes Spiel am Stück

function gesaetsterZufall(saat: number): Rng {
  let zustand = saat >>> 0;
  return () => {
    zustand = (zustand * 1664525 + 1013904223) >>> 0;
    return zustand / 0x100000000;
  };
}

{
  // Sechs Runden, stumpf das erste mögliche Ziel. Es geht nicht um gutes
  // Spiel, sondern darum, dass der Ablauf ohne Sackgasse durchläuft, offene
  // Boni sich einlösen lassen und die Wertung greift.
  const rng = gesaetsterZufall(20261128);
  let blatt = leeresBlatt();
  let offen: Bonus[] = [];
  let stand = neueRunde(1, rng);
  let eintraege = 0;
  let boniEingeloest = 0;

  const einloesen = () => {
    while (offen.length) {
      const [bonus, ...rest] = offen;
      offen = rest;
      if (bonus.art !== 'frage' && bonus.art !== 'kreuz') continue;
      const farben = bonus.art === 'kreuz' ? ['tuerkis' as const] : bonus.farbe === 'schwarz' ? (['gelb', 'tuerkis', 'blau', 'braun', 'pink'] as const) : [bonus.farbe];
      let ziel = null;
      for (const farbe of farben) {
        const werte = bonus.art === 'kreuz' ? [bonus.wert] : farbe === 'blau' ? blauWerte(blatt) : [1, 2, 3, 4, 5, 6];
        for (const wert of werte) {
          ziel = moeglicheZiele(blatt, { farbe, wert }, BONUS_KONTEXT)[0];
          if (ziel) break;
        }
        if (ziel) break;
      }
      if (!ziel) continue;
      const v = setze(blatt, ziel);
      blatt = v.blatt;
      offen = boniBereinigen(blatt, [...offen, ...v.offen]);
      boniEingeloest++;
    }
  };

  const rundenBonus = (runde: number) => {
    const b = RUNDEN_BONI[runde - 1];
    if (!b) return;
    const v = verbuchen(blatt, [b]);
    blatt = v.blatt;
    offen = [...offen, ...v.offen];
    einloesen();
  };

  rundenBonus(1);
  for (let runde = 1; runde <= RUNDEN; runde++) {
    while (stand.phase === 'aktiv' && stand.offen.length > 0) {
      const index = stand.offen.findIndex((w) => zieleImStand(blatt, stand, w).length > 0);
      if (index === -1) {
        stand = verzichten(stand, rng);
        continue;
      }
      const v = setze(blatt, zieleImStand(blatt, stand, stand.offen[index])[0]);
      blatt = v.blatt;
      offen = boniBereinigen(blatt, v.offen);
      eintraege++;
      stand = nachWahl(stand, index, rng);
      einloesen();
    }

    stand = startePassiv(stand, rng);
    const waehlbar = passivWaehlbar(stand, blatt);
    if (waehlbar.length > 0) {
      const v = setze(blatt, zieleImStand(blatt, stand, waehlbar[0])[0]);
      blatt = v.blatt;
      offen = boniBereinigen(blatt, v.offen);
      eintraege++;
      einloesen();
    }

    stand = naechsteRunde(stand, rng);
    if (stand.phase !== 'spielende') rundenBonus(stand.runde);
  }

  pruefe(
    'Ganzes Spiel: abgeleitete Füchse passen zum Zähler',
    fuchsQuellen(blatt).filter((q) => q.erreicht).length,
    blatt.fuechse,
  );
  pruefe('Ganzes Spiel: endet nach sechs Runden', stand.phase, 'spielende');
  pruefe('Ganzes Spiel: höchstens 4 Würfel pro Runde', eintraege <= RUNDEN * 4, true);
  pruefe('Ganzes Spiel: es wurde etwas eingetragen', eintraege > 10, true);

  const w = werten(blatt);
  pruefe('Ganzes Spiel: Gesamt ist die Summe', w.gesamt, w.gelb + w.tuerkis + w.blau + w.braun + w.pink + w.fuechse);
  console.log(
    `         ${eintraege} Einträge, ${boniEingeloest} Boni, ${blatt.fuechse} Füchse\n` +
      `         Gelb ${w.gelb}, Türkis ${w.tuerkis}, Blau ${w.blau}, Braun ${w.braun}, ` +
      `Pink ${w.pink}, Füchse ${w.fuechse} → ${w.gesamt} „${w.titel}"`,
  );
}

{
  const quellen = fuchsQuellen(leeresBlatt());
  pruefe('Füchse: sechs Quellen', quellen.map((q) => q.bereich), ['gelb', 'tuerkis', 'blau', 'braun', 'pink', 'neuwurf']);
}

console.log(fehler === 0 ? '\nAlle Prüfungen bestanden.' : `\n${fehler} Prüfung(en) fehlgeschlagen.`);
process.exit(fehler === 0 ? 0 : 1);
