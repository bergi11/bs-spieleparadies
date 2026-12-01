import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../registry';
import { useGameSave } from '../../lib/useGameSave';
import { useRueckfrage } from '../../lib/useRueckfrage';
import { RegelnKnopf, Spielregeln } from '../../components/Spielregeln';
import { StufenWahl } from '../../components/StufenWahl';
import { TippBox } from '../../components/TippBox';
import {
  LEBEN,
  PUNKTE,
  abzugJeLeben,
  aufgeben,
  aufgedeckt,
  bit,
  fertigeZiffern,
  blockVon,
  brett,
  hinweisText,
  hinweisZiele,
  hinweisZiffer,
  lernSchritt,
  lernwegFertig,
  loesungVon,
  loesungswegWaehlen,
  moeglichePunkte,
  neuePartie,
  notizenLeeren,
  notizUmschalten,
  partieLaden,
  punkte,
  spalteVon,
  status as statusVon,
  tippKaufen,
  vorgabeVon,
  zeileVon,
  zifferSetzen,
  type Daten,
  type Hinweis,
  type Loesungsweg,
  type Partie,
  type Raetsel,
  type Schwierigkeit,
  type Status,
} from './logic';
import raetselJson from './raetsel.json';
import { Tutorial } from './Tutorial';

const DATEN = raetselJson as Daten;

const STUFEN: { id: Schwierigkeit; name: string }[] = [
  { id: 'leicht', name: 'Leicht' },
  { id: 'mittel', name: 'Mittel' },
  { id: 'schwer', name: 'Schwer' },
];

const LISTEN: Record<Schwierigkeit, Raetsel[]> = {
  leicht: DATEN.raetsel.filter((r) => r.schwierigkeit === 'leicht'),
  mittel: DATEN.raetsel.filter((r) => r.schwierigkeit === 'mittel'),
  schwer: DATEN.raetsel.filter((r) => r.schwierigkeit === 'schwer'),
};

const ZIFFERN = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Abstand der Ziffern vom Mittelpunkt des Rads, in Pixeln. */
const RAD_RADIUS = 78;
/** Durchmesser eines Ziffernknopfs im Rad – über den 44 px eines Touch-Ziels. */
const RAD_KNOPF = 46;
/**
 * Ab so weit vom Mittelpunkt zählt ein Wisch als Wahl. Gewählt wird nach der
 * Richtung, nicht nach dem Treffer: Der Daumen muss den Knopf nicht genau
 * erwischen, nur grob in seine Richtung ziehen.
 */
const WISCH_AB = 30;

/** Der Jubel auf dem Brett soll zu sehen sein, bevor das Blatt ihn verdeckt. */
const BLATT_VERZUG_MS = 1200;

/** Abstand, in dem nach dem Ende die fehlenden Ziffern auftauchen. */
const AUFDECKEN_MS = 40;

type Modus = 'schreiben' | 'notizen';

export interface SudokuStats {
  gespielt: number;
  geloest: number;
  /** Gelöst, ohne ein Leben zu verlieren – also auch ohne Tipp. */
  makellos: number;
  serie: number;
  besteSerie: number;
  /** Summe aller gewonnenen Punkte; zählt für die Bestenliste. */
  punkte: number;
}

interface Platz {
  /** Die `id` des Rätsels – bleibt stabil, auch wenn die Liste wächst. */
  raetsel: number;
  partie: Partie | null;
}

export interface SudokuSave {
  stufe: Schwierigkeit;
  /** Jede Schwierigkeit merkt sich ihr eigenes Rätsel, damit Wechseln nichts kostet. */
  plaetze: Partial<Record<Schwierigkeit, Platz>>;
  stats: SudokuStats;
  modus?: Modus;
}

const LEERE_STATS: SudokuStats = {
  gespielt: 0,
  geloest: 0,
  makellos: 0,
  serie: 0,
  besteSerie: 0,
  punkte: 0,
};

const EMPTY: SudokuSave = { stufe: 'leicht', plaetze: {}, stats: LEERE_STATS };

const gueltigeStufe = (wert: unknown): Schwierigkeit =>
  STUFEN.some((s) => s.id === wert) ? (wert as Schwierigkeit) : 'leicht';

const statsVon = (roh: Partial<SudokuStats> | undefined): SudokuStats => ({ ...LEERE_STATS, ...roh });

function raetselVon(stufe: Schwierigkeit, platz: Platz | undefined): Raetsel {
  const liste = LISTEN[stufe];
  return liste.find((r) => r.id === platz?.raetsel) ?? liste[0];
}

function partieVon(raetsel: Raetsel, platz: Platz | undefined): Partie {
  return platz?.raetsel === raetsel.id ? partieLaden(raetsel, platz.partie) : neuePartie();
}

