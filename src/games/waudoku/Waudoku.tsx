import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { GameProps } from '../registry';
import { useGameSave } from '../../lib/useGameSave';
import { RegelnKnopf, Spielregeln } from '../../components/Spielregeln';
import {
  HUND,
  KREUZ,
  LEBEN,
  TIPPS,
  blockiert,
  hundTippen,
  kreuzTippen,
  neuePartie,
  partieLaden,
  spalteVon,
  status as statusVon,
  tippen,
  zeileVon,
  type Daten,
  type Partie,
  type Raetsel,
  type Schwierigkeit,
  type Status,
} from './logic';
import raetselJson from './raetsel.json';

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

export interface WaudokuStats {
  gespielt: number;
  geloest: number;
  /** Gelöst, ohne ein Leckerli zu verlieren und ohne Tipp. */
  makellos: number;
  serie: number;
  besteSerie: number;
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
  stats: WaudokuStats;
}

const LEERE_STATS: WaudokuStats = { gespielt: 0, geloest: 0, makellos: 0, serie: 0, besteSerie: 0 };

const EMPTY: WaudokuSave = { stufe: 'leicht', plaetze: {}, stats: LEERE_STATS };

const gueltigeStufe = (wert: unknown): Schwierigkeit =>
  STUFEN.some((s) => s.id === wert) ? (wert as Schwierigkeit) : 'leicht';

/** Das Rätsel eines Platzes; fehlt es nach neu erzeugten Daten, das erste der Stufe. */
function raetselVon(stufe: Schwierigkeit, platz: Platz | undefined): Raetsel {
  const liste = LISTEN[stufe];
  return liste.find((r) => r.id === platz?.raetsel) ?? liste[0];
}

function partieVon(raetsel: Raetsel, platz: Platz | undefined): Partie {
  return platz?.raetsel === raetsel.id ? partieLaden(raetsel, platz.partie) : neuePartie(raetsel);
}

function merken(stats: WaudokuStats, ende: Status, partie: Partie): WaudokuStats {
  const gewonnen = ende === 'gewonnen';
  const serie = gewonnen ? stats.serie + 1 : 0;
  return {
    gespielt: stats.gespielt + 1,
    geloest: stats.geloest + (gewonnen ? 1 : 0),
    makellos:
      stats.makellos + (gewonnen && partie.leben === LEBEN && partie.tipps === 0 ? 1 : 0),
    serie,
    besteSerie: Math.max(stats.besteSerie, serie),
  };
}

type Effekt = { feld: number; art: 'richtig' | 'falsch'; nr: number };

