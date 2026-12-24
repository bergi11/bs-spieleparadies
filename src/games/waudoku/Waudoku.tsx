import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../registry';
import { useGameSave } from '../../lib/useGameSave';
import { RegelnKnopf, Spielregeln } from '../../components/Spielregeln';
import { StufenWahl } from '../../components/StufenWahl';
import { TippBox } from '../../components/TippBox';
import { useRueckfrage } from '../../lib/useRueckfrage';
import {
  HUND,
  KREUZ,
  LEBEN,
  PUNKTE,
  abzugJeLeben,
  aufgeben,
  aufgedeckt,
  blockiert,
  hinweisText,
  hinweisZiele,
  gedachteHunde,
  GEDACHT_NR,
  hundTippen,
  kreuzSetzen,
  kreuzTippen,
  lernSchritt,
  lernwegFertig,
  loesungswegWaehlen,
  moeglichePunkte,
  neuePartie,
  partieLaden,
  punkte,
  spalteVon,
  status as statusVon,
  tippKaufen,
  zeileVon,
  type Daten,
  type Hinweis,
  type Loesungsweg,
  type Partie,
  type Raetsel,
  type Schwierigkeit,
  type Status,
  type Zelle,
} from './logic';
import raetselJson from './raetsel.json';
import { Kreuz, bereichName, randKlassen } from './brett';
import { FreudenTier, TierKopf } from './tierbilder';
import { TIERE, mitTier, tierVon, type Tier, type TierId } from './tiere';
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

/**
 * So lange darf zwischen zwei Tipps auf dasselbe Feld liegen, damit es als
 * Doppeltipp zählt. Länger fühlt sich das ✕ träge an, kürzer schafft man den
 * Doppeltipp mit dem Daumen nebenbei nicht mehr sicher.
 */
const DOPPELTIPP_MS = 320;

/** Der Jubel auf dem Brett soll zu sehen sein, bevor das Blatt ihn verdeckt. */
const BLATT_VERZUG_MS = 1200;

/** Abstand, in dem nach dem Ende die fehlenden Hunde einzeln auftauchen. */
const AUFDECKEN_MS = 350;

export interface WaudokuStats {
  gespielt: number;
  geloest: number;
  /** Gelöst, ohne ein Leckerli zu verlieren – also auch ohne Tipp. */
  makellos: number;
  serie: number;
  besteSerie: number;
  /** Summe aller gewonnenen Punkte; zählt für die Bestenliste. */
  punkte: number;
}

/** Wo man in einer Schwierigkeit gerade steht. */
interface Platz {
  /** Die `id` des Rätsels – bleibt stabil, auch wenn die Liste wächst. */
  raetsel: number;
  partie: Partie | null;
}

export interface WaudokuSave {
  stufe: Schwierigkeit;
  /** Jede Schwierigkeit merkt sich ihr eigenes Rätsel, damit Wechseln nichts kostet. */
  plaetze: Partial<Record<Schwierigkeit, Platz>>;
  /**
   * Die `id`s der Rätsel, die je Schwierigkeit zu Ende gespielt sind –
   * gewonnen, verloren oder aufgegeben. Keins davon kommt noch einmal dran.
   * Fehlt bei älteren Ständen, siehe `erledigtVon`.
   */
  erledigt?: Partial<Record<Schwierigkeit, number[]>>;
  /** Welches Tier man setzt. Fehlt bei älteren Ständen – dann ist es der Hund. */
  tier?: TierId;
  stats: WaudokuStats;
}

const LEERE_STATS: WaudokuStats = {
  gespielt: 0,
  geloest: 0,
  makellos: 0,
  serie: 0,
  besteSerie: 0,
  punkte: 0,
};

const EMPTY: WaudokuSave = { stufe: 'leicht', plaetze: {}, stats: LEERE_STATS };

const gueltigeStufe = (wert: unknown): Schwierigkeit =>
  STUFEN.some((s) => s.id === wert) ? (wert as Schwierigkeit) : 'leicht';

/** Ältere Stände kennen noch keine Punkte – sie fangen bei null an. */
const statsVon = (roh: Partial<WaudokuStats> | undefined): WaudokuStats => ({
  ...LEERE_STATS,
  ...roh,
});

function partieVon(raetsel: Raetsel, platz: Platz | undefined): Partie {
  return platz?.raetsel === raetsel.id ? partieLaden(raetsel, platz.partie) : neuePartie(raetsel);
}

/** Die 60 Mittel-Rätsel, die es gab, bevor der Spielstand gespielte Rätsel führte. */
const ALTE_MITTEL = LISTEN.mittel.filter((r) => r.id < 281);

/**
 * Welche Rätsel einer Stufe schon gespielt sind. Ältere Stände führen darüber
 * keine Liste. Damals ging „Nächstes Rätsel“ stur der Reihe nach, also gilt
 * dort alles vor dem aktuellen Rätsel als gespielt – und das aktuelle, wenn
 * es schon zu Ende ist. Neue Rätsel kommen hinten an die Liste und sind damit
 * für jeden noch offen.
 */
function erledigtVon(save: WaudokuSave, stufe: Schwierigkeit): Set<number> {
  const gefuehrt = save.erledigt?.[stufe];
  if (Array.isArray(gefuehrt)) return new Set(gefuehrt.filter((id) => typeof id === 'number'));

  const liste = LISTEN[stufe];
  const platz = save.plaetze?.[stufe];
  // Wer Mittel vor der Liste schon gespielt hat, hat die alten Rätsel nach
  // eigener Auskunft durch – auch wer schon wieder von vorn angefangen hatte.
  const ids = stufe === 'mittel' && platz ? ALTE_MITTEL.map((r) => r.id) : [];
  const i = liste.findIndex((r) => r.id === platz?.raetsel);
  if (i >= 0) {
    ids.push(...liste.slice(0, i).map((r) => r.id));
    if (statusVon(liste[i], partieVon(liste[i], platz)) !== 'laeuft') ids.push(liste[i].id);
  }
  return new Set(ids);
}