function merken(stats: SudokuStats, raetsel: Raetsel, partie: Partie): SudokuStats {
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

/** Wo die Ziffer `z` im Rad sitzt: die 1 oben, dann im Uhrzeigersinn. */
const radWinkel = (z: number) => ((z - 1) * 40 - 90) * (Math.PI / 180);

function zifferInRichtung(dx: number, dy: number): number | null {
  if (Math.hypot(dx, dy) < WISCH_AB) return null;
  const grad = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  return (((Math.round(grad / 40) % 9) + 9) % 9) + 1;
}

interface Rad {
  feld: number;
  /** Mittelpunkt auf dem Bildschirm. Am Rand rückt er nach innen, damit alle Ziffern sichtbar bleiben. */
  x: number;
  y: number;
  /** Der Finger liegt noch auf: Loslassen über einer Ziffer wählt sie. */
  ziehen: boolean;
  zeiger: number | null;
}

type Effekt = { feld: number; art: 'richtig' | 'falsch'; ziffer: number; nr: number };

export function Sudoku({ user, onExit }: GameProps) {
  const { state: save, save: persist, status: speicher } = useGameSave<SudokuSave>(
    user.id,
    'sudoku',
    EMPTY,
  );

  const [zeigeHilfe, setZeigeHilfe] = useState(false);
  const [zeigeTutorial, setZeigeTutorial] = useState(false);
  const [zeigeStats, setZeigeStats] = useState(false);
  const [blattBereit, setBlattBereit] = useState(false);
  const [blattZu, setBlattZu] = useState(false);
  const [effekt, setEffekt] = useState<Effekt | null>(null);
  const [lebenWeg, setLebenWeg] = useState<{ index: number; nr: number } | null>(null);
  const [hinweis, setHinweis] = useState<{ hinweis: Hinweis; nr: number } | null>(null);
  const [rad, setRad] = useState<Rad | null>(null);
  /** Im Schreibmodus gewählt, aber noch nicht bestätigt. */
  const [vorgemerkt, setVorgemerkt] = useState<{ feld: number; ziffer: number } | null>(null);
  /** Eine Ziffer, deren Vorkommen auf dem Brett hervorgehoben sind. */
  const [markiert, setMarkiert] = useState<number | null>(null);
  const [tippFrage, tippDruecken, tippVergessen] = useRueckfrage();
  const [aufgebenFrage, aufgebenDruecken, aufgebenVergessen] = useRueckfrage();

  const stufe = gueltigeStufe(save.stufe);
  const modus: Modus = save.modus === 'notizen' ? 'notizen' : 'schreiben';
  const platz = save.plaetze?.[stufe];
  const raetsel = raetselVon(stufe, platz);
  const partie = useMemo(() => partieVon(raetsel, platz), [raetsel, platz]);
  const stats = statsVon(save.stats);

  const vorgabe = useMemo(() => vorgabeVon(raetsel), [raetsel]);
  const werte = useMemo(() => brett(raetsel, partie), [raetsel, partie]);
  const zustand = statusVon(raetsel, partie);
  const laeuft = zustand === 'laeuft' && speicher !== 'laden';
  const nummer = LISTEN[stufe].indexOf(raetsel) + 1;
  const wert = moeglichePunkte(raetsel, partie);

  /** Wie oft jede Ziffer noch fehlt. */
  const fehlend = useMemo(() => {
    const zahl = Array<number>(10).fill(9);
    for (const w of werte) if (w) zahl[w]--;
    return zahl;
  }, [werte]);

  /** Nach dem Ende: welches Feld als wievieltes aufgedeckt wird. */
  const aufdecken = useMemo(() => {
    const reihenfolge = new Map<number, number>();
    aufgedeckt(raetsel, partie).forEach((feld, i) => reihenfolge.set(feld, i));
    return reihenfolge;
  }, [raetsel, partie]);
  const loesung = useMemo(() => loesungVon(raetsel), [raetsel]);

  const quelle = useMemo(() => new Set(hinweis?.hinweis.quelle ?? []), [hinweis]);
  const ziele = useMemo(() => new Set(hinweis ? hinweisZiele(hinweis.hinweis) : []), [hinweis]);

  const auswahl = rad?.feld ?? vorgemerkt?.feld ?? null;

  const verzug = BLATT_VERZUG_MS + aufdecken.size * AUFDECKEN_MS;
  useEffect(() => {
    if (zustand === 'laeuft') {
      setBlattBereit(false);
      setBlattZu(false);
      return;
    }
    setRad(null);
    setVorgemerkt(null);
    const timer = setTimeout(() => setBlattBereit(true), verzug);
    return () => clearTimeout(timer);
  }, [zustand, raetsel.id, verzug]);

  useEffect(() => {
    if (!effekt) return;
    const timer = setTimeout(() => setEffekt(null), 900);
    return () => clearTimeout(timer);
  }, [effekt]);

  const effektNr = useRef(0);
  const zeigen = (feld: number, art: Effekt['art'], ziffer: number) => {
    effektNr.current++;
    setEffekt({ feld, art, ziffer, nr: effektNr.current });
    if (art === 'falsch') navigator.vibrate?.(120);
  };

  const lebenVerlieren = (uebrig: number) => {
    effektNr.current++;
    setLebenWeg({ index: uebrig, nr: effektNr.current });
  };

  /** Schreibt die neue Partie weg und zählt ein Ende genau einmal mit. */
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

  const modusWechseln = (neu: Modus) => {
    setVorgemerkt(null);
    persist((vorher) => ({ ...vorher, modus: neu }));
  };

  /* ------------------------------------------------------------ Rad */

  /**
   * Ein Klick, der nur noch vom Loslassen nach einem Wisch übrig ist. Auf dem
   * Handy landet er dort, wo der Finger abhebt – also womöglich auf einem
   * Knopf des Rads, das eben erst aufgegangen ist. Erst ein neuer Druck aufs
   * Rad gibt die Knöpfe frei.
   */
  const klickSperre = useRef(false);

  const radOeffnen = (feld: number, ziehen: boolean) => {
    const element = document.querySelector<HTMLElement>(`[data-sudoku-feld="${feld}"]`);
    if (!element) return;
    const box = element.getBoundingClientRect();
    const rand = RAD_RADIUS + RAD_KNOPF / 2 + 6;
    const klemmen = (wert: number, max: number) => Math.min(Math.max(wert, rand), max - rand);
    setRad({
      feld,
      x: klemmen(box.left + box.width / 2, window.innerWidth),
      y: klemmen(box.top + box.height / 2, window.innerHeight),
      ziehen,
      zeiger: null,
    });
  };

  /** Ein Druck auf ein Feld: Leere öffnen das Rad, volle heben ihre Ziffer hervor. */
  const feldDruecken = (feld: number, ziehen: boolean) => {
    if (!laeuft) return;
    setHinweis(null);
    tippVergessen();
    aufgebenVergessen();
    if (werte[feld]) {
      setRad(null);
      setMarkiert((m) => (m === werte[feld] ? null : werte[feld]));
      return;
    }
    if (vorgemerkt && vorgemerkt.feld !== feld) setVorgemerkt(null);
    radOeffnen(feld, ziehen);
  };

  const feldUnter = (x: number, y: number): number | null => {
    for (const element of document.elementsFromPoint(x, y)) {
      const wert = element.closest('[data-sudoku-feld]')?.getAttribute('data-sudoku-feld');
      if (wert) return Number(wert);
    }
    return null;
  };

  const brettDruck = (event: React.PointerEvent) => {
    const feld = feldUnter(event.clientX, event.clientY);
    if (feld !== null) feldDruecken(feld, true);
  };

  /** Der Druck daneben schließt das Rad – und öffnet es gleich am neuen Feld. */
  const danebenDruck = (event: React.PointerEvent) => {
    if (event.target !== event.currentTarget) return;
    setRad(null);
    const feld = feldUnter(event.clientX, event.clientY);
    if (feld !== null) feldDruecken(feld, true);
  };

  const waehlen = (feld: number, ziffer: number, offenLassen: boolean) => {
    if (!laeuft) return;
    if (modus === 'notizen') {
      uebernehmen(notizUmschalten(raetsel, partie, feld, ziffer));
      if (!offenLassen) setRad(null);
      return;
    }
    setRad(null);
    setVorgemerkt({ feld, ziffer });
  };

  const gesperrt = fertigeZiffern(raetsel, partie);

  // Solange der Finger nach dem Öffnen aufliegt, folgt das Rad ihm übers
  // ganze Fenster – nicht nur über das Feld, auf dem er anfing.
  const radRef = useRef(rad);
  radRef.current = rad;
  const gesperrtRef = useRef(gesperrt);
  gesperrtRef.current = gesperrt;
  const waehlenRef = useRef(waehlen);
  waehlenRef.current = waehlen;
  const ziehtGerade = rad?.ziehen ?? false;

  useEffect(() => {
    if (!ziehtGerade) return;
    const bewegen = (event: PointerEvent) => {
      const r = radRef.current;
      if (!r) return;
      const zeiger = zifferInRichtung(event.clientX - r.x, event.clientY - r.y);
      if (zeiger !== r.zeiger) setRad({ ...r, zeiger });
    };
    const loslassen = () => {
      const r = radRef.current;
      klickSperre.current = true;
      if (!r) return;
      if (r.zeiger !== null && !(gesperrtRef.current & bit(r.zeiger))) {
        waehlenRef.current(r.feld, r.zeiger, false);
      } else {
        // Losgelassen ohne Richtung: Das Rad bleibt offen, jetzt zum Tippen.
        setRad({ ...r, ziehen: false, zeiger: null });
      }
    };
    window.addEventListener('pointermove', bewegen);
    window.addEventListener('pointerup', loslassen);
    window.addEventListener('pointercancel', loslassen);
    return () => {
      window.removeEventListener('pointermove', bewegen);
      window.removeEventListener('pointerup', loslassen);
      window.removeEventListener('pointercancel', loslassen);
    };
  }, [ziehtGerade]);

  /* ------------------------------------------------------------ Züge */

  const bestaetigen = () => {
    if (!vorgemerkt || !laeuft) return;
    const { feld, ziffer } = vorgemerkt;
    setVorgemerkt(null);
    const zug = zifferSetzen(raetsel, partie, feld, ziffer);
    if (zug.ergebnis === 'gesetzt') zeigen(feld, 'richtig', ziffer);
    if (zug.ergebnis === 'fehler') {
      zeigen(feld, 'falsch', ziffer);
      if (zug.partie.leben < partie.leben) lebenVerlieren(zug.partie.leben);
    }
    if (zug.ergebnis !== 'nichts') uebernehmen(zug.partie);
  };

  const tippNehmen = () => {
    setVorgemerkt(null);
    setRad(null);
    const gekauft = tippKaufen(raetsel, partie);
    if (!gekauft) return;
    effektNr.current++;
    setHinweis({ hinweis: gekauft.hinweis, nr: effektNr.current });
    lebenVerlieren(gekauft.partie.leben);
    const gesetzt = hinweisZiffer(gekauft.hinweis);
    if (gesetzt) zeigen(gesetzt.feld, 'richtig', gesetzt.ziffer);
    uebernehmen(gekauft.partie);
  };

  const aufgebenJetzt = () => {
    setVorgemerkt(null);
    setRad(null);
    setHinweis(null);
    uebernehmen(aufgeben(raetsel, partie));
  };

  const lernWeiter = (von: Partie = partie) => {
    const schritt = lernSchritt(raetsel, von);
    if (!schritt) {
      if (von !== partie) uebernehmen(von);
      return;
    }
    effektNr.current++;
    setHinweis({ hinweis: schritt.hinweis, nr: effektNr.current });
    const gesetzt = hinweisZiffer(schritt.hinweis);
    if (gesetzt) zeigen(gesetzt.feld, 'richtig', gesetzt.ziffer);
    uebernehmen(schritt.partie);
  };

  const wegWaehlen = (weg: Loesungsweg) => {
    setBlattZu(true);
    setHinweis(null);
    const neu = loesungswegWaehlen(partie, weg);
    if (weg === 'schritte') lernWeiter(neu);
    else uebernehmen(neu);
  };

  const wechseln = (ziel: Schwierigkeit, raetselId: number | null) => {
    setVorgemerkt(null);
    setRad(null);
    setMarkiert(null);
    setEffekt(null);
    setHinweis(null);
    setZeigeStats(false);
    tippVergessen();
    aufgebenVergessen();
    persist((vorher) => {
      const plaetze = { ...vorher.plaetze };
      if (raetselId !== null) plaetze[ziel] = { raetsel: raetselId, partie: null };
      return { ...vorher, stufe: ziel, plaetze };
    });
  };

  const naechstes = () => {
    const liste = LISTEN[stufe];
    const folge = liste[(liste.indexOf(raetsel) + 1) % liste.length];
    wechseln(stufe, folge.id);
  };

  const ort = (feld: number) => `Z${zeileVon(feld) + 1} S${spalteVon(feld) + 1}`;

  return (
    <div className="game sdk">
      <header className="game-bar game-bar-raster">
        <button className="icon-button" onClick={onExit} aria-label="Zurück zum Launchpad">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Sudoku</strong>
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
          <span
            className={`wau-wert${zustand === 'laeuft' && partie.leben === 0 ? ' wau-wert-knapp' : ''}`}
          >
            {zustand === 'gewonnen'
              ? `+${punkte(raetsel, partie)} P.`
              : zustand === 'laeuft'
                ? `${wert} P.`
                : '0 P.'}
          </span>
        </div>

        <div className="sdk-ziffernleiste" role="group" aria-label="Ziffern hervorheben">
          {ZIFFERN.map((z) => (
            <button
              key={z}
              className={`sdk-chip${fehlend[z] === 0 ? ' sdk-chip-fertig' : ''}${
                markiert === z ? ' sdk-chip-an' : ''
              }`}
              style={{ '--z': `var(--sdk-${z})` } as CSSProperties}
              onClick={() => setMarkiert((m) => (m === z ? null : z))}
              aria-pressed={markiert === z}
              aria-label={`${z}: noch ${fehlend[z]} offen`}
            >
              <span className="sdk-chip-ziffer">{z}</span>
              <span className="sdk-chip-rest">{fehlend[z] === 0 ? '✓' : fehlend[z]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sdk-brett">
        <div
          className={`sdk-gitter${zustand === 'gewonnen' ? ' sdk-gitter-gewonnen' : ''}`}
          onPointerDown={brettDruck}
          onContextMenu={(event) => event.preventDefault()}
        >
          {werte.map((w, feld) => {
            const r = zeileVon(feld);
            const c = spalteVon(feld);
            const hier = effekt?.feld === feld ? effekt : null;
            const aufgedecktAls = aufdecken.get(feld);
            const klassen = ['sdk-feld'];
            if (c % 3 === 2 && c < 8) klassen.push('sdk-rand-r');
            if (r % 3 === 2 && r < 8) klassen.push('sdk-rand-u');
            if (vorgabe[feld]) klassen.push('sdk-feld-vorgabe');
            if (auswahl === feld) klassen.push('sdk-feld-gewaehlt');
            else if (
              auswahl !== null &&
              (zeileVon(auswahl) === r || spalteVon(auswahl) === c || blockVon(auswahl) === blockVon(feld))
            ) {
              klassen.push('sdk-feld-linie');
            }
            if (markiert !== null && w === markiert) klassen.push('sdk-feld-gleich');
            if (quelle.has(feld)) klassen.push('sdk-feld-quelle');
            if (ziele.has(feld)) klassen.push('sdk-feld-ziel');
            if (hier?.art === 'falsch') klassen.push('sdk-feld-fehler');

            let inhalt = null;
            if (w) {
              inhalt = (
                <span
                  className={`sdk-ziffer${vorgabe[feld] ? ' sdk-ziffer-vorgabe' : ''}${
                    hier?.art === 'richtig' ? ' sdk-ziffer-neu' : ''
                  }`}
                  style={{ color: `var(--sdk-${w})` }}
                >
                  {w}
                </span>
              );
            } else if (aufgedecktAls !== undefined) {
              inhalt = (
                <span
                  className="sdk-ziffer sdk-ziffer-aufgedeckt"
                  style={{ color: `var(--sdk-${loesung[feld]})`, '--folge': aufgedecktAls } as CSSProperties}
                >
                  {loesung[feld]}
                </span>
              );
            } else if (vorgemerkt?.feld === feld) {
              inhalt = (
                <span
                  className="sdk-ziffer sdk-ziffer-vorgemerkt"
                  style={{ color: `var(--sdk-${vorgemerkt.ziffer})` }}
                >
                  {vorgemerkt.ziffer}
                </span>
              );
            } else if (partie.notizen[feld]) {
              inhalt = (
                <span className="sdk-notizen" aria-hidden="true">
                  {ZIFFERN.map((z) => (
                    <span
                      key={z}
                      className={markiert === z ? 'sdk-notiz-gleich' : undefined}
                      style={{ color: `var(--sdk-${z})` }}
                    >
                      {partie.notizen[feld] & bit(z) ? z : ''}
                    </span>
                  ))}
                </span>
              );
            }

            return (
              <button
                key={hier ? `${feld}-${hier.nr}` : feld}
                className={klassen.join(' ')}
                style={{ '--verzug': `${(r + c) * 45}ms` } as CSSProperties}
                data-sudoku-feld={feld}
                // Mit dem Finger öffnet `onPointerDown` das Rad. Ein Klick ohne
                // Zeiger kommt von der Tastatur – dann öffnet es zum Tippen.
                onClick={(event) => event.detail === 0 && feldDruecken(feld, false)}
                disabled={!laeuft}
                aria-label={`Zeile ${r + 1}, Spalte ${c + 1}${w ? `: ${w}` : ''}`}
              >
                {inhalt}
                {hier?.art === 'richtig' && <span className="sdk-ring" aria-hidden="true" />}
                {hier?.art === 'falsch' && (
                  <span
                    className="sdk-geist"
                    style={{ color: `var(--sdk-${hier.ziffer})` }}
                    aria-hidden="true"
                  >
                    {hier.ziffer}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="wau-fuss">
        {zustand === 'laeuft' ? (
          <>
            <div className="sdk-meldung">
              {vorgemerkt ? (
                <div className="wau-bestaetigen" role="group" aria-label="Ziffer bestätigen">
                  <button className="button button-ghost" onClick={() => setVorgemerkt(null)}>
                    Abbrechen
                  </button>
                  <button className="button wau-bestaetigen-ja" onClick={bestaetigen}>
                    <span style={{ color: `var(--sdk-${vorgemerkt.ziffer})` }} className="sdk-knopf-ziffer">
                      {vorgemerkt.ziffer}
                    </span>{' '}
                    eintragen · {ort(vorgemerkt.feld)}
                  </button>
                </div>
              ) : hinweis ? (
                <TippBox key={hinweis.nr} text={hinweisText(hinweis.hinweis)} onZu={() => setHinweis(null)} />
              ) : (
                <p className="hint">
                  {partie.leben === 0
                    ? 'Kein Leben mehr – der nächste Fehler beendet das Rätsel.'
                    : modus === 'schreiben'
                      ? 'Feld tippen oder halten und zur Ziffer wischen'
                      : 'Notizen: Ziffern an- und abtippen'}
                </p>
              )}
            </div>
            <div className="wau-leiste sdk-leiste">
              <div className="sdk-modus" role="group" aria-label="Eingabemodus">
                <button
                  className={`sdk-modus-knopf${modus === 'schreiben' ? ' sdk-modus-an' : ''}`}
                  onClick={() => modusWechseln('schreiben')}
                  aria-pressed={modus === 'schreiben'}
                >
                  ✏️ Zahl
                </button>
                <button
                  className={`sdk-modus-knopf${modus === 'notizen' ? ' sdk-modus-an' : ''}`}
                  onClick={() => modusWechseln('notizen')}
                  aria-pressed={modus === 'notizen'}
                >
                  📝 Notiz
                </button>
              </div>
              <button
                className={`button button-ghost${tippFrage ? ' button-an' : ''}`}
                onClick={() => tippDruecken(tippNehmen)}
                disabled={!laeuft || partie.leben < 1}
              >
                {tippFrage ? 'Für 1 ♥?' : '💡 Tipp'}
              </button>
              <button
                className={`button ${aufgebenFrage ? 'button-warnung' : 'button-ghost'}`}
                onClick={() => aufgebenDruecken(aufgebenJetzt)}
                disabled={!laeuft}
              >
                {aufgebenFrage ? 'Sicher?' : 'Aufgeben'}
              </button>
            </div>
            <StufenWahl
              stufen={STUFEN}
              aktiv={stufe}
              farbe="var(--sdk-6)"
              onWahl={(ziel) => wechseln(ziel, null)}
            />
          </>
        ) : zustand !== 'gewonnen' && partie.loesungsweg === null ? (
          <>
            <p className="hint">Wie möchtest du die Lösung sehen?</p>
            <div className="wau-leiste">
              <button className="button" onClick={() => wegWaehlen('schritte')}>
                🎓 Schritt für Schritt
              </button>
              <button className="button button-ghost" onClick={() => wegWaehlen('alles')}>
                Alles aufdecken
              </button>
            </div>
            <button className="button button-ghost" onClick={naechstes}>
              Nächstes Rätsel
            </button>
          </>
        ) : zustand !== 'gewonnen' &&
          partie.loesungsweg === 'schritte' &&
          !lernwegFertig(raetsel, partie) ? (
          <>
            <TippBox
              key={hinweis?.nr ?? 'start'}
              text={hinweis ? hinweisText(hinweis.hinweis) : 'Tippe auf „Weiter“ für den nächsten Schluss.'}
            />
            <div className="wau-leiste wau-lernleiste">
              <button className="button button-ghost" onClick={() => wegWaehlen('alles')}>
                Rest aufdecken
              </button>
              <button className="button wau-weiter" onClick={() => lernWeiter()}>
                Weiter ›
              </button>
            </div>
          </>
        ) : (
          <>
            {zustand !== 'gewonnen' && partie.loesungsweg === 'schritte' && (
              <p className="hint">Alles ausgefüllt – so führt der Weg zur Lösung.</p>
            )}
            <div className="wau-leiste">
              <button className="button" onClick={naechstes}>
                Nächstes Rätsel
              </button>
            </div>
          </>
        )}
      </div>

      {rad && (
        <div className="sdk-rad-grund" onPointerDown={danebenDruck}>
          <div
            className={`sdk-rad${modus === 'notizen' ? ' sdk-rad-notizen' : ''}`}
            style={{ left: rad.x, top: rad.y } as CSSProperties}
            onPointerDownCapture={() => (klickSperre.current = false)}
            role="dialog"
            aria-label={`Ziffer für ${ort(rad.feld)}`}
          >
            {ZIFFERN.map((z) => {
              const aus = (gesperrt & bit(z)) !== 0;
              const notiert = (partie.notizen[rad.feld] & bit(z)) !== 0;
              const klassen = ['sdk-rad-ziffer'];
              if (rad.zeiger === z) klassen.push('sdk-rad-zeiger');
              if (notiert) klassen.push('sdk-rad-notiert');
              return (
                <button
                  key={z}
                  className={klassen.join(' ')}
                  style={
                    {
                      '--z': `var(--sdk-${z})`,
                      '--dx': `${Math.cos(radWinkel(z)) * RAD_RADIUS}px`,
                      '--dy': `${Math.sin(radWinkel(z)) * RAD_RADIUS}px`,
                      '--knopf': `${RAD_KNOPF}px`,
                    } as CSSProperties
                  }
                  disabled={aus}
                  onClick={() => !klickSperre.current && waehlen(rad.feld, z, true)}
                  aria-label={
                    modus === 'notizen' ? `Notiz ${z} ${notiert ? 'entfernen' : 'setzen'}` : `${z} wählen`
                  }
                >
                  {z}
                </button>
              );
            })}
            <button
              className="sdk-rad-mitte"
              onClick={() => {
                if (klickSperre.current) return;
                if (modus === 'notizen' && partie.notizen[rad.feld]) {
                  uebernehmen(notizenLeeren(raetsel, partie, rad.feld));
                }
                setRad(null);
              }}
              aria-label={modus === 'notizen' ? 'Notizen löschen' : 'Schließen'}
            >
              {modus === 'notizen' && partie.notizen[rad.feld] ? '⌫' : '✕'}
            </button>
          </div>
        </div>
      )}

      {speicher === 'fehler' && (
        <div className="save-warning">Spielstand konnte nicht gespeichert werden.</div>
      )}

      {(zustand === 'gewonnen' || (zustand !== 'laeuft' && partie.loesungsweg === null)) &&
        blattBereit &&
        !blattZu && (
          <div className="sheet-backdrop">
            <div className="sheet wau-ende">
              <ZiffernJubel traurig={zustand !== 'gewonnen'} />
              <h2>{ueberschrift(zustand)}</h2>
              {zustand === 'gewonnen' ? (
                <>
                  <p className="wau-punkte-gross">+{punkte(raetsel, partie)} Punkte</p>
                  <p className="muted">{lob(partie)}</p>
                </>
              ) : (
                <p className="muted">
                  {zustand === 'verloren' ? 'Ein Fehler zu viel – diesmal' : 'Diesmal'} gibt es keine
                  Punkte. Willst du sehen, wie es gegangen wäre? Schritt für Schritt erklärt jeder
                  Schluss, warum er gilt.
                </p>
              )}
              <div className="sheet-actions">
                {zustand !== 'gewonnen' && (
                  <>
                    <button className="button" onClick={() => wegWaehlen('schritte')}>
                      🎓 Schritt für Schritt erklären
                    </button>
                    <button className="button button-ghost" onClick={() => wegWaehlen('alles')}>
                      Alles aufdecken
                    </button>
                  </>
                )}
                <button
                  className={`button${zustand === 'gewonnen' ? '' : ' button-ghost'}`}
                  onClick={naechstes}
                >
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
        <Spielregeln titel="Sudoku" onClose={() => setZeigeHilfe(false)}>
          <Regeln
            onTutorial={() => {
              setZeigeHilfe(false);
              setZeigeTutorial(true);
            }}
          />
        </Spielregeln>
      )}

      {zeigeTutorial && <Tutorial onClose={() => setZeigeTutorial(false)} />}

      {zeigeStats && <StatsSheet stats={stats} onClose={() => setZeigeStats(false)} />}
    </div>
  );
}

function ueberschrift(zustand: Status): string {
  if (zustand === 'gewonnen') return 'Geschafft!';
  if (zustand === 'verloren') return 'Alle Leben weg';
  return 'Aufgegeben';
}

function lob(partie: Partie): string {
  if (partie.leben === LEBEN) return 'Ohne einen einzigen Fehler.';
  const rest =
    partie.leben === 0 ? 'keinem Leben' : partie.leben === 1 ? 'einem Leben' : `${partie.leben} Leben`;
  return `Mit ${rest} übrig gelöst.`;
}

/** Die neun Ziffern in ihren Farben – gewonnen hüpfen sie, sonst sacken sie ab. */
function ZiffernJubel({ traurig }: { traurig: boolean }) {
  return (
    <div className={`sdk-jubel${traurig ? ' sdk-jubel-traurig' : ''}`} aria-hidden="true">
      {ZIFFERN.map((z) => (
        <span key={z} style={{ '--z': `var(--sdk-${z})`, '--i': z - 1 } as CSSProperties}>
          {z}
        </span>
      ))}
    </div>
  );
}

function StatsSheet({ stats, onClose }: { stats: SudokuStats; onClose: () => void }) {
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

function Regeln({ onTutorial }: { onTutorial: () => void }) {
  return (
    <>
      <p>Fülle das Gitter mit den Ziffern 1 bis 9.</p>
      <ul>
        <li>In jeder Zeile steht jede Ziffer genau einmal.</li>
        <li>In jeder Spalte ebenso.</li>
        <li>Und in jedem der neun dick umrandeten Blöcke zu 3×3 Feldern auch.</li>
        <li>Jedes Rätsel hat genau eine Lösung und geht ohne Raten auf.</li>
      </ul>

      <button className="button tutorial-knopf" onClick={onTutorial}>
        🎓 Kniffe lernen – mit Beispielen
      </button>

      <h3>Bedienung</h3>
      <ul>
        <li>
          Tippe auf ein leeres Feld: Rund herum öffnet sich ein Rad mit den Ziffern. Tippe die
          gewünschte an.
        </li>
        <li>
          Schneller geht es mit Halten und Wischen: Finger aufs Feld, in Richtung der Ziffer ziehen,
          loslassen.
        </li>
        <li>
          Blass im Rad sind nur Ziffern, die schon alle neunmal auf dem Brett stehen. Ob eine Ziffer
          in Zeile, Spalte oder Block schon vorkommt, musst du selbst sehen.
        </li>
        <li>
          Unten wechselst du zwischen ✏️ Zahl und 📝 Notiz. Eine Zahl wird erst eingetragen, wenn du
          sie unter dem Brett bestätigst – so kostet ein verrutschter Daumen nichts.
        </li>
        <li>
          Notizen setzt und entfernst du ohne Rückfrage, auch mehrere hintereinander. ⌫ in der
          Mitte des Rads löscht alle Notizen des Feldes. Eine eingetragene Zahl räumt sich selbst
          aus den Notizen ringsum.
        </li>
        <li>
          Ein Tipp auf eine ausgefüllte Zahl oder auf die Leiste oben hebt alle gleichen Zahlen
          hervor. Die kleine Zahl darunter sagt, wie oft sie noch fehlt.
        </li>
      </ul>

      <h3>Leben und Punkte</h3>
      <ul>
        <li>
          Ein gelöstes Rätsel bringt {PUNKTE.leicht} Punkte auf Leicht, {PUNKTE.mittel} auf Mittel
          und {PUNKTE.schwer} auf Schwer. Für die Bestenliste wird alles zusammengezählt.
        </li>
        <li>
          Du hast drei Leben ♥. Jedes verlorene kostet ein Viertel der Punkte – auf Leicht also{' '}
          {abzugJeLeben('leicht')}.
        </li>
        <li>
          Eine falsche Zahl kostet ein Leben und wird nicht eingetragen. Welche richtig wäre, verrät
          das Spiel nicht. Ohne Leben darfst du weiterspielen, aber der nächste Fehler beendet das
          Rätsel ohne Punkte.
        </li>
        <li>Aufgeben geht jederzeit, bringt aber ebenfalls keine Punkte.</li>
        <li>
          Endet ein Rätsel ohne Sieg, wählst du: alle fehlenden Zahlen auf einmal aufdecken, oder
          Schritt für Schritt zur Lösung – jeder Schluss mit Erklärung, wie bei einem Tipp, nur
          kostenlos.
        </li>
      </ul>

      <h3>Tipps</h3>
      <ul>
        <li>
          Ein Tipp kostet ein Leben. Er zeigt den nächsten einfachen Schluss, erklärt ihn und trägt
          ihn gleich ein – eine Zahl, oder er streicht Möglichkeiten aus den Notizen.
        </li>
        <li>Die Felder, aus denen der Schluss folgt, leuchten auf dem Brett.</li>
        <li>Fehlt in deinen Notizen die richtige Zahl eines Feldes, ergänzt der Tipp sie zuerst.</li>
      </ul>

      <h3>Für den Anfang</h3>
      <ul>
        <li>
          Such dir eine Ziffer und einen Block: Wo kann sie dort überhaupt noch hin? Bleibt nur ein
          Feld, steht sie dort.
        </li>
        <li>
          Ab Mittel: Liegen alle möglichen Plätze einer Ziffer in einem Block auf einer Zeile, fällt
          sie im Rest dieser Zeile weg.
        </li>
        <li>
          Auf Schwer: Zwei Felder einer Zeile, die nur 3 oder 7 sein können, teilen sich diese
          beiden Ziffern – sonst kann dort keine 3 und keine 7 mehr stehen.
        </li>
      </ul>

      <p className="muted">Leicht, Mittel und Schwer merken sich jeweils ihr eigenes Rätsel.</p>
    </>
  );
}
