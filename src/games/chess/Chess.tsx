import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../registry';
import { useGameSave } from '../../lib/useGameSave';
import { useRueckfrage } from '../../lib/useRueckfrage';
import { RegelnKnopf, Spielregeln } from '../../components/Spielregeln';
import { StufenWahl } from '../../components/StufenWahl';
import {
  KOENIG,
  LEBEN,
  MATT_IN,
  PUNKTE,
  abzugJeLeben,
  aufgeben,
  dateiVon,
  farbName,
  feldAus,
  feldName,
  imSchach,
  istMatt,
  koenigFeld,
  lernSchritt,
  lernwegFertig,
  lernwegStarten,
  moeglichePunkte,
  nachspielen,
  neuePartie,
  partieLaden,
  punkte,
  reiheVon,
  restVon,
  san,
  schachAnzeige,
  schonFalsch,
  spielerVon,
  startVon,
  status as statusVon,
  tippKaufen,
  uci,
  verrateneFigur,
  zuege as legaleZuege,
  ziehen,
  zugVersuchen,
  type Daten,
  type Erklaerung,
  type Partie,
  type Raetsel,
  type Schwierigkeit,
  type Status,
  type Stellung,
  type Zug,
} from './logic';
import { Figur, UMWANDLUNG } from './figuren';
import raetselJson from './raetsel.json';

const DATEN = raetselJson as Daten;

const STUFEN: { id: Schwierigkeit; name: string }[] = [
  { id: 'leicht', name: 'Matt in 1' },
  { id: 'mittel', name: 'Matt in 2' },
  { id: 'schwer', name: 'Matt in 3' },
];

const LISTEN: Record<Schwierigkeit, Raetsel[]> = {
  leicht: DATEN.raetsel.filter((r) => r.schwierigkeit === 'leicht'),
  mittel: DATEN.raetsel.filter((r) => r.schwierigkeit === 'mittel'),
  schwer: DATEN.raetsel.filter((r) => r.schwierigkeit === 'schwer'),
};

/** So lange steht der eigene Zug allein auf dem Brett, bevor der Gegner antwortet. */
const ANTWORT_MS = 650;

/** Der Jubel auf dem Brett soll zu sehen sein, bevor das Blatt ihn verdeckt. */
const BLATT_VERZUG_MS = 1400;

/** Ab so vielen Pixeln wird aus einem Druck auf eine Figur ein Ziehen. */
const ZIEHEN_AB = 8;

export interface ChessStats {
  gespielt: number;
  geloest: number;
  /** Gelöst ohne Fehler und ohne Tipp. */
  makellos: number;
  serie: number;
  besteSerie: number;
  punkte: number;
}

interface Platz {
  raetsel: number;
  partie: Partie | null;
}

export interface ChessSave {
  stufe: Schwierigkeit;
  plaetze: Partial<Record<Schwierigkeit, Platz>>;
  stats: ChessStats;
}

const LEERE_STATS: ChessStats = { gespielt: 0, geloest: 0, makellos: 0, serie: 0, besteSerie: 0, punkte: 0 };

const EMPTY: ChessSave = { stufe: 'leicht', plaetze: {}, stats: LEERE_STATS };

const gueltigeStufe = (wert: unknown): Schwierigkeit =>
  STUFEN.some((s) => s.id === wert) ? (wert as Schwierigkeit) : 'leicht';

const statsVon = (roh: Partial<ChessStats> | undefined): ChessStats => ({ ...LEERE_STATS, ...roh });

function raetselVon(stufe: Schwierigkeit, platz: Platz | undefined): Raetsel {
  const liste = LISTEN[stufe];
  return liste.find((r) => r.id === platz?.raetsel) ?? liste[0];
}

function partieVon(raetsel: Raetsel, platz: Platz | undefined): Partie {
  return platz?.raetsel === raetsel.id ? partieLaden(raetsel, platz.partie) : neuePartie();
}

function merken(stats: ChessStats, raetsel: Raetsel, partie: Partie): ChessStats {
  const gewonnen = statusVon(raetsel, partie) === 'gewonnen';
  const serie = gewonnen ? stats.serie + 1 : 0;
  return {
    gespielt: stats.gespielt + 1,
    geloest: stats.geloest + (gewonnen ? 1 : 0),
    makellos: stats.makellos + (gewonnen && partie.leben === LEBEN ? 1 : 0),
    serie,
    besteSerie: Math.max(stats.besteSerie, serie),
    punkte: stats.punkte + punkte(raetsel, partie),
  };
}

/** Eine Meldung unter dem Brett: Erklärung zu einem Zug, Tipp oder Lernschritt. */
type Meldung = {
  erklaerung: Erklaerung;
  art: 'gut' | 'falsch' | 'tipp';
  nr: number;
  /** Der angetippte Verweis im Text; solange gesetzt, zeigt das Brett nur ihn. */
  verweis: number | null;
};

/** Ein gewählter, aber noch nicht bestätigter Zug. */
type Vormerkung = { zug: Zug; text: string };

