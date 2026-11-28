import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { RegelnKnopf, Spielregeln } from '../../components/Spielregeln';
import type { Wuerfel, Zugstand } from './wuerfel';

/**
 * Bausteine der Oberfläche, die alle Spiele der „Ganz schön clever“-Reihe
 * teilen: Kopfzeile, Würfelbühne, Tisch, Füchse, Rückfragen. Die Bereiche
 * des Blattes und die Zugregeln bringt jedes Spiel selbst mit.
 *
 * Würfel werden über ihre Farbe als Klasse `wuerfel-<farbe>` eingefärbt; die
 * Farben stehen in `styles.css`.
 */

/** Was Start- und Endkarte von einer Wertung brauchen. */
export interface Wertung {
  gesamt: number;
  fuechse: number;
  titel: string;
}

// ------------------------------------------------------------- Kopfzeile

/**
 * Die Kopfzeile hält das Regelblatt selbst: Die Clever-Spiele haben keine
 * Tastaturbedienung, die davon wissen müsste, und so steht es in jeder
 * Ansicht bereit – vor, während und nach der Partie.
 */
export function Kopf({
  titel,
  runden,
  runde,
  phase,
  wurf,
  regeln,
  onExit,
  onAufgeben,
}: {
  titel: string;
  runden: number;
  runde: number | null;
  phase?: string;
  wurf?: number;
  regeln: ReactNode;
  onExit: () => void;
  /** Nur gesetzt, solange eine Partie läuft. */
  onAufgeben?: () => void;
}) {
  const [zeigeRegeln, setZeigeRegeln] = useState(false);

  return (
    <>
      <header className="game-bar game-bar-clever">
        {/* Der Regelknopf steht links neben dem Zurück-Pfeil: Rechts liegt schon
            „Aufgeben“, und beide Seiten zusammen ließen dem Titel sonst zu wenig
            Platz auf schmalen Handys. */}
        <div className="kopf-links">
          <button className="icon-button" onClick={onExit} aria-label="Zurück zum Launchpad">
            ←
          </button>
          <RegelnKnopf onClick={() => setZeigeRegeln(true)} />
        </div>
        <div className="game-bar-title">
          <strong>{titel}</strong>
          {runde !== null && (
            <span>
              Runde {runde}/{runden}
              {phase === 'aktiv' ? ` · Wurf ${wurf}` : phase === 'passiv' ? ' · Tablett' : ''}
            </span>
          )}
        </div>
        {onAufgeben ? (
          <button className="kopf-aktion" onClick={onAufgeben}>
            Aufgeben
          </button>
        ) : (
          <div />
        )}
      </header>
      {zeigeRegeln && (
        <Spielregeln titel={titel} onClose={() => setZeigeRegeln(false)}>
          {regeln}
        </Spielregeln>
      )}
    </>
  );
}

// --------------------------------------------------------------- Startkarte