/**
 * Das nächste ungespielte Rätsel nach `ab`, sonst das erste ungespielte davor;
 * `null`, wenn die Stufe durchgespielt ist.
 */
function naechstesOffenes(
  stufe: Schwierigkeit,
  erledigt: Set<number>,
  ab: Raetsel | null,
): Raetsel | null {
  const liste = LISTEN[stufe];
  const start = ab ? liste.indexOf(ab) + 1 : 0;
  const reihe = [...liste.slice(start), ...liste.slice(0, start)];
  return reihe.find((r) => r !== ab && !erledigt.has(r.id)) ?? null;
}

/**
 * Das Rätsel eines Platzes. Gibt es dessen Nummer nicht mehr (oder ist die
 * Stufe neu), das erste ungespielte.
 */
function raetselVon(stufe: Schwierigkeit, platz: Platz | undefined, erledigt: Set<number>): Raetsel {
  const liste = LISTEN[stufe];
  return (
    liste.find((r) => r.id === platz?.raetsel) ?? naechstesOffenes(stufe, erledigt, null) ?? liste[0]
  );
}

function merken(stats: WaudokuStats, raetsel: Raetsel, partie: Partie): WaudokuStats {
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

/** `freut`: Der Spieler hat das Tier selbst gesetzt – dann kläfft, miaut oder quakt es. */
type Effekt = { feld: number; art: 'richtig' | 'falsch'; nr: number; freut?: boolean };

/** So lange bleibt ein Effekt stehen. Ein Hund, der sich freut, kläfft erst nach dem Plopp. */
const EFFEKT_MS = 900;
const FREUDE_MS = 1400;

export function Waudoku({ user, onExit }: GameProps) {
  const { state: save, save: persist, status: speicher } = useGameSave<WaudokuSave>(
    user.id,
    'waudoku',
    EMPTY,
  );

  const [zeigeHilfe, setZeigeHilfe] = useState(false);
  const [zeigeTutorial, setZeigeTutorial] = useState(false);
  const [zeigeStats, setZeigeStats] = useState(false);
  const [zeigeTiere, setZeigeTiere] = useState(false);
  const [blattBereit, setBlattBereit] = useState(false);
  const [blattZu, setBlattZu] = useState(false);
  const [effekt, setEffekt] = useState<Effekt | null>(null);
  const [leckerliWeg, setLeckerliWeg] = useState<{ index: number; nr: number } | null>(null);
  const [hinweis, setHinweis] = useState<{ hinweis: Hinweis; nr: number } | null>(null);
  /** Ein Feld, auf das per Doppeltipp ein Hund soll – er sitzt erst nach Bestätigung. */
  const [vorgemerkt, setVorgemerkt] = useState<number[]>([]);
  const [tippFrage, tippDruecken, tippVergessen] = useRueckfrage();
  const [aufgebenFrage, aufgebenDruecken, aufgebenVergessen] = useRueckfrage();

  const tier = tierVon(save.tier);
  const stufe = gueltigeStufe(save.stufe);
  const platz = save.plaetze?.[stufe];
  const erledigt = useMemo(() => erledigtVon(save, stufe), [save, stufe]);
  const raetsel = raetselVon(stufe, platz, erledigt);
  const partie = useMemo(() => partieVon(raetsel, platz), [raetsel, platz]);
  const { n, bereiche } = raetsel;
  const stats = statsVon(save.stats);

  const zustand = statusVon(raetsel, partie);
  const laeuft = zustand === 'laeuft' && speicher !== 'laden';
  const nummer = LISTEN[stufe].indexOf(raetsel) + 1;
  const folge = naechstesOffenes(stufe, erledigt, raetsel);
  /** Zu Ende, und es kommt keins mehr – statt von vorn zu beginnen, sagt das Spiel das. */
  const durchgespielt = zustand !== 'laeuft' && folge === null;
  const stufenName = STUFEN.find((s) => s.id === stufe)?.name;
  const wert = moeglichePunkte(raetsel, partie);

  const besetzteBereiche = useMemo(() => {
    const menge = new Set<number>();
    partie.zellen.forEach((z, feld) => z === HUND && menge.add(bereiche[feld]));
    return menge;
  }, [bereiche, partie.zellen]);

  /** Nach dem Ende: welcher fehlende Hund als wievielter auftaucht. */
  const aufdecken = useMemo(() => {
    const reihenfolge = new Map<number, number>();
    aufgedeckt(raetsel, partie).forEach((feld, i) => reihenfolge.set(feld, i));
    return reihenfolge;
  }, [raetsel, partie]);

  /** Welche Kanten eines Feldes eine Bereichsgrenze sind – die werden dick. */
  const raender = useMemo(() => randKlassen(bereiche, n), [bereiche, n]);

  const gesperrt = useMemo(() => blockiert(raetsel, partie.zellen), [raetsel, partie.zellen]);

  /**
   * Gedachte Hunde eines Tipps mit ihrer Nummer. Ihre Felder leuchten nicht
   * mit: Das Leuchten gehört den Feldern, auf die es im Schluss ankommt, und
   * sonst wäre nicht zu sehen, wo die Annahme sitzt.
   */
  const gedacht = useMemo(() => {
    const karte = new Map<number, string | null>();
    if (!hinweis) return karte;
    const felder = gedachteHunde(hinweis.hinweis);
    const nummeriert = hinweis.hinweis.art === 'annahme';
    felder.forEach((feld, i) => karte.set(feld, nummeriert ? GEDACHT_NR[i] : null));
    return karte;
  }, [hinweis]);
  const quelle = useMemo(
    () => new Set((hinweis?.hinweis.quelle ?? []).filter((feld) => !gedacht.has(feld))),
    [gedacht, hinweis],
  );
  const ziele = useMemo(() => new Set(hinweis ? hinweisZiele(hinweis.hinweis) : []), [hinweis]);

  // Das Ergebnisblatt kommt erst, wenn der Jubel oder das Aufdecken zu sehen war.
  const verzug = BLATT_VERZUG_MS + aufdecken.size * AUFDECKEN_MS;
  useEffect(() => {
    if (zustand === 'laeuft') {
      setBlattBereit(false);
      setBlattZu(false);
      return;
    }
    const timer = setTimeout(() => setBlattBereit(true), verzug);
    return () => clearTimeout(timer);
  }, [zustand, raetsel.id, verzug]);

  useEffect(() => {
    if (!effekt) return;
    const timer = setTimeout(() => setEffekt(null), effekt.freut ? FREUDE_MS : EFFEKT_MS);
    return () => clearTimeout(timer);
  }, [effekt]);

  const effektNr = useRef(0);
  const zeigen = (feld: number, art: Effekt['art'], freut = false) => {
    effektNr.current++;
    setEffekt({ feld, art, nr: effektNr.current, freut });
    if (art === 'falsch') navigator.vibrate?.(120);
  };

  const leckerliVerlieren = (uebrig: number) => {
    effektNr.current++;
    setLeckerliWeg({ index: uebrig, nr: effektNr.current });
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
          erledigt: geradeZuEnde
            ? { ...vorher.erledigt, [s]: [...erledigtVon(vorher, s), raetsel.id] }
            : vorher.erledigt,
          stats: geradeZuEnde ? merken(statsVorher, raetsel, neu) : statsVorher,
        };
      });
    },
    [persist, raetsel],
  );

  /**
   * Einfacher Tipp setzt oder nimmt ein ✕. Ein Doppeltipp merkt das Feld nur
   * vor – gesetzt oder entfernt wird der Hund erst mit dem Knopf darunter.
   * Ein Hund kann ein Leckerli kosten, und mit dem Daumen nebenbei gerät ein
   * Doppeltipp zu leicht aufs falsche Feld.
   *
   * Vormerken lassen sich mehrere Hunde – als Gedankenstütze, um eine Idee
   * durchzuspielen, bevor sie etwas kostet. Ein vorgemerktes Feld nimmt nur
   * einen weiteren Doppeltipp an; ein einfacher Tipp darauf tut nichts, damit
   * die Vormerkung nicht unter einem ✕ verschwindet.
   *
   * Der erste Tipp wirkt sofort – sonst fühlte sich jedes ✕ verzögert an.
   * Wird er zum Doppeltipp, wird er zurückgenommen.
   */
  const letzterTipp = useRef<{ feld: number; zeit: number; vorher: Partie } | null>(null);

  const feldTippen = (feld: number) => {
    if (!laeuft) return;
    // Endet ein Wisch auf seinem Startfeld, kommt danach noch ein Klick –
    // der würde das eben gesetzte ✕ gleich wieder umschalten.
    if (gewischt.current) {
      gewischt.current = false;
      return;
    }
    setHinweis(null);
    tippVergessen();
    aufgebenVergessen();

    const jetzt = performance.now();
    const letzter = letzterTipp.current;

    if (letzter && letzter.feld === feld && jetzt - letzter.zeit < DOPPELTIPP_MS) {
      letzterTipp.current = null;
      if (letzter.vorher !== partie) uebernehmen(letzter.vorher);
      setVorgemerkt((liste) =>
        liste.includes(feld) ? liste.filter((f) => f !== feld) : [...liste, feld],
      );
      return;
    }

    letzterTipp.current = { feld, zeit: jetzt, vorher: partie };
    if (vorgemerkt.includes(feld)) return;
    // Auf einem Hund oder einem Feld, das ein Hund ohnehin sperrt, hätte ein
    // ✕ keine Wirkung.
    if (gesperrt[feld]) return;
    const zug = kreuzTippen(raetsel, partie, feld);
    if (zug.ergebnis !== 'nichts') uebernehmen(zug.partie);
  };

  /**
   * Wischen kreuzt mehrere Felder auf einmal. Es beginnt erst, wenn der Finger
   * das Startfeld verlässt – bis dahin kann es noch ein Tipp oder Doppeltipp
   * werden, und die laufen weiter über `feldTippen`. Das Startfeld gibt vor,
   * was der ganze Wisch tut: Stand dort kein ✕, setzt er überall eins, sonst
   * nimmt er sie weg. Hin und her geschaltet wird dabei nichts.
   */
  const wisch = useRef<{ start: number; kreuz: boolean; aktiv: boolean; partie: Partie } | null>(
    null,
  );
  const gewischt = useRef(false);

  const feldUnter = (x: number, y: number): number | null => {
    const wert = document.elementFromPoint(x, y)?.closest('[data-feld]')?.getAttribute('data-feld');
    return wert ? Number(wert) : null;
  };

  const wischKreuzen = (feld: number) => {
    const w = wisch.current;
    // Felder, die ein Hund ohnehin sperrt, tragen schon ihr blasses ✕.
    // Vorgemerkte Hunde überstreicht der Wisch, ohne sie anzurühren.
    if (!w || gesperrt[feld] || vorgemerkt.includes(feld)) return;
    const neu = kreuzSetzen(raetsel, w.partie, feld, w.kreuz);
    if (neu === w.partie) return;
    w.partie = neu;
    uebernehmen(neu);
  };

  const wischBeginnen = (event: React.PointerEvent) => {
    gewischt.current = false;
    wisch.current = null;
    if (!laeuft) return;
    const start = feldUnter(event.clientX, event.clientY);
    if (start === null) return;
    wisch.current = {
      start,
      kreuz: partie.zellen[start] !== KREUZ,
      aktiv: false,
      partie,
    };
  };

  const wischZiehen = (event: React.PointerEvent) => {
    const w = wisch.current;
    if (!w || !laeuft) return;
    const feld = feldUnter(event.clientX, event.clientY);
    if (feld === null) return;

    if (!w.aktiv) {
      if (feld === w.start) return;
      w.aktiv = true;
      gewischt.current = true;
      letzterTipp.current = null;
      setHinweis(null);
      tippVergessen();
      aufgebenVergessen();
      wischKreuzen(w.start);
    }
    wischKreuzen(feld);
  };

  const wischBeenden = () => {
    wisch.current = null;
  };

  /**
   * Übernimmt alle Vormerkungen auf einmal: erst die Hunde, die weg sollen,
   * dann die neuen in der Reihenfolge, in der sie vorgemerkt wurden. Jeder
   * falsche kostet wie sonst ein Leckerli; endet das Rätsel dabei, verfallen
   * die übrigen.
   */
  const hundeBestaetigen = () => {
    if (vorgemerkt.length === 0 || !laeuft) return;
    const weg = vorgemerkt.filter((f) => partie.zellen[f] === HUND);
    const neu = vorgemerkt.filter((f) => partie.zellen[f] !== HUND);
    setVorgemerkt([]);
    letzterTipp.current = null;

    let stand = partie;
    let gezeigt: { feld: number; art: Effekt['art'] } | null = null;
    for (const feld of [...weg, ...neu]) {
      if (statusVon(raetsel, stand) !== 'laeuft') break;
      const zug = hundTippen(raetsel, stand, feld);
      // Nur ein Effekt hat Platz auf dem Brett – ein Fehler ist wichtiger als
      // ein Treffer.
      if (zug.ergebnis === 'gesetzt' && gezeigt?.art !== 'falsch') gezeigt = { feld, art: 'richtig' };
      if (zug.ergebnis === 'fehler') gezeigt = { feld, art: 'falsch' };
      stand = zug.partie;
    }

    // Nur selbst gesetzte Hunde freuen sich – einer vom Tipp hat ein Leckerli gekostet.
    if (gezeigt) zeigen(gezeigt.feld, gezeigt.art, true);
    if (stand.leben < partie.leben) leckerliVerlieren(stand.leben);
    uebernehmen(stand);
  };

  const tippNehmen = () => {
    setVorgemerkt([]);
    const gekauft = tippKaufen(raetsel, partie);
    if (!gekauft) return;
    letzterTipp.current = null;
    effektNr.current++;
    setHinweis({ hinweis: gekauft.hinweis, nr: effektNr.current });
    leckerliVerlieren(gekauft.partie.leben);
    const h = gekauft.hinweis;
    if (h.art === 'einzeln' || h.art === 'verraten') zeigen(h.hund, 'richtig');
    uebernehmen(gekauft.partie);
  };

  const aufgebenJetzt = () => {
    letzterTipp.current = null;
    setVorgemerkt([]);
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
    const h = schritt.hinweis;
    if (h.art === 'einzeln' || h.art === 'verraten') zeigen(h.hund, 'richtig');
    uebernehmen(schritt.partie);
  };

  const wegWaehlen = (weg: Loesungsweg) => {
    setBlattZu(true);
    setHinweis(null);
    const neu = loesungswegWaehlen(partie, weg);
    // Im Lernweg kommt der erste Schluss gleich mit, statt erst auf "Weiter"
    // zu warten.
    if (weg === 'schritte') lernWeiter(neu);
    else uebernehmen(neu);
  };

  const wechseln = (ziel: Schwierigkeit, raetselId: number | null) => {
    letzterTipp.current = null;
    setVorgemerkt([]);
    setEffekt(null);
    setHinweis(null);
    setZeigeStats(false);
    tippVergessen();
    aufgebenVergessen();
    persist((vorher) => {
      if (raetselId === null) return { ...vorher, stufe: ziel };
      // Die abgeleitete Liste alter Stände hängt am Platz – bevor der
      // weiterrückt, wird sie festgeschrieben.
      return {
        ...vorher,
        stufe: ziel,
        plaetze: { ...vorher.plaetze, [ziel]: { raetsel: raetselId, partie: null } },
        erledigt: { ...vorher.erledigt, [ziel]: [...erledigtVon(vorher, ziel)] },
      };
    });
  };

  const naechstes = () => {
    if (folge) wechseln(stufe, folge.id);
  };

  const gesetzt = partie.zellen.filter((z) => z === HUND).length;

  return (
    <div className="game wau">
      <header className="game-bar game-bar-raster">
        <button className="icon-button" onClick={onExit} aria-label="Zurück zum Launchpad">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Waudoku</strong>
          <span>
            {stufenName} · Rätsel {nummer} · {n}×{n}
          </span>
        </div>
        <div className="kopf-knoepfe">
          <RegelnKnopf onClick={() => setZeigeHilfe(true)} />
          <button className="icon-button" onClick={() => setZeigeStats(true)} aria-label="Statistik">
            📊
          </button>
        </div>
      </header>

      <div className="wau-anzeige">
        <div className="wau-zeile">
          <div className="wau-leben" aria-label={`${partie.leben} von ${LEBEN} Leckerlis übrig`}>
            {Array.from({ length: LEBEN }, (_, i) => (
              <span key={i} className="wau-leckerli-platz">
                <Leckerli voll={i < partie.leben} />
                {/* Das gerade verlorene Leckerli fällt noch sichtbar herunter. */}
                {leckerliWeg?.index === i && (
                  <span key={leckerliWeg.nr} className="wau-leckerli-weg">
                    <Leckerli voll />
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
          <button
            className="wau-tier-knopf"
            onClick={() => setZeigeTiere(true)}
            aria-label={`Tier wählen, gerade: ${tier.name}`}
          >
            <span>
              <TierKopf tier={tier.id} voll />
            </span>
          </button>
        </div>

        <div className="wau-marken" aria-label={`${gesetzt} von ${n} ${tier.dativ} gesetzt`}>
          {Array.from({ length: n }, (_, b) => {
            const neu = effekt?.art === 'richtig' && bereiche[effekt.feld] === b;
            return (
              <span
                key={neu ? `neu-${effekt.nr}` : b}
                className={`wau-marke${neu ? ' wau-marke-neu' : ''}`}
                style={{ '--farbe': `var(--wau-${b + 1})` } as CSSProperties}
              >
                <TierKopf tier={tier.id} voll={besetzteBereiche.has(b)} umriss />
              </span>
            );
          })}
        </div>
      </div>

      <div className="wau-brett">
        <div
          className={`wau-gitter${zustand === 'gewonnen' ? ' wau-gitter-gewonnen' : ''}`}
          style={{ '--n': n } as CSSProperties}
          onPointerDown={wischBeginnen}
          onPointerMove={wischZiehen}
          onPointerUp={wischBeenden}
          onPointerCancel={wischBeenden}
        >
          {partie.zellen.map((zelle, feld) => {
            const r = zeileVon(feld, n);
            const c = spalteVon(feld, n);
            const hier = effekt?.feld === feld ? effekt : null;
            const aufgedecktAls = aufdecken.get(feld);
            const klassen = ['wau-feld', raender[feld]];
            if (hier?.art === 'falsch') klassen.push('wau-feld-fehler');
            if (quelle.has(feld)) klassen.push('wau-feld-quelle');
            const vorgemerktHier = vorgemerkt.includes(feld);
            if (vorgemerktHier) klassen.push('wau-feld-vorgemerkt');

            let inhalt = null;
            if (aufgedecktAls !== undefined) {
              inhalt = (
                <span
                  className="wau-hund wau-hund-aufgedeckt"
                  style={{ '--folge': aufgedecktAls } as CSSProperties}
                >
                  <TierKopf tier={tier.id} voll />
                </span>
              );
            } else if (zelle === HUND) {
              const klasse =
                vorgemerktHier
                  ? ' wau-hund-wackelt'
                  : hier?.art === 'richtig'
                    ? ` wau-hund-neu${hier.freut ? ' wau-hund-freut' : ''}`
                    : '';
              inhalt = (
                <span className={`wau-hund${klasse}`}>
                  <TierKopf tier={tier.id} voll />
                </span>
              );
            } else if (vorgemerktHier) {
              inhalt = (
                <span className="wau-hund wau-hund-vorgemerkt">
                  <TierKopf tier={tier.id} voll />
                </span>
              );
            } else if (zelle === KREUZ) {
              const neu = hier?.art === 'falsch' || (hinweis && ziele.has(feld));
              inhalt = (
                <span
                  key={neu && hinweis ? `ziel-${hinweis.nr}` : 'kreuz'}
                  className={`wau-kreuz${
                    hier?.art === 'falsch' ? ' wau-kreuz-spaet' : neu ? ' wau-kreuz-tipp' : ''
                  }`}
                >
                  <Kreuz />
                </span>
              );
            } else if (gesperrt[feld]) {
              // Gesperrt durch einen Hund: ein ✕, das das Spiel selbst zieht.
              // Es ist blasser, damit man es von den eigenen unterscheidet.
              inhalt = (
                <span className="wau-kreuz wau-kreuz-auto">
                  <Kreuz />
                </span>
              );
            }

            return (
              <button
                key={hier ? `${feld}-${hier.nr}` : feld}
                className={klassen.join(' ')}
                style={
                  {
                    '--farbe': `var(--wau-${bereiche[feld] + 1})`,
                    '--verzug': `${(r + c) * 60}ms`,
                    // Jeder Hund döst in seinem eigenen Takt – sonst zuckten
                    // alle im selben Moment.
                    '--ruhe': `${((feld * 37) % 70) / 10}s`,
                  } as CSSProperties
                }
                data-feld={feld}
                onClick={() => feldTippen(feld)}
                disabled={!laeuft}
                aria-label={`Zeile ${r + 1}, Spalte ${c + 1}${
                  zelle === HUND || aufgedecktAls !== undefined
                    ? `: ${tier.name}`
                    : zelle === KREUZ || gesperrt[feld]
                      ? ': ausgeschlossen'
                      : ''
                }`}
              >
                {inhalt}
                {gedacht.has(feld) && (
                  <span key={`gedacht-${hinweis?.nr}`} className="wau-gedacht" aria-hidden="true">
                    <TierKopf tier={tier.id} voll />
                    {gedacht.get(feld) && (
                      <span className="wau-gedacht-nr">{gedacht.get(feld)}</span>
                    )}
                  </span>
                )}
                {hier?.art === 'richtig' && <Funken />}
                {hier?.art === 'falsch' && (
                  <span className="wau-geist" aria-hidden="true">
                    <TierKopf tier={tier.id} voll />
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
            {/* Fester Rahmen: Bestätigen-Knopf und Tipp dürfen das Brett nicht
                kleiner drücken. Ein Tipp verdrängt solange die Stufenwahl. */}
            <div className="wau-oben">
              {hinweis && vorgemerkt.length === 0 ? (
                <TippBox
                  key={hinweis.nr}
                  text={hinweisText(hinweis.hinweis, n, bereichName, tier)}
                  onZu={() => setHinweis(null)}
                />
              ) : (
                <>
                  <div className="wau-meldung">
                    {vorgemerkt.length > 0 ? (
                      <div className="wau-bestaetigen" role="group" aria-label={`${tier.mehrzahl} bestätigen`}>
                        <button className="button button-ghost" onClick={() => setVorgemerkt([])}>
                          Abbrechen
                        </button>
                        <button className="button wau-bestaetigen-ja" onClick={hundeBestaetigen}>
                          {bestaetigenText(vorgemerkt, partie.zellen, n, tier)}
                        </button>
                      </div>
                    ) : (
                      <p className="hint">
                        {partie.leben === 0
                          ? 'Kein Leckerli mehr – der nächste Fehler beendet das Rätsel.'
                          : mitTier(
                              'Tippen oder wischen setzt ✕ · Doppeltipp merkt {einen|eine} {Tier} vor',
                              tier,
                            )}
                      </p>
                    )}
                  </div>
                  <StufenWahl
                    stufen={STUFEN}
                    aktiv={stufe}
                    farbe="var(--wau-1)"
                    onWahl={(ziel) => wechseln(ziel, null)}
                  />
                </>
              )}
            </div>
            <div className="wau-leiste">
              <button
                className={`button button-ghost${tippFrage ? ' button-an' : ''}`}
                onClick={() => tippDruecken(tippNehmen)}
                disabled={!laeuft || partie.leben < 1}
              >
                {tippFrage ? 'Für 1 🦴 – sicher?' : '💡 Tipp · 1 🦴'}
              </button>
              <button
                className={`button ${aufgebenFrage ? 'button-warnung' : 'button-ghost'}`}
                onClick={() => aufgebenDruecken(aufgebenJetzt)}
                disabled={!laeuft}
              >
                {aufgebenFrage ? 'Wirklich aufgeben?' : 'Aufgeben'}
              </button>
            </div>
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
            {durchgespielt ? (
              <AllesGespielt anzahl={LISTEN[stufe].length} stufe={stufenName} />
            ) : (
              <button className="button button-ghost" onClick={naechstes}>
                Nächstes Rätsel
              </button>
            )}
          </>
        ) : zustand !== 'gewonnen' &&
          partie.loesungsweg === 'schritte' &&
          !lernwegFertig(raetsel, partie) ? (
          <>
            <div className="wau-oben wau-oben-lern">
              <TippBox
                key={hinweis?.nr ?? 'start'}
                text={
                  hinweis
                    ? hinweisText(hinweis.hinweis, n, bereichName, tier)
                    : 'Tippe auf „Weiter“ für den nächsten Schluss.'
                }
              />
            </div>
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
              <p className="hint">Alle {tier.mehrzahl} sitzen – so führt der Weg zur Lösung.</p>
            )}
            {durchgespielt ? (
              <>
                <AllesGespielt anzahl={LISTEN[stufe].length} stufe={stufenName} />
                <StufenWahl
                  stufen={STUFEN}
                  aktiv={stufe}
                  farbe="var(--wau-1)"
                  onWahl={(ziel) => wechseln(ziel, null)}
                />
              </>
            ) : (
              <div className="wau-leiste">
                <button className="button" onClick={naechstes}>
                  Nächstes Rätsel
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {speicher === 'fehler' && (
        <div className="save-warning">Spielstand konnte nicht gespeichert werden.</div>
      )}

      {(zustand === 'gewonnen' || (zustand !== 'laeuft' && partie.loesungsweg === null)) &&
        blattBereit &&
        !blattZu && (
        <div className="sheet-backdrop">
          <div className="sheet wau-ende">
            <FreudenTier tier={tier.id} traurig={zustand !== 'gewonnen'} />
            <h2>{ueberschrift(zustand, tier)}</h2>
            {zustand === 'gewonnen' ? (
              <>
                <p className="wau-punkte-gross">+{punkte(raetsel, partie)} Punkte</p>
                <p className="muted">{lob(partie, tier)}</p>
              </>
            ) : (
              <p className="muted">
                {zustand === 'verloren' ? 'Ein Fehler zu viel – diesmal' : 'Diesmal'} gibt es
                keine Punkte. Willst du sehen, wie es gegangen wäre? Schritt für Schritt erklärt
                jeder Schluss, warum er gilt.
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
              {durchgespielt ? (
                <AllesGespielt anzahl={LISTEN[stufe].length} stufe={stufenName} />
              ) : (
                <button
                  className={`button${zustand === 'gewonnen' ? '' : ' button-ghost'}`}
                  onClick={naechstes}
                >
                  Nächstes Rätsel
                </button>
              )}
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
        <Spielregeln titel="Waudoku" onClose={() => setZeigeHilfe(false)}>
          <Regeln
            tier={tier}
            onTutorial={() => {
              setZeigeHilfe(false);
              setZeigeTutorial(true);
            }}
          />
        </Spielregeln>
      )}

      {zeigeTutorial && <Tutorial tier={tier} onClose={() => setZeigeTutorial(false)} />}

      {zeigeTiere && (
        <TierWahl
          aktiv={tier}
          onWahl={(id) => persist((vorher) => ({ ...vorher, tier: id }))}
          onClose={() => setZeigeTiere(false)}
        />
      )}

      {zeigeStats && <StatsSheet stats={stats} onClose={() => setZeigeStats(false)} />}
    </div>
  );
}

/** Steht dort, wo sonst „Nächstes Rätsel“ wäre – von vorn anfangen gibt es nicht. */
function AllesGespielt({ anzahl, stufe }: { anzahl: number; stufe: string | undefined }) {
  return (
    <p className="wau-durch">
      🏆 Alle {anzahl} Rätsel in {stufe} gespielt.
      <span>Kommen neue dazu, geht es hier weiter.</span>
    </p>
  );
}

/** Beschriftung des Bestätigungsknopfs – bei einem Tier mit Feld, sonst gezählt. */
function bestaetigenText(vorgemerkt: number[], zellen: Zelle[], n: number, tier: Tier): string {
  const weg = vorgemerkt.filter((f) => zellen[f] === HUND).length;
  const neu = vorgemerkt.length - weg;
  if (neu === 0) return weg === 1 ? `${tier.name} entfernen` : `${weg} ${tier.mehrzahl} entfernen`;
  if (weg > 0) return `${tier.emoji} ${neu} setzen · ${weg} entfernen`;
  if (neu > 1) return `${tier.emoji} ${neu} ${tier.mehrzahl} setzen`;
  const feld = vorgemerkt[0];
  return `${tier.emoji} ${tier.name} setzen · Z${zeileVon(feld, n) + 1} S${spalteVon(feld, n) + 1}`;
}

function ueberschrift(zustand: Status, tier: Tier): string {
  if (zustand === 'gewonnen') return `${tier.ruf} Geschafft!`;
  if (zustand === 'verloren') return 'Alle Leckerlis weg';
  return 'Aufgegeben';
}

function lob(partie: Partie, tier: Tier): string {
  if (partie.leben === LEBEN) {
    return mitTier('Ohne einen einzigen Fehler. {Braver|Brave} {Tier}!', tier);
  }
  const rest =
    partie.leben === 0
      ? 'keinem Leckerli'
      : partie.leben === 1
        ? 'einem Leckerli'
        : `${partie.leben} Leckerlis`;
  return `Mit ${rest} übrig gelöst.`;
}

/* ------------------------------------------------------------------ *
 * Bilder                                                              *
 * ------------------------------------------------------------------ */

/** Ein Hundekeks in Knochenform. */
function Leckerli({ voll }: { voll: boolean }) {
  return (
    <svg
      viewBox="0 0 48 24"
      className={`wau-leckerli${voll ? '' : ' wau-leckerli-leer'}`}
      aria-hidden="true"
    >
      <circle cx="8" cy="7" r="6" />
      <circle cx="8" cy="17" r="6" />
      <circle cx="40" cy="7" r="6" />
      <circle cx="40" cy="17" r="6" />
      <rect x="8" y="5.5" width="32" height="13" rx="4" />
      <circle className="wau-krume" cx="18" cy="11" r="1.2" />
      <circle className="wau-krume" cx="26" cy="14" r="1.2" />
      <circle className="wau-krume" cx="32" cy="10" r="1.2" />
    </svg>
  );
}

/** Kleine Herzen und Sterne, die aus einem richtig gesetzten Hund springen. */
function Funken() {
  const teile = ['♥', '★', '♥', '✦', '♥', '★', '♥', '✦'];
  return (
    <span className="wau-funken" aria-hidden="true">
      <span className="wau-ring" />
      {teile.map((zeichen, i) => (
        <span
          key={i}
          className={`wau-funke wau-funke-${i % 4}`}
          style={{ '--winkel': `${i * 45 + 22}deg` } as CSSProperties}
        >
          {zeichen}
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Blätter                                                             *
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Blätter                                                             *
 * ------------------------------------------------------------------ */

/** Die Wahl gilt sofort; das angetippte Tier führt dabei vor, wie es sich freut. */
function TierWahl({
  aktiv,
  onWahl,
  onClose,
}: {
  aktiv: Tier;
  onWahl: (id: TierId) => void;
  onClose: () => void;
}) {
  const [freut, setFreut] = useState<{ id: TierId; nr: number } | null>(null);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-label="Tier wählen"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Welches Tier?</h2>
        <div className="wau-tierwahl">
          {TIERE.map((t) => {
            const hier = freut?.id === t.id;
            return (
              <button
                key={t.id}
                className={`wau-tierwahl-tier${t.id === aktiv.id ? ' wau-tierwahl-aktiv' : ''}`}
                aria-pressed={t.id === aktiv.id}
                onClick={() => {
                  setFreut((vorher) => ({ id: t.id, nr: (vorher?.nr ?? 0) + 1 }));
                  onWahl(t.id);
                }}
              >
                <span
                  key={hier ? freut.nr : 'ruhig'}
                  className={`wau-hund${hier ? ' wau-hund-neu wau-hund-freut' : ''}`}
                >
                  <TierKopf tier={t.id} voll />
                </span>
                {t.name}
              </button>
            );
          })}
        </div>
        <div className="sheet-actions">
          <button className="button" onClick={onClose}>
            Fertig
          </button>
        </div>
      </div>
    </div>
  );
}

function StatsSheet({ stats, onClose }: { stats: WaudokuStats; onClose: () => void }) {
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

function Regeln({ tier, onTutorial }: { tier: Tier; onTutorial: () => void }) {
  const t = (text: string) => mitTier(text, tier);
  return (
    <>
      <p>{t('Setze in das Gitter so viele {Tiere}, wie es Zeilen hat.')}</p>
      <ul>
        <li>{t('In jedem farbigen Bereich sitzt genau {ein|eine} {Tier}.')}</li>
        <li>{t('In jeder Zeile und jeder Spalte ebenso genau {einer|eine}.')}</li>
        <li>
          {t(
            '{Tiere} berühren sich nicht – weder nebeneinander noch über Eck. Rund um ' +
              '{einen|eine} {Tier} sind alle acht Nachbarfelder frei.',
          )}
        </li>
        <li>Jedes Rätsel hat genau eine Lösung und geht ohne Raten auf.</li>
      </ul>

      <button className="button tutorial-knopf" onClick={onTutorial}>
        🎓 Kniffe lernen – mit Beispielen
      </button>

      <h3>Bedienung</h3>
      <ul>
        <li>Einmal tippen setzt ein ✕ für „hier sicher nicht“ – nochmal tippen nimmt es weg.</li>
        <li>
          {t(
            'Über mehrere Felder wischen kreuzt sie alle auf einmal. Beginnst du auf einem ' +
              '✕, nimmt der Wisch die ✕ stattdessen weg. {Tiere} bleiben dabei, wo sie sind.',
          )}
        </li>
        <li>
          {t(
            'Doppelt tippen merkt {einen|eine} {Tier} vor. Du kannst mehrere vormerken, um ' +
              'eine Idee durchzuspielen – sie kosten nichts. Gesetzt werden sie alle zusammen ' +
              'mit „{Tiere} setzen“ unter dem Brett; „Abbrechen“ nimmt alle Vormerkungen ' +
              'wieder weg.',
          )}
        </li>
        <li>
          {t(
            'Ein zweiter Doppeltipp auf {einen vorgemerkten|eine vorgemerkte} {Tier} nimmt ' +
              'nur {diesen|diese} zurück. Genauso merkst du {einen gesetzten|eine gesetzte} ' +
              '{Tier} zum Entfernen vor.',
          )}
        </li>
        <li>
          {t(
            '{Ein|Eine} {Tier} sperrt {seine|ihre} Zeile, {seine|ihre} Spalte, ' +
              '{seinen|ihren} Bereich und die acht Felder rundherum. Diese Felder bekommen ' +
              'automatisch ein blasses ✕.',
          )}
        </li>
        <li>{t('Die Köpfe oben zeigen, welcher Bereich schon {seinen|seine} {Tier} hat.')}</li>
      </ul>

      <h3>Leckerlis und Punkte</h3>
      <ul>
        <li>
          Ein gelöstes Rätsel bringt {PUNKTE.leicht} Punkte auf Leicht, {PUNKTE.mittel} auf Mittel
          und {PUNKTE.schwer} auf Schwer. Für die Bestenliste wird alles zusammengezählt.
        </li>
        <li>
          Du hast drei Leckerlis 🦴. Jedes verlorene kostet ein Viertel der Punkte – auf Leicht
          also {abzugJeLeben('leicht')}.
        </li>
        <li>
          {t(
            '{Ein|Eine} {Tier} an falscher Stelle kostet ein Leckerli, das Feld bekommt ein ' +
              '✕. Ohne Leckerli darfst du weiterspielen, aber der nächste Fehler beendet das ' +
              'Rätsel ohne Punkte.',
          )}
        </li>
        <li>Aufgeben geht jederzeit, bringt aber ebenfalls keine Punkte.</li>
        <li>
          {t(
            'Endet ein Rätsel ohne Sieg, wählst du: alle fehlenden {Tiere} auf einmal ' +
              'aufdecken, oder Schritt für Schritt zur Lösung – jeder Schluss mit Erklärung, ' +
              'wie bei einem Tipp, nur kostenlos.',
          )}
        </li>
      </ul>

      <h3>Tipps</h3>
      <ul>
        <li>
          {t(
            'Ein Tipp kostet ein Leckerli. Er zeigt den nächsten einfachen Schluss, erklärt ' +
              'ihn und trägt ihn gleich ein – meist ein paar ✕, manchmal {einen|eine} {Tier}.',
          )}
        </li>
        <li>Die Felder, aus denen der Schluss folgt, leuchten auf dem Brett.</li>
        <li>
          {t(
            'Geht der Schluss von {einem|einer} {Tier} aus, {der|die} nur gedacht ist ' +
              '(„säße hier {einer|eine}, …“), steht dort {ein blasser, gestrichelt ' +
              'umrandeter|eine blasse, gestrichelt umrandete} {Tier}. Zieht {er|sie} weitere ' +
              'nach sich, sind sie nummeriert wie im Text: ①, ②, …',
          )}
        </li>
        <li>
          {t(
            'Steht irgendwo ein ✕ auf einem Feld, auf das {ein|eine} {Tier} gehört, nimmt ' +
              'der Tipp es zuerst weg.',
          )}
        </li>
      </ul>

      <h3>Für den Anfang</h3>
      <ul>
        <li>
          {t(
            'Liegt ein Bereich ganz in einer Zeile, gehört deren {Tier} ihm – der Rest der ' +
              'Zeile bekommt ein ✕.',
          )}
        </li>
        <li>
          {t(
            'Würde {ein|eine} {Tier} auf einem Feld einen ganzen Bereich zusperren, kann ' +
              '{er|sie} dort nicht sitzen.',
          )}
        </li>
        <li>
          {t(
            'Auf Schwer hilft manchmal nur eine Annahme: Was wäre, wenn hier {ein|eine} ' +
              '{Tier} säße? Folgt daraus nach ein, zwei erzwungenen {Tieren} ein leerer ' +
              'Bereich, bekommt das Feld ein ✕.',
          )}
        </li>
      </ul>

      <p className="muted">
        Leicht, Mittel und Schwer merken sich jeweils ihr eigenes Rätsel.
      </p>
    </>
  );
}