type Ziehen = {
  feld: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  bewegt: boolean;
  /** Kantenlänge eines Feldes in Pixeln – so groß schwebt die Figur unter dem Finger. */
  groesse: number;
};

export function Chess({ user, onExit }: GameProps) {
  const { state: save, save: persist, status: speicher } = useGameSave<ChessSave>(user.id, 'chess', EMPTY);

  const [zeigeHilfe, setZeigeHilfe] = useState(false);
  const [zeigeStats, setZeigeStats] = useState(false);
  const [blattBereit, setBlattBereit] = useState(false);
  const [blattZu, setBlattZu] = useState(false);
  const [auswahl, setAuswahl] = useState<number | null>(null);
  const [vorgemerkt, setVorgemerkt] = useState<Vormerkung | null>(null);
  /** Auf dem Weg zur Umwandlung: Feld von und nach, die Figur fehlt noch. */
  const [umwandeln, setUmwandeln] = useState<{ von: number; nach: number } | null>(null);
  const [meldung, setMeldung] = useState<Meldung | null>(null);
  /** Solange gesetzt, wird der letzte Halbzug noch nicht gezeigt – die Antwort des Gegners kommt gleich. */
  const [antwortKommt, setAntwortKommt] = useState(false);
  const [ziehen_, setZiehen] = useState<Ziehen | null>(null);
  const [lebenWeg, setLebenWeg] = useState<{ index: number; nr: number } | null>(null);
  const [fehlerFeld, setFehlerFeld] = useState<{ feld: number; nr: number } | null>(null);
  const [tippFrage, tippDruecken, tippVergessen] = useRueckfrage();
  const [aufgebenFrage, aufgebenDruecken, aufgebenVergessen] = useRueckfrage();
  const brettRef = useRef<HTMLDivElement>(null);
  const nr = useRef(0);

  const stufe = gueltigeStufe(save.stufe);
  const platz = save.plaetze?.[stufe];
  const raetsel = raetselVon(stufe, platz);
  const partie = useMemo(() => partieVon(raetsel, platz), [raetsel, platz]);
  const stats = statsVon(save.stats);

  const spieler = spielerVon(raetsel);
  const zustand = statusVon(raetsel, partie);
  const laeuft = zustand === 'laeuft' && speicher !== 'laden';
  const nummer = LISTEN[stufe].indexOf(raetsel) + 1;

  /** Was gerade auf dem Brett zu sehen ist – ohne die Antwort, solange sie noch aussteht. */
  const sichtbar = antwortKommt ? partie.zuege.slice(0, -1) : partie.zuege;
  const sichtbarText = sichtbar.join(' ');
  const stellung = useMemo(
    () => nachspielen(startVon(raetsel), sichtbarText ? sichtbarText.split(' ') : []).stellung,
    [raetsel, sichtbarText],
  );
  const amZugIstSpieler = stellung.amZug === spieler && !antwortKommt;
  const bedienbar = (laeuft || (partie.ende && !lernwegFertig(raetsel, partie))) && amZugIstSpieler;
  const ziehbar = laeuft && amZugIstSpieler;

  const legal = useMemo(() => legaleZuege(stellung), [stellung]);
  const ziele = useMemo(() => {
    const liste = new Map<number, boolean>();
    if (auswahl === null || !ziehbar) return liste;
    for (const z of legal) {
      if (z.von !== auswahl) continue;
      liste.set(z.nach, schonFalsch(partie, uci(z)));
    }
    return liste;
  }, [auswahl, legal, partie, ziehbar]);

  /** Die Stellung, die das Brett zeigt: mit dem vorgemerkten Zug schon ausgeführt. */
  const gezeigt: Stellung = vorgemerkt ? ziehen(stellung, vorgemerkt.zug) : stellung;

  const letzterZug = useMemo(() => {
    if (vorgemerkt) return { von: vorgemerkt.zug.von, nach: vorgemerkt.zug.nach };
    const text = sichtbar.length ? sichtbar[sichtbar.length - 1] : raetsel.zuletzt;
    return { von: feldAus(text.slice(0, 2)), nach: feldAus(text.slice(2, 4)) };
  }, [vorgemerkt, sichtbar, raetsel.zuletzt]);

  /**
   * Jeder Zug gleitet nur einmal übers Brett. Ohne das liefe der letzte Zug
   * noch einmal, sobald eine Vormerkung zurückgenommen wird.
   */
  const animationsKey = `${raetsel.id}:${sichtbarText}|${vorgemerkt ? uci(vorgemerkt.zug) : ''}`;
  const animiert = useRef(new Set<string>());
  const animieren = !animiert.current.has(animationsKey);
  useEffect(() => {
    animiert.current.add(animationsKey);
  }, [animationsKey]);

  const schachFeld = imSchach(gezeigt) ? koenigFeld(gezeigt.brett, gezeigt.amZug) : null;
  const tippFeld = laeuft ? verrateneFigur(raetsel, partie) : null;

  useEffect(() => {
    if (!antwortKommt) return;
    const timer = setTimeout(() => setAntwortKommt(false), ANTWORT_MS);
    return () => clearTimeout(timer);
  }, [antwortKommt]);

  useEffect(() => {
    if (zustand === 'laeuft') {
      setBlattBereit(false);
      setBlattZu(false);
      return;
    }
    setAuswahl(null);
    setVorgemerkt(null);
    setUmwandeln(null);
    const timer = setTimeout(() => setBlattBereit(true), zustand === 'gewonnen' ? BLATT_VERZUG_MS : 600);
    return () => clearTimeout(timer);
  }, [zustand, raetsel.id]);

  useEffect(() => {
    if (!fehlerFeld) return;
    const timer = setTimeout(() => setFehlerFeld(null), 700);
    return () => clearTimeout(timer);
  }, [fehlerFeld]);

  const melden = (erklaerung: Erklaerung | null, art: Meldung['art']) => {
    nr.current++;
    setMeldung(erklaerung ? { erklaerung, art, nr: nr.current, verweis: null } : null);
  };

  const uebernehmen = useCallback(
    (neu: Partie) => {
      persist((vorher) => {
        const s = gueltigeStufe(vorher.stufe);
        const alt = partieVon(raetsel, vorher.plaetze?.[s]);
        const statsVorher = statsVon(vorher.stats);
        const geradeZuEnde =
          statusVon(raetsel, alt) === 'laeuft' && statusVon(raetsel, neu) !== 'laeuft';
        return {
          ...vorher,
          stufe: s,
          plaetze: { ...vorher.plaetze, [s]: { raetsel: raetsel.id, partie: neu } },
          stats: geradeZuEnde ? merken(statsVorher, raetsel, neu) : statsVorher,
        };
      });
    },
    [persist, raetsel],
  );

  /* ------------------------------------------------------------ Bedienung */

  const vergessen = () => {
    tippVergessen();
    aufgebenVergessen();
  };

  const vormerken = (von: number, nach: number) => {
    const passend = legal.filter((z) => z.von === von && z.nach === nach);
    if (!passend.length) return;
    setAuswahl(null);
    if (passend.length > 1) {
      setUmwandeln({ von, nach });
      return;
    }
    setVorgemerkt({ zug: passend[0], text: san(stellung, passend[0]) });
  };

  const umwandlungWaehlen = (art: number) => {
    if (!umwandeln) return;
    const zug = legal.find((z) => z.von === umwandeln.von && z.nach === umwandeln.nach && z.umwandlung === art);
    setUmwandeln(null);
    if (zug) setVorgemerkt({ zug, text: san(stellung, zug) });
  };

  /** Welches Feld unter einem Punkt auf dem Bildschirm liegt – das Brett kann gedreht sein. */
  const feldUnter = (x: number, y: number): number | null => {
    const box = brettRef.current?.getBoundingClientRect();
    if (!box) return null;
    const spalte = Math.floor(((x - box.left) / box.width) * 8);
    const zeile = Math.floor(((y - box.top) / box.height) * 8);
    if (spalte < 0 || spalte > 7 || zeile < 0 || zeile > 7) return null;
    return spieler === 1 ? (7 - zeile) * 8 + spalte : zeile * 8 + (7 - spalte);
  };

  const eigeneFigur = (feld: number) => stellung.brett[feld] * spieler > 0;

  const druck = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!ziehbar || vorgemerkt || umwandeln) return;
    const feld = feldUnter(event.clientX, event.clientY);
    if (feld === null) return;
    vergessen();
    if (auswahl !== null && ziele.has(feld)) {
      vormerken(auswahl, feld);
      return;
    }
    if (!eigeneFigur(feld)) {
      setAuswahl(null);
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    setMeldung(null);
    setZiehen({
      feld,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      bewegt: false,
      groesse: (brettRef.current?.getBoundingClientRect().width ?? 320) / 8,
    });
    // Ein zweiter Druck auf dieselbe Figur hebt die Auswahl erst beim Loslassen auf.
    if (auswahl !== feld) setAuswahl(feld);
  };

  const bewegen = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!ziehen_) return;
    const bewegt =
      ziehen_.bewegt ||
      Math.hypot(event.clientX - ziehen_.startX, event.clientY - ziehen_.startY) > ZIEHEN_AB;
    setZiehen({ ...ziehen_, x: event.clientX, y: event.clientY, bewegt });
  };

  const loslassen = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!ziehen_) return;
    const start = ziehen_;
    setZiehen(null);
    if (!start.bewegt) {
      // Ein Tipp auf die schon gewählte Figur: abwählen.
      if (auswahl === start.feld && event.type === 'pointerup' && wahlVorDruck.current === start.feld) {
        setAuswahl(null);
      }
      return;
    }
    const ziel = feldUnter(event.clientX, event.clientY);
    if (ziel !== null && ziel !== start.feld && legal.some((z) => z.von === start.feld && z.nach === ziel)) {
      vormerken(start.feld, ziel);
    }
  };

  /** Welche Figur vor dem aktuellen Druck gewählt war – entscheidet, ob ein Tipp abwählt. */
  const wahlVorDruck = useRef<number | null>(null);
  const druckErfassen = () => {
    wahlVorDruck.current = auswahl;
  };

  const bestaetigen = () => {
    if (!vorgemerkt || !laeuft) return;
    const { zug } = vorgemerkt;
    setVorgemerkt(null);
    const v = zugVersuchen(raetsel, partie, uci(zug));
    if (v.ergebnis === 'nichts') return;
    if (v.ergebnis === 'fehler' || v.ergebnis === 'bekannt') {
      nr.current++;
      setFehlerFeld({ feld: zug.nach, nr: nr.current });
      navigator.vibrate?.(120);
      if (v.ergebnis === 'fehler' && v.partie.leben < partie.leben) {
        setLebenWeg({ index: v.partie.leben, nr: nr.current });
      }
    }
    if (v.ergebnis === 'gut') setAntwortKommt(true);
    melden(v.erklaerung, v.ergebnis === 'gut' || v.ergebnis === 'matt' ? 'gut' : 'falsch');
    if (v.partie !== partie) uebernehmen(v.partie);
  };

  const tippNehmen = () => {
    setVorgemerkt(null);
    setAuswahl(null);
    const t = tippKaufen(raetsel, partie);
    if (!t) return;
    nr.current++;
    setLebenWeg({ index: t.partie.leben, nr: nr.current });
    if (t.gespielt && !t.matt) setAntwortKommt(true);
    melden(t.erklaerung, 'tipp');
    uebernehmen(t.partie);
  };

  const aufgebenJetzt = () => {
    setVorgemerkt(null);
    setAuswahl(null);
    setMeldung(null);
    uebernehmen(aufgeben(raetsel, partie));
  };

  const lernWeiter = (von: Partie = partie) => {
    const schritt = lernSchritt(raetsel, von);
    if (!schritt) {
      if (von !== partie) uebernehmen(von);
      return;
    }
    if (!lernwegFertig(raetsel, schritt.partie)) setAntwortKommt(true);
    melden(schritt.erklaerung, 'tipp');
    uebernehmen(schritt.partie);
  };

  const lernwegWaehlen = () => {
    setBlattZu(true);
    setMeldung(null);
    lernWeiter(lernwegStarten(partie));
  };

  const wechseln = (ziel: Schwierigkeit, raetselId: number | null) => {
    setAuswahl(null);
    setVorgemerkt(null);
    setUmwandeln(null);
    setMeldung(null);
    setAntwortKommt(false);
    setZeigeStats(false);
    vergessen();
    persist((vorher) => {
      const plaetze = { ...vorher.plaetze };
      if (raetselId !== null) plaetze[ziel] = { raetsel: raetselId, partie: null };
      return { ...vorher, stufe: ziel, plaetze };
    });
  };

  const naechstes = () => {
    const liste = LISTEN[stufe];
    wechseln(stufe, liste[(liste.indexOf(raetsel) + 1) % liste.length].id);
  };

  /* ------------------------------------------------------------ Anzeige */

  // Der Pfeil der Antwort kommt erst, wenn die Antwort auch auf dem Brett steht.
  const verweis =
    meldung && meldung.verweis !== null ? meldung.erklaerung.teile[meldung.verweis]?.zeigt : undefined;
  const sichtbarAnzeige = meldung && !vorgemerkt && !umwandeln;
  // Ein gelöstes Brett zeigt die Schläge der Schachgeber auch ohne Meldung,
  // etwa nach dem Neuladen oder wenn die Meldung weggeklickt ist.
  const mattAnzeige = !meldung && !antwortKommt && istMatt(stellung) ? schachAnzeige(stellung) : null;
  const pfeile = mattAnzeige
    ? mattAnzeige.pfeile
    : !sichtbarAnzeige
      ? []
      : verweis
        ? verweis.pfeile
        : meldung.erklaerung.pfeile.filter((pfeil) => !antwortKommt || pfeil.art !== 'gegner');
  const leuchten = new Set(
    mattAnzeige ? mattAnzeige.felder : sichtbarAnzeige && !verweis ? meldung.erklaerung.felder : [],
  );
  const gezeigteFelder = new Set(sichtbarAnzeige && verweis ? verweis.felder : []);

  /** Ein zweiter Tipp auf denselben Verweis kehrt zur ganzen Erklärung zurück. */
  const verweisWaehlen = (index: number) =>
    setMeldung((m) => (m ? { ...m, verweis: m.verweis === index ? null : index } : m));

  /** Wo ein Feld auf dem Bildschirm sitzt, in Feldern von links oben. */
  const ort = (feld: number) =>
    spieler === 1
      ? { x: dateiVon(feld), y: 7 - reiheVon(feld) }
      : { x: 7 - dateiVon(feld), y: reiheVon(feld) };

  const rest = restVon(raetsel, partie);
  const amZugText = `${farbName(spieler)} am Zug · Matt in ${MATT_IN[stufe]}`;

  const felder = [];
  for (let zeile = 0; zeile < 8; zeile++) {
    for (let spalte = 0; spalte < 8; spalte++) {
      const feld = spieler === 1 ? (7 - zeile) * 8 + spalte : zeile * 8 + (7 - spalte);
      const figur = gezeigt.brett[feld];
      const hell = (dateiVon(feld) + reiheVon(feld)) % 2 === 1;
      const klassen = ['schach-feld', hell ? 'schach-hell' : 'schach-dunkel'];
      if (feld === letzterZug.von || feld === letzterZug.nach) klassen.push('schach-zuletzt');
      if (feld === auswahl) klassen.push('schach-gewaehlt');
      if (feld === schachFeld) klassen.push('schach-im-schach');
      if (feld === tippFeld) klassen.push('schach-tipp');
      if (leuchten.has(feld)) klassen.push('schach-leuchten');
      if (gezeigteFelder.has(feld)) klassen.push('schach-gezeigt');
      const ziel = ziele.get(feld);
      const gezogen = ziehen_?.bewegt && ziehen_.feld === feld;
      // Die Figur, die gerade angekommen ist, gleitet von ihrem alten Feld her.
      const neu = animieren && figur !== 0 && feld === letzterZug.nach && !ziehen_;
      const herkunft = neu ? ort(letzterZug.von) : null;
      const hier = ort(feld);
      felder.push(
        <div
          key={feld}
          className={klassen.join(' ')}
          data-feld={feldName(feld)}
          aria-label={`${feldName(feld)}${figur ? `: ${figurWort(figur)}` : ''}`}
          role="gridcell"
        >
          {spalte === 0 && <span className="schach-koord schach-reihe">{reiheVon(feld) + 1}</span>}
          {zeile === 7 && <span className="schach-koord schach-linie">{'abcdefgh'[dateiVon(feld)]}</span>}
          {figur !== 0 && (
            <span
              key={neu ? animationsKey : 'fest'}
              className={`schach-figur${gezogen ? ' schach-figur-weg' : ''}${neu ? ' schach-figur-neu' : ''}${
                vorgemerkt && feld === vorgemerkt.zug.nach ? ' schach-figur-vorgemerkt' : ''
              }${zustand === 'gewonnen' && Math.abs(figur) === KOENIG && figur * spieler < 0 ? ' schach-figur-matt' : ''}`}
              style={
                herkunft
                  ? ({ '--dx': herkunft.x - hier.x, '--dy': herkunft.y - hier.y } as CSSProperties)
                  : undefined
              }
            >
              <Figur figur={figur} />
            </span>
          )}
          {ziel !== undefined && (
            <span
              className={`${figur ? 'schach-ziel-schlag' : 'schach-ziel'}${ziel ? ' schach-ziel-falsch' : ''}`}
              aria-hidden="true"
            />
          )}
          {fehlerFeld?.feld === feld && <span key={fehlerFeld.nr} className="schach-fehler" aria-hidden="true" />}
        </div>,
      );
    }
  }

  return (
    <div className="game schach">
      <header className="game-bar game-bar-raster">
        <button className="icon-button" onClick={onExit} aria-label="Zurück zum Launchpad">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Schachmatt</strong>
          <span>
            {STUFEN.find((s) => s.id === stufe)?.name} · Rätsel {nummer}
          </span>
        </div>
        <div className="kopf-knoepfe">
          <RegelnKnopf onClick={() => setZeigeHilfe(true)} />
          <button className="icon-button" onClick={() => setZeigeStats(true)} aria-label="Statistik">
            📊
          </button>
        </div>
      </header>

      <div className="sdk-anzeige">
        <div className="sdk-zeile">
          <div className="sdk-leben" aria-label={`${partie.leben} von ${LEBEN} Leben übrig`}>
            {Array.from({ length: LEBEN }, (_, i) => (
              <span key={i} className={`sdk-herz${i < partie.leben ? '' : ' sdk-herz-leer'}`}>
                ♥
                {lebenWeg?.index === i && (
                  <span key={lebenWeg.nr} className="sdk-herz-weg" aria-hidden="true">
                    ♥
                  </span>
                )}
              </span>
            ))}
          </div>
          <span className={`wau-wert${zustand === 'laeuft' && partie.leben === 0 ? ' wau-wert-knapp' : ''}`}>
            {zustand === 'gewonnen'
              ? `+${punkte(raetsel, partie)} P.`
              : zustand === 'laeuft'
                ? `${moeglichePunkte(raetsel, partie)} P.`
                : '0 P.'}
          </span>
        </div>
        <p className={`schach-amzug schach-amzug-${spieler === 1 ? 'weiss' : 'schwarz'}`}>
          <span className="schach-amzug-punkt" aria-hidden="true" />
          {zustand === 'gewonnen'
            ? 'Matt!'
            : zustand !== 'laeuft' && lernwegFertig(raetsel, partie) && !antwortKommt
              ? 'Matt – so wäre es gegangen.'
            : zustand === 'laeuft' && rest < MATT_IN[stufe]
              ? `${farbName(spieler)} am Zug · noch ${rest === 1 ? 'ein Zug' : `${rest} Züge`}`
              : amZugText}
        </p>
      </div>

      <div className="schach-buehne">
        <div
          ref={brettRef}
          className={`schach-brett${zustand === 'gewonnen' ? ' schach-brett-gewonnen' : ''}`}
          role="grid"
          aria-label="Schachbrett"
          onPointerDownCapture={druckErfassen}
          onPointerDown={druck}
          onPointerMove={bewegen}
          onPointerUp={loslassen}
          onPointerCancel={loslassen}
          onContextMenu={(event) => event.preventDefault()}
        >
          {felder}
          {pfeile.length > 0 && (
            <svg className="schach-pfeile" viewBox="0 0 8 8" aria-hidden="true">
              <defs>
                {(['gut', 'schlecht', 'gegner'] as const).map((art) => (
                  <marker
                    key={art}
                    id={`schach-spitze-${art}`}
                    viewBox="0 0 4 4"
                    refX="2"
                    refY="2"
                    markerWidth="2.6"
                    markerHeight="2.6"
                    orient="auto"
                  >
                    <path d="M0 0 4 2 0 4z" className={`schach-pfeil-${art}`} />
                  </marker>
                ))}
              </defs>
              {pfeile.map((p, i) => {
                const a = ort(p.von);
                const b = ort(p.nach);
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const laenge = Math.hypot(dx, dy);
                // Die Spitze endet kurz vor der Feldmitte, damit die Figur sichtbar bleibt.
                const kuerzen = 0.3 / laenge;
                return (
                  <line
                    key={`${meldung?.nr}-${meldung?.verweis}-${i}-${p.von}-${p.nach}`}
                    className={`schach-pfeil schach-pfeil-${p.art}`}
                    x1={a.x + 0.5}
                    y1={a.y + 0.5}
                    x2={a.x + 0.5 + dx * (1 - kuerzen)}
                    y2={a.y + 0.5 + dy * (1 - kuerzen)}
                    markerEnd={`url(#schach-spitze-${p.art})`}
                    style={{ '--i': i } as CSSProperties}
                  />
                );
              })}
            </svg>
          )}
        </div>
        {ziehen_?.bewegt && (
          <span
            className="schach-schwebt"
            style={{ left: ziehen_.x, top: ziehen_.y, width: ziehen_.groesse * 1.2, height: ziehen_.groesse * 1.2 }}
            aria-hidden="true"
          >
            <Figur figur={stellung.brett[ziehen_.feld]} />
          </span>
        )}
      </div>

      <div className="wau-fuss">
        {zustand === 'laeuft' ? (
          <>
            <div className="schach-meldungsplatz">
              {umwandeln ? (
                <div className="schach-umwandlung" role="group" aria-label="Umwandeln in">
                  {UMWANDLUNG.map((art) => (
                    <button
                      key={art}
                      className="schach-umwandlung-knopf"
                      onClick={() => umwandlungWaehlen(art)}
                      aria-label={WOERTER[art]}
                    >
                      <Figur figur={art * spieler} />
                    </button>
                  ))}
                  <button className="button button-ghost" onClick={() => setUmwandeln(null)}>
                    ✕
                  </button>
                </div>
              ) : vorgemerkt ? (
                <div className="wau-bestaetigen" role="group" aria-label="Zug bestätigen">
                  <button className="button button-ghost" onClick={() => setVorgemerkt(null)}>
                    Abbrechen
                  </button>
                  <button className="button wau-bestaetigen-ja" onClick={bestaetigen}>
                    {vorgemerkt.text} ziehen
                  </button>
                </div>
              ) : meldung && !antwortKommt ? (
                <MeldungBox
                  key={meldung.nr}
                  meldung={meldung}
                  onVerweis={verweisWaehlen}
                  onZu={() => setMeldung(null)}
                />
              ) : (
                <p className="hint">
                  {antwortKommt
                    ? `${farbName((-spieler) as 1 | -1)} überlegt …`
                    : partie.leben === 0
                      ? 'Kein Leben mehr – der nächste Fehler beendet das Rätsel.'
                      : 'Figur antippen, dann ihr Ziel – oder ziehen.'}
                </p>
              )}
            </div>
            <div className="wau-leiste">
              <button
                className={`button button-ghost${tippFrage ? ' button-an' : ''}`}
                onClick={() => tippDruecken(tippNehmen)}
                disabled={!ziehbar || partie.leben < 1}
              >
                {tippFrage ? 'Für 1 ♥?' : partie.figurVerraten ? '💡 Zug zeigen' : '💡 Tipp'}
              </button>
              <button
                className={`button ${aufgebenFrage ? 'button-warnung' : 'button-ghost'}`}
                onClick={() => aufgebenDruecken(aufgebenJetzt)}
                disabled={!laeuft}
              >
                {aufgebenFrage ? 'Sicher?' : 'Aufgeben'}
              </button>
            </div>
            <StufenWahl stufen={STUFEN} aktiv={stufe} farbe="var(--schach-akzent)" onWahl={(ziel) => wechseln(ziel, null)} />
          </>
        ) : zustand !== 'gewonnen' && !partie.lernweg ? (
          <>
            <p className="hint">Willst du sehen, wie es gegangen wäre?</p>
            <div className="wau-leiste">
              <button className="button" onClick={lernwegWaehlen}>
                🎓 Lösung Schritt für Schritt
              </button>
              <button className="button button-ghost" onClick={naechstes}>
                Nächstes Rätsel
              </button>
            </div>
          </>
        ) : zustand !== 'gewonnen' && !lernwegFertig(raetsel, partie) ? (
          <>
            <div className="schach-meldungsplatz">
              {meldung && !antwortKommt ? (
                <MeldungBox key={meldung.nr} meldung={meldung} onVerweis={verweisWaehlen} />
              ) : (
                <p className="hint">{antwortKommt ? 'Die Antwort kommt …' : 'Tippe auf „Weiter“ für den nächsten Zug.'}</p>
              )}
            </div>
            <div className="wau-leiste wau-lernleiste">
              <button className="button wau-weiter" onClick={() => lernWeiter()} disabled={!bedienbar}>
                Weiter ›
              </button>
            </div>
          </>
        ) : (
          <>
            {meldung && <MeldungBox key={meldung.nr} meldung={meldung} onVerweis={verweisWaehlen} />}
            <div className="wau-leiste">
              <button className="button" onClick={naechstes}>
                Nächstes Rätsel
              </button>
            </div>
          </>
        )}
      </div>

      {speicher === 'fehler' && <div className="save-warning">Spielstand konnte nicht gespeichert werden.</div>}

      {(zustand === 'gewonnen' || !partie.lernweg) && zustand !== 'laeuft' && blattBereit && !blattZu && (
        <div className="sheet-backdrop">
          <div className="sheet wau-ende">
            <div className={`schach-jubel${zustand === 'gewonnen' ? '' : ' schach-jubel-traurig'}`} aria-hidden="true">
              <Figur figur={KOENIG * (zustand === 'gewonnen' ? -spieler : spieler)} />
            </div>
            <h2>{ueberschrift(zustand)}</h2>
            {zustand === 'gewonnen' ? (
              <>
                <p className="wau-punkte-gross">+{punkte(raetsel, partie)} Punkte</p>
                <p className="muted">{lob(partie)}</p>
              </>
            ) : (
              <p className="muted">
                {zustand === 'verloren' ? 'Ein Fehler zu viel – diesmal' : 'Diesmal'} gibt es keine Punkte.
                Schritt für Schritt zeigt das Spiel dir die Lösung und erklärt jeden Zug.
              </p>
            )}
            <div className="sheet-actions">
              {zustand !== 'gewonnen' && (
                <button className="button" onClick={lernwegWaehlen}>
                  🎓 Lösung Schritt für Schritt
                </button>
              )}
              <button className={`button${zustand === 'gewonnen' ? '' : ' button-ghost'}`} onClick={naechstes}>
                Nächstes Rätsel
              </button>
              <button className="button button-ghost" onClick={() => setBlattZu(true)}>
                Brett ansehen
              </button>
              <button className="button button-ghost" onClick={onExit}>
                Zurück zum Launchpad
              </button>
            </div>
          </div>
        </div>
      )}

      {zeigeHilfe && (
        <Spielregeln titel="Schachmatt" onClose={() => setZeigeHilfe(false)}>
          <Regeln />
        </Spielregeln>
      )}

      {zeigeStats && <StatsSheet stats={stats} onClose={() => setZeigeStats(false)} />}
    </div>
  );
}