/** Vor der ersten und zwischen den Partien: letzte Wertung und Startknopf. */
export function StartKarte({
  titel,
  text,
  letzte,
  beste,
  partien,
  onStart,
}: {
  titel: string;
  text: string;
  letzte: Wertung | null;
  beste: number;
  partien: number;
  onStart: () => void;
}) {
  return (
    <div className="centered">
      <div className="card">
        <h1>{titel}</h1>
        <p className="muted">{text}</p>
        {letzte && (
          <div className="stat-row">
            <div className="stat">
              <strong>{letzte.gesamt}</strong>
              <span>zuletzt</span>
            </div>
            <div className="stat">
              <strong>{beste}</strong>
              <span>beste</span>
            </div>
            <div className="stat">
              <strong>{partien}</strong>
              <span>Partien</span>
            </div>
          </div>
        )}
        {letzte && <p className="hint">„{letzte.titel}"</p>}
        <button className="button" onClick={onStart}>
          {partien ? 'Neue Partie' : 'Losspielen'}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Füchse

export interface FuchsPlatz {
  /** Zusätzliche Klassen, mindestens `bereich-<farbe>` für den Ring. */
  klasse: string;
  titel: string;
  erreicht: boolean;
}

/**
 * Die Füchse. Jeder zählt am Ende so viel wie der schwächste Bereich, deshalb
 * lohnt sich der Blick darauf während der Partie. Noch offene Füchse stehen als
 * Umriss in der Farbe ihres Bereichs da – so sieht man, wo noch etwas zu holen
 * ist.
 */
export function FuchsLeiste({ plaetze }: { plaetze: FuchsPlatz[] }) {
  const geholt = plaetze.filter((p) => p.erreicht).length;

  return (
    <div className="fuchs-leiste">
      {plaetze.map((p, i) => (
        <span key={i} className={`fuchs ${p.klasse}${p.erreicht ? ' fuchs-da' : ''}`} title={p.titel}>
          {/* Das Symbol trägt die Ausgrauung, nicht der Kreis – sonst würde
              der farbige Umriss mit entfärbt. */}
          <span className="fuchs-bild">🦊</span>
        </span>
      ))}
      <span className="fuchs-zahl">
        {geholt}/{plaetze.length}
      </span>
    </div>
  );
}

// -------------------------------------------------------------------- Tisch

/**
 * Würfelfelder und Tablett. Beides gehört zum Spielstand: die Felder zeigen,
 * wie viele Würfe noch kommen, und in der passiven Phase wird vom Tablett
 * gewählt.
 */
export function Tisch({ stand, verdeckt }: { stand: Zugstand; verdeckt: boolean }) {
  const felder = [0, 1, 2].map((i) => stand.felder[i]);
  // In der passiven Phase stehen Tablett und fremde Würfel schon in der
  // Würfelzeile – hier bliebe nur eine Dopplung.
  const tablett = stand.phase === 'passiv' ? [] : stand.tablett;

  return (
    <div className="tisch">
      <div className="tisch-teil">
        <span className="tisch-name">Felder</span>
        <div className="tisch-wuerfel">
          {felder.map((w, i) =>
            w === undefined ? (
              <span key={i} className="mini mini-frei" />
            ) : w === null ? (
              <span key={i} className="mini mini-leer">
                –
              </span>
            ) : (
              <span key={i} className={`mini wuerfel-${w.farbe}`}>
                {w.wert}
              </span>
            ),
          )}
        </div>
      </div>

      {stand.phase !== 'passiv' && (
        <div className="tisch-teil">
          <span className="tisch-name">Tablett</span>
          <div className="tisch-wuerfel">
            {tablett.length === 0 && <span className="mini mini-frei" />}
            {/* Während des Wurfs verdeckt: das Tablett gehört bei der passiven
                Phase zum frischen Wurf und würde ihn sonst vorwegnehmen. */}
            {tablett.map((w, i) =>
              verdeckt ? (
                <span key={i} className="mini mini-frei" />
              ) : (
                <span key={i} className={`mini wuerfel-${w.farbe}`}>
                  {w.wert}
                </span>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------- Würfelbühne

export type WurfPhase = 'bereit' | 'rollt' | 'landet' | 'fertig';

/**
 * Ablauf eines Wurfs. `bereit` wartet auf den Tipp, `rollt` zeigt die
 * taumelnden Würfel groß, `landet` schiebt sie nach unten, `fertig` blendet
 * die Bühne aus. Ohne den Tipp fühlt es sich an, als hätte das Spiel gewürfelt
 * und nicht der Spieler.
 *
 * `anzahl` ist die Zahl der Würfel, die nach dem Wurf auf der Bühne liegen.
 * Ohne Würfel gibt es nichts zu zeigen und die Bühne bleibt weg.
 */
export function useWurfBuehne(anzahl: number) {
  /**
   * Zählt jeden Wurf. Die Würfel bekommen die Nummer in ihren React-Key, damit
   * sie bei einem neuen Wurf neu aufgebaut werden und die Animation anläuft –
   * sonst wechselt nur lautlos die Zahl.
   */
  const [wurfNr, setWurfNr] = useState(0);
  const [wurfPhase, setWurfPhase] = useState<WurfPhase>('fertig');
  const uhren = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => uhren.current.forEach(clearTimeout), []);

  /** Nach jedem Wurf wartet die Bühne auf den Tipp des Spielers. */
  useEffect(() => {
    if (wurfNr === 0) return;
    setWurfPhase(anzahl > 0 ? 'bereit' : 'fertig');
    // Nur der Wurf selbst soll das auslösen, nicht jede Zustandsänderung.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wurfNr]);

  const gewuerfelt = useCallback(() => setWurfNr((n) => n + 1), []);

  const wuerfeln = useCallback(() => {
    setWurfPhase('rollt');
    uhren.current.push(setTimeout(() => setWurfPhase('landet'), 900));
    uhren.current.push(setTimeout(() => setWurfPhase('fertig'), 1280));
  }, []);

  /** Für weitere Zeitgeber, die beim Verlassen des Spiels mit abgeräumt werden. */
  const spaeter = useCallback((fn: () => void, ms: number) => {
    uhren.current.push(setTimeout(fn, ms));
  }, []);

  return { wurfNr, wurfPhase, gewuerfelt, wuerfeln, spaeter };
}

/**
 * Die Würfelbühne über dem Blatt. Erst wartet sie auf den Tipp, dann taumeln
 * die Würfel groß über die Fläche, zuletzt rutschen sie nach unten zu ihrem
 * Platz. Ohne den Tipp fühlt es sich an, als hätte das Spiel gewürfelt.
 */
export function WurfBuehne({
  wuerfel,
  phase,
  onWuerfeln,
}: {
  wuerfel: Wuerfel[];
  phase: 'bereit' | 'rollt' | 'landet';
  onWuerfeln: () => void;
}) {
  if (phase === 'bereit') {
    return (
      <button className="wurf-buehne wurf-bereit" onClick={onWuerfeln}>
        <span className="wurf-symbol">🎲</span>
        <span className="wurf-text">Tippen zum Würfeln</span>
      </button>
    );
  }

  return (
    <div className={`wurf-buehne ${phase === 'landet' ? 'wurf-landet' : 'wurf-rollt'}`}>
      <div className="wurf-wolke">
        {wuerfel.map((w, i) => (
          <span
            key={`${w.farbe}-${i}`}
            className={`wuerfel wuerfel-gross wuerfel-${w.farbe}`}
            // Leicht versetzt, damit die Würfel nicht im Gleichschritt fallen.
            style={{ animationDelay: `${i * 70}ms` }}
          >
            {w.wert}
          </span>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Wischen

/**
 * Zwischen den Bereichen wird gewischt (waagerecht, ab 45 px). Ein Wischer,
 * der auf einem Feld endet, darf nichts eintragen – der folgende Klick wird
 * in der Capture-Phase abgefangen. Beides als Ref: React ist dafür zu langsam.
 */
export function useWischen(onWisch: (richtung: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const gewischt = useRef(false);

  return {
    onPointerDown: (e: PointerEvent) => {
      start.current = { x: e.clientX, y: e.clientY };
      gewischt.current = false;
    },
    onPointerUp: (e: PointerEvent) => {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      // Deutlich waagerecht und weit genug – sonst war es ein Tipp oder
      // ein Scrollversuch.
      if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      gewischt.current = true;
      onWisch(dx < 0 ? 1 : -1);
    },
    onClickCapture: (e: MouseEvent) => {
      if (!gewischt.current) return;
      gewischt.current = false;
      e.stopPropagation();
    },
  };
}

// ------------------------------------------------------------------ Popups

/**
 * Rückfrage vor dem Aufgeben. Eine laufende Partie ist schnell eine halbe
 * Stunde Arbeit – die darf kein Fehltipp wegwerfen.
 */
export function AufgebenFrage({ onJa, onNein }: { onJa: () => void; onNein: () => void }) {
  return (
    <div className="joker-hof" onClick={onNein}>
      <div className="joker-karte frage-karte" onClick={(e) => e.stopPropagation()}>
        <strong>Partie aufgeben?</strong>
        <span className="muted">Der aktuelle Stand wird verworfen und nicht gewertet.</span>
        <div className="clever-knoepfe">
          <button className="button button-ghost" onClick={onNein}>
            Weiterspielen
          </button>
          <button className="button button-warnung" onClick={onJa}>
            Aufgeben
          </button>
        </div>
      </div>
    </div>
  );
}

/** Kurzer, deutlicher Hinweis auf einen freigeschalteten Joker. */
export function JokerPopup({ namen, onSchliessen }: { namen: string[]; onSchliessen: () => void }) {
  return (
    <div className="joker-hof" onClick={onSchliessen}>
      <div className="joker-karte">
        <div className="joker-stern">✦</div>
        <strong>Joker erhalten</strong>
        <span className="joker-namen">{namen.join(' · ')}</span>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------- Ende

/** Endwertung mit Punkten je Bereich. */
export function EndKarte({
  wertung,
  bereiche,
  onFertig,
}: {
  wertung: Wertung;
  bereiche: { name: string; punkte: number }[];
  onFertig: () => void;
}) {
  return (
    <div className="centered">
      <div className="card">
        <h1>{wertung.gesamt} Punkte</h1>
        <p className="hint">„{wertung.titel}"</p>
        <div className="stat-row">
          {bereiche.map((b) => (
            <div className="stat" key={b.name}>
              <strong>{b.punkte}</strong>
              <span>{b.name}</span>
            </div>
          ))}
        </div>
        <p className="muted">Füchse: {wertung.fuechse} Punkte</p>
        <button className="button" onClick={onFertig}>
          Ergebnis speichern
        </button>
      </div>
    </div>
  );
}