export function Waudoku({ user, onExit }: GameProps) {
  const { state: save, save: persist, status: speicher } = useGameSave<WaudokuSave>(
    user.id,
    'waudoku',
    EMPTY,
  );

  const [zeigeHilfe, setZeigeHilfe] = useState(false);
  const [zeigeStats, setZeigeStats] = useState(false);
  const [blattBereit, setBlattBereit] = useState(false);
  const [blattZu, setBlattZu] = useState(false);
  const [effekt, setEffekt] = useState<Effekt | null>(null);

  const stufe = gueltigeStufe(save.stufe);
  const platz = save.plaetze?.[stufe];
  const raetsel = raetselVon(stufe, platz);
  const partie = useMemo(() => partieVon(raetsel, platz), [raetsel, platz]);
  const { n, bereiche } = raetsel;
  const stats = save.stats ?? LEERE_STATS;

  const zustand = statusVon(raetsel, partie);
  const laeuft = zustand === 'laeuft' && speicher !== 'laden';
  const nummer = LISTEN[stufe].indexOf(raetsel) + 1;

  const gesperrt = useMemo(() => blockiert(raetsel, partie.zellen), [raetsel, partie.zellen]);
  const besetzteBereiche = useMemo(() => {
    const menge = new Set<number>();
    partie.zellen.forEach((z, feld) => z === HUND && menge.add(bereiche[feld]));
    return menge;
  }, [bereiche, partie.zellen]);

  /** Welche Kanten eines Feldes eine Bereichsgrenze sind – die werden dick. */
  const raender = useMemo(
    () =>
      bereiche.map((b, feld) => {
        const r = zeileVon(feld, n);
        const c = spalteVon(feld, n);
        const klassen: string[] = [];
        if (r > 0 && bereiche[feld - n] !== b) klassen.push('wau-rand-o');
        if (r < n - 1 && bereiche[feld + n] !== b) klassen.push('wau-rand-u');
        if (c > 0 && bereiche[feld - 1] !== b) klassen.push('wau-rand-l');
        if (c < n - 1 && bereiche[feld + 1] !== b) klassen.push('wau-rand-r');
        return klassen.join(' ');
      }),
    [bereiche, n],
  );

  // Das Ergebnisblatt kommt mit etwas Verzug, damit man den Jubel sieht.
  useEffect(() => {
    if (zustand === 'laeuft') {
      setBlattBereit(false);
      setBlattZu(false);
      return;
    }
    const timer = setTimeout(() => setBlattBereit(true), BLATT_VERZUG_MS);
    return () => clearTimeout(timer);
  }, [zustand, raetsel.id]);

  useEffect(() => {
    if (!effekt) return;
    const timer = setTimeout(() => setEffekt(null), 900);
    return () => clearTimeout(timer);
  }, [effekt]);

  const effektNr = useRef(0);
  const zeigen = (feld: number, art: Effekt['art']) => {
    effektNr.current++;
    setEffekt({ feld, art, nr: effektNr.current });
    if (art === 'falsch') navigator.vibrate?.(120);
  };

  /** Schreibt die neue Partie weg und zählt ein Ende genau einmal mit. */
  const uebernehmen = useCallback(
    (neu: Partie) => {
      persist((vorher) => {
        const s = gueltigeStufe(vorher.stufe);
        const alt = partieVon(raetsel, vorher.plaetze?.[s]);
        const ende = statusVon(raetsel, neu);
        const statsVorher = vorher.stats ?? LEERE_STATS;
        return {
          ...vorher,
          stufe: s,
          plaetze: { ...vorher.plaetze, [s]: { raetsel: raetsel.id, partie: neu } },
          stats:
            statusVon(raetsel, alt) === 'laeuft' && ende !== 'laeuft'
              ? merken(statsVorher, ende, neu)
              : statsVorher,
        };
      });
    },
    [persist, raetsel],
  );

  /**
   * Einfacher Tipp setzt oder nimmt ein ✕, Doppeltipp setzt oder nimmt einen
   * Hund. Der erste Tipp wirkt sofort – sonst fühlte sich jedes ✕ verzögert
   * an. Kommt der zweite, wird der erste zurückgenommen und der Hund gesetzt.
   */
  const letzterTipp = useRef<{ feld: number; zeit: number; vorher: Partie } | null>(null);

  const feldTippen = (feld: number) => {
    if (!laeuft) return;
    const jetzt = performance.now();
    const letzter = letzterTipp.current;

    if (letzter && letzter.feld === feld && jetzt - letzter.zeit < DOPPELTIPP_MS) {
      letzterTipp.current = null;
      const zug = hundTippen(raetsel, letzter.vorher, feld);
      if (zug.ergebnis === 'gesetzt') zeigen(feld, 'richtig');
      if (zug.ergebnis === 'fehler') zeigen(feld, 'falsch');
      uebernehmen(zug.partie);
      return;
    }

    letzterTipp.current = { feld, zeit: jetzt, vorher: partie };
    const zug = kreuzTippen(raetsel, partie, feld);
    if (zug.ergebnis !== 'nichts') uebernehmen(zug.partie);
  };

  const tippNehmen = () => {
    if (!laeuft) return;
    const zug = tippen(raetsel, partie);
    if (zug.ergebnis !== 'gesetzt') return;
    const feld = zug.partie.zellen.findIndex((z, f) => z === HUND && partie.zellen[f] !== HUND);
    zeigen(feld, 'richtig');
    uebernehmen(zug.partie);
  };

  const wechseln = (ziel: Schwierigkeit, raetselId: number | null) => {
    letzterTipp.current = null;
    setEffekt(null);
    setZeigeStats(false);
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

  const nochmal = () => wechseln(stufe, raetsel.id);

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
            {STUFEN.find((s) => s.id === stufe)?.name} · Rätsel {nummer} · {n}×{n}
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
        <div className="wau-leben" aria-label={`${partie.leben} von ${LEBEN} Leckerlis übrig`}>
          {Array.from({ length: LEBEN }, (_, i) => (
            <span key={i} className="wau-leckerli-platz">
              <Leckerli voll={i < partie.leben} />
              {/* Das gerade verlorene Leckerli fällt noch sichtbar herunter. */}
              {effekt?.art === 'falsch' && i === partie.leben && (
                <span key={effekt.nr} className="wau-leckerli-weg">
                  <Leckerli voll />
                </span>
              )}
            </span>
          ))}
        </div>

        <div className="wau-marken" aria-label={`${gesetzt} von ${n} Hunden gesetzt`}>
          {Array.from({ length: n }, (_, b) => {
            const neu = effekt?.art === 'richtig' && bereiche[effekt.feld] === b;
            return (
              <span
                key={neu ? `neu-${effekt.nr}` : b}
                className={`wau-marke${neu ? ' wau-marke-neu' : ''}`}
                style={{ '--farbe': `var(--wau-${b + 1})` } as CSSProperties}
              >
                <HundKopf voll={besetzteBereiche.has(b)} umriss />
              </span>
            );
          })}
        </div>
      </div>

      <div className="wau-brett">
        <div
          className={`wau-gitter${zustand === 'gewonnen' ? ' wau-gitter-gewonnen' : ''}${
            zustand === 'verloren' ? ' wau-gitter-verloren' : ''
          }`}
          style={{ '--n': n } as CSSProperties}
        >
          {partie.zellen.map((zelle, feld) => {
            const r = zeileVon(feld, n);
            const c = spalteVon(feld, n);
            const hier = effekt?.feld === feld ? effekt : null;
            const klassen = ['wau-feld', raender[feld]];
            if (hier?.art === 'falsch') klassen.push('wau-feld-fehler');

            return (
              <button
                key={hier ? `${feld}-${hier.nr}` : feld}
                className={klassen.join(' ')}
                style={
                  {
                    '--farbe': `var(--wau-${bereiche[feld] + 1})`,
                    '--verzug': `${(r + c) * 60}ms`,
                  } as CSSProperties
                }
                onClick={() => feldTippen(feld)}
                disabled={!laeuft}
                aria-label={`Zeile ${r + 1}, Spalte ${c + 1}${
                  zelle === HUND ? ': Hund' : zelle === KREUZ ? ': ausgeschlossen' : ''
                }`}
              >
                {zelle === HUND ? (
                  <span className={`wau-hund${hier?.art === 'richtig' ? ' wau-hund-neu' : ''}`}>
                    <HundKopf voll />
                  </span>
                ) : zelle === KREUZ ? (
                  <span className={`wau-kreuz${hier?.art === 'falsch' ? ' wau-kreuz-spaet' : ''}`}>
                    ✕
                  </span>
                ) : gesperrt[feld] ? (
                  <span className="wau-punkt" aria-hidden="true" />
                ) : null}

                {hier?.art === 'richtig' && <Funken />}
                {hier?.art === 'falsch' && (
                  <span className="wau-geist" aria-hidden="true">
                    <HundKopf voll />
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
            <p className="hint">Tippen setzt ein ✕ · Doppeltipp setzt einen Hund</p>
            <div className="wau-leiste">
              <div className="wau-stufen" role="group" aria-label="Schwierigkeit">
                {STUFEN.map((s) => (
                  <button
                    key={s.id}
                    className={`wau-stufe${s.id === stufe ? ' wau-stufe-an' : ''}`}
                    onClick={() => s.id !== stufe && wechseln(s.id, null)}
                    aria-pressed={s.id === stufe}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
              <button
                className="button button-ghost"
                onClick={tippNehmen}
                disabled={!laeuft || partie.tipps >= TIPPS}
              >
                Tipp ({TIPPS - partie.tipps})
              </button>
            </div>
          </>
        ) : (
          <div className="wau-leiste">
            {zustand === 'verloren' && (
              <button className="button" onClick={nochmal}>
                Nochmal versuchen
              </button>
            )}
            <button
              className={`button${zustand === 'verloren' ? ' button-ghost' : ''}`}
              onClick={naechstes}
            >
              Nächstes Rätsel
            </button>
          </div>
        )}
      </div>

      {speicher === 'fehler' && (
        <div className="save-warning">Spielstand konnte nicht gespeichert werden.</div>
      )}

      {zustand !== 'laeuft' && blattBereit && !blattZu && (
        <div className="sheet-backdrop">
          <div className="sheet wau-ende">
            <FreudenHund traurig={zustand === 'verloren'} />
            {zustand === 'gewonnen' ? (
              <>
                <h2>Wuff! Geschafft!</h2>
                <p className="muted">{lob(partie)}</p>
              </>
            ) : (
              <>
                <h2>Alle Leckerlis weg</h2>
                <p className="muted">Der Hund wartet – versuch es gleich noch einmal.</p>
              </>
            )}
            <div className="sheet-actions">
              {zustand === 'verloren' && (
                <button className="button" onClick={nochmal}>
                  Nochmal versuchen
                </button>
              )}
              <button
                className={`button${zustand === 'verloren' ? ' button-ghost' : ''}`}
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
        <Spielregeln titel="Waudoku" onClose={() => setZeigeHilfe(false)}>
          <Regeln />
        </Spielregeln>
      )}

      {zeigeStats && <StatsSheet stats={stats} onClose={() => setZeigeStats(false)} />}
    </div>
  );
}

function lob(partie: Partie): string {
  if (partie.tipps > 0) return 'Mit ein bisschen Hilfe – alle Hunde sitzen.';
  if (partie.leben === LEBEN) return 'Ohne einen einzigen Fehler. Braver Hund!';
  const rest = partie.leben === 1 ? 'einem Leckerli' : `${partie.leben} Leckerlis`;
  return `Mit ${rest} übrig gelöst.`;
}

/* ------------------------------------------------------------------ *
 * Bilder                                                              *
 * ------------------------------------------------------------------ */

/**
 * Ein Hundekopf. `umriss` ist die Form für die Leiste oben: voll in der Farbe
 * seines Bereichs, sonst nur als Linie. Auf dem Brett hat er Fellfarben.
 */
function HundKopf({ voll, umriss = false }: { voll: boolean; umriss?: boolean }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={`wau-kopf${umriss ? ' wau-kopf-marke' : ''}${voll ? ' wau-kopf-voll' : ''}`}
      aria-hidden="true"
    >
      <ellipse className="wau-ohr" cx="9" cy="17" rx="5.5" ry="10" transform="rotate(18 9 17)" />
      <ellipse className="wau-ohr" cx="31" cy="17" rx="5.5" ry="10" transform="rotate(-18 31 17)" />
      <circle className="wau-fell" cx="20" cy="21" r="13" />
      <ellipse className="wau-schnauze" cx="20" cy="27" rx="7.5" ry="5.5" />
      <circle className="wau-auge" cx="15" cy="19" r="1.9" />
      <circle className="wau-auge" cx="25" cy="19" r="1.9" />
      <ellipse className="wau-nase" cx="20" cy="24.6" rx="2.8" ry="2" />
    </svg>
  );
}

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

/**
 * Der Hund auf dem Ergebnisblatt. Gewonnen hüpft er, wedelt und schleckt;
 * verloren lässt er Ohren und Schwanz hängen.
 */
function FreudenHund({ traurig }: { traurig: boolean }) {
  return (
    <div className={`wau-freude${traurig ? ' wau-freude-traurig' : ''}`} aria-hidden="true">
      {!traurig && (
        <div className="wau-herzen">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} style={{ '--i': i } as CSSProperties}>
              ♥
            </span>
          ))}
        </div>
      )}
      <svg viewBox="0 0 200 170" className="wau-freude-hund">
        <ellipse className="wau-schatten" cx="100" cy="160" rx="60" ry="7" />
        <g className="wau-koerper-gruppe">
          <path
            className="wau-schwanz wau-fell-strich"
            d="M150 105 C 168 98, 172 80, 166 66"
            fill="none"
            strokeWidth="11"
            strokeLinecap="round"
          />
          <rect className="wau-fell" x="62" y="128" width="16" height="28" rx="8" />
          <rect className="wau-fell" x="128" y="128" width="16" height="28" rx="8" />
          <ellipse className="wau-fell" cx="110" cy="112" rx="46" ry="32" />
          <ellipse className="wau-schnauze" cx="102" cy="120" rx="22" ry="16" />
          <rect className="wau-fell" x="80" y="132" width="16" height="25" rx="8" />
          <rect className="wau-fell" x="112" y="132" width="16" height="25" rx="8" />
          <path className="wau-halsband" d="M60 98 Q 82 112 104 96" fill="none" strokeWidth="7" strokeLinecap="round" />
          <circle className="wau-marke-anhaenger" cx="82" cy="108" r="5" />

          <g className="wau-kopf-gruppe">
            <ellipse className="wau-ohr wau-ohr-links" cx="52" cy="52" rx="13" ry="24" />
            <ellipse className="wau-ohr wau-ohr-rechts" cx="112" cy="52" rx="13" ry="24" />
            <circle className="wau-fell" cx="82" cy="62" r="34" />
            <ellipse className="wau-schnauze" cx="82" cy="78" rx="19" ry="14" />
            <ellipse className="wau-backe" cx="58" cy="74" rx="6" ry="4" />
            <ellipse className="wau-backe" cx="106" cy="74" rx="6" ry="4" />
            {traurig ? (
              <>
                <circle className="wau-auge" cx="70" cy="58" r="4" />
                <circle className="wau-auge" cx="94" cy="58" r="4" />
                <path className="wau-strich" d="M62 49 L 74 46 M90 46 L 102 49" fill="none" strokeWidth="3" strokeLinecap="round" />
                <path className="wau-strich" d="M74 90 Q 82 85 90 90" fill="none" strokeWidth="3" strokeLinecap="round" />
              </>
            ) : (
              <>
                {/* Zugekniffene Augen – so sieht ein Hund aus, der sich freut. */}
                <path className="wau-strich" d="M63 59 Q 70 51 77 59" fill="none" strokeWidth="4" strokeLinecap="round" />
                <path className="wau-strich" d="M87 59 Q 94 51 101 59" fill="none" strokeWidth="4" strokeLinecap="round" />
                <path className="wau-zunge" d="M75 86 Q 75 102 82 102 Q 89 102 89 86 Z" />
                <path className="wau-strich" d="M70 84 Q 82 92 94 84" fill="none" strokeWidth="3" strokeLinecap="round" />
              </>
            )}
            <ellipse className="wau-nase" cx="82" cy="72" rx="7" ry="5" />
          </g>
        </g>
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Blätter                                                             *
 * ------------------------------------------------------------------ */

function StatsSheet({ stats, onClose }: { stats: WaudokuStats; onClose: () => void }) {
  const quote = stats.gespielt ? Math.round((stats.geloest / stats.gespielt) * 100) : 0;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(event) => event.stopPropagation()}>
        <h2>Statistik</h2>
        <div className="stat-row">
          <Stat label="Gespielt" value={stats.gespielt} />
          <Stat label="Gelöst" value={`${quote}%`} />
          <Stat label="Fehlerfrei" value={stats.makellos} />
          <Stat label="Serie" value={stats.serie} />
        </div>
        <p className="hint">Beste Serie: {stats.besteSerie}</p>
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
      <p>Setze in das Gitter so viele Hunde, wie es Zeilen hat.</p>
      <ul>
        <li>In jedem farbigen Bereich sitzt genau ein Hund.</li>
        <li>In jeder Zeile und jeder Spalte ebenso genau einer.</li>
        <li>
          Hunde berühren sich nicht – weder nebeneinander noch über Eck. Rund um einen Hund sind
          alle acht Nachbarfelder frei.
        </li>
        <li>Jedes Rätsel hat genau eine Lösung und geht ohne Raten auf.</li>
      </ul>

      <h3>Bedienung</h3>
      <ul>
        <li>Einmal tippen setzt ein ✕ für „hier sicher nicht“ – nochmal tippen nimmt es weg.</li>
        <li>Doppelt tippen setzt einen Hund, doppelt tippen auf einen Hund nimmt ihn wieder weg.</li>
        <li>
          Ein Hund an falscher Stelle kostet ein Leckerli 🦴, und das Feld bekommt ein ✕. Sind alle
          drei weg, ist das Rätsel verloren.
        </li>
        <li>Punkte zeigen Felder, die durch gesetzte Hunde ohnehin ausscheiden.</li>
        <li>Die Köpfe oben zeigen, welcher Bereich schon seinen Hund hat.</li>
      </ul>

      <h3>Für den Anfang</h3>
      <ul>
        <li>Ein Bereich mit nur einem Feld: Dort sitzt der Hund.</li>
        <li>
          Liegt ein Bereich ganz in einer Zeile, gehört deren Hund ihm – der Rest der Zeile bekommt
          ein ✕.
        </li>
      </ul>

      <p className="muted">
        Ein Tipp pro Rätsel setzt einen Hund für dich. Leicht, Mittel und Schwer merken sich jeweils
        ihr eigenes Rätsel.
      </p>
    </>
  );
}