const WOERTER: Record<number, string> = { 1: 'Bauer', 2: 'Springer', 3: 'Läufer', 4: 'Turm', 5: 'Dame', 6: 'König' };

/** „weißer Turm“, „schwarze Dame“ – für Bildschirmleser. */
function figurWort(figur: number): string {
  const art = Math.abs(figur);
  const farbe = figur > 0 ? 'weiß' : 'schwarz';
  return `${farbe}${art === 5 ? 'e' : 'er'} ${WOERTER[art]}`;
}

function MeldungBox({
  meldung,
  onVerweis,
  onZu,
}: {
  meldung: Meldung;
  onVerweis: (index: number) => void;
  onZu?: () => void;
}) {
  const symbol = meldung.art === 'falsch' ? '✗' : meldung.art === 'gut' ? '✓' : '💡';
  return (
    <div className={`tipp-box schach-meldung schach-meldung-${meldung.art}`} role="status">
      <span className="tipp-box-symbol" aria-hidden="true">
        {symbol}
      </span>
      <p aria-label={meldung.erklaerung.text}>
        {meldung.erklaerung.teile.map((teil, i) =>
          teil.zeigt ? (
            <button
              key={i}
              className={`schach-verweis schach-verweis-${teil.zeigt.pfeile[0]?.art ?? 'feld'}${
                meldung.verweis === i ? ' schach-verweis-an' : ''
              }`}
              onClick={() => onVerweis(i)}
              aria-pressed={meldung.verweis === i}
            >
              {teil.text}
            </button>
          ) : (
            <span key={i}>{teil.text}</span>
          ),
        )}
      </p>
      {onZu && (
        <button className="tipp-box-zu" onClick={onZu} aria-label="Meldung schließen">
          ✕
        </button>
      )}
    </div>
  );
}

function ueberschrift(zustand: Status): string {
  if (zustand === 'gewonnen') return 'Schachmatt!';
  if (zustand === 'verloren') return 'Alle Leben weg';
  return 'Aufgegeben';
}

function lob(partie: Partie): string {
  if (partie.leben === LEBEN) return 'Ohne einen einzigen Fehler.';
  const rest = partie.leben === 0 ? 'keinem Leben' : partie.leben === 1 ? 'einem Leben' : `${partie.leben} Leben`;
  return `Mit ${rest} übrig gelöst.`;
}

function StatsSheet({ stats, onClose }: { stats: ChessStats; onClose: () => void }) {
  const quote = stats.gespielt ? Math.round((stats.geloest / stats.gespielt) * 100) : 0;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(event) => event.stopPropagation()}>
        <h2>Statistik</h2>
        <div className="stat-row">
          <Stat label="Punkte" value={stats.punkte} />
          <Stat label="Gelöst" value={`${quote}%`} />
          <Stat label="Fehlerfrei" value={stats.makellos} />
          <Stat label="Serie" value={stats.serie} />
        </div>
        <p className="hint">
          {stats.gespielt} gespielt · beste Serie {stats.besteSerie}
        </p>
        <div className="sheet-actions">
          <button className="button" onClick={onClose}>
            Weiterspielen
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function Regeln() {
  return (
    <>
      <p>
        Jedes Rätsel ist eine Stellung aus einer echten Partie. Du bist am Zug und kannst den
        gegnerischen König in einer festen Zahl von Zügen mattsetzen – egal, was der Gegner tut.
      </p>
      <ul>
        <li>Matt in 1: Ein einziger Zug setzt matt.</li>
        <li>
          Matt in 2 und 3: Dein Zug, dann antwortet der Gegner, dann wieder du. Er wehrt sich immer
          so zäh, wie er kann.
        </li>
        <li>
          Jeder Zug zählt, der das Matt rechtzeitig erzwingt – auch einer, an den beim Erstellen des
          Rätsels niemand gedacht hat.
        </li>
        <li>Du spielst immer von unten. Gelb markiert ist der letzte Zug.</li>
      </ul>

      <h3>Bedienung</h3>
      <ul>
        <li>Tippe eine deiner Figuren an: Punkte zeigen, wohin sie darf. Tippe dann das Ziel.</li>
        <li>Oder halte die Figur und zieh sie mit dem Finger aufs Ziel.</li>
        <li>
          Gezogen wird erst, wenn du den Zug unter dem Brett bestätigst – so kostet ein verrutschter
          Daumen nichts.
        </li>
        <li>Erreicht ein Bauer die letzte Reihe, wählst du, was aus ihm wird.</li>
      </ul>

      <h3>Leben und Punkte</h3>
      <ul>
        <li>
          Ein gelöstes Rätsel bringt {PUNKTE.leicht} Punkte bei Matt in 1, {PUNKTE.mittel} bei Matt
          in 2 und {PUNKTE.schwer} bei Matt in 3. Für die Bestenliste wird alles zusammengezählt.
        </li>
        <li>
          Du hast drei Leben ♥. Jedes verlorene kostet ein Viertel der Punkte – bei Matt in 1 also{' '}
          {abzugJeLeben('leicht')}.
        </li>
        <li>
          Ein falscher Zug kostet ein Leben und wird nicht ausgeführt. Dafür erklärt das Spiel, warum
          er nicht reicht – meist mit der Antwort, die ihn widerlegt. Derselbe Fehler kostet nur
          einmal; als Ziel ist er danach rot markiert.
        </li>
        <li>Ohne Leben darfst du weiterspielen, aber der nächste Fehler beendet das Rätsel.</li>
        <li>
          Endet ein Rätsel ohne Sieg, zeigt das Spiel die Lösung Schritt für Schritt – jeder Zug
          mit Erklärung.
        </li>
      </ul>

      <h3>Tipps</h3>
      <ul>
        <li>Ein Tipp kostet ein Leben. Der erste verrät, mit welcher Figur der Zug beginnt.</li>
        <li>Ein zweiter Tipp spielt den Zug für dich und erklärt ihn.</li>
      </ul>

      <h3>Notation</h3>
      <ul>
        <li>K König, D Dame, T Turm, L Läufer, S Springer; Bauern haben keinen Buchstaben.</li>
        <li>x heißt schlagen, + Schach, # Matt, =D Umwandlung in eine Dame, O-O Rochade.</li>
      </ul>

      <h3>Für den Anfang</h3>
      <ul>
        <li>
          Schau zuerst auf die Schachs: Welche Züge greifen den König an? Bei kurzen Matts ist der
          richtige Zug oft eins.
        </li>
        <li>
          Dann auf die Fluchtfelder: Wohin könnte der König? Was deckt diese Felder, was fehlt
          noch?
        </li>
        <li>Ein Opfer ist oft der Schlüssel – eine Dame zu geben ist erlaubt, wenn danach Matt folgt.</li>
      </ul>

      <p className="muted">
        Die Rätsel stammen aus der freien Rätsel-Datenbank von lichess.org. Jede Stufe merkt sich ihr
        eigenes Rätsel.
      </p>
    </>
  );
}
