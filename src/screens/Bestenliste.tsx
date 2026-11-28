import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Avatar } from '../components/Avatar';

// Der letzte geladene Stand, damit die Liste auch offline etwas zeigt.
const CACHE_KEY = 'bsp.bestenliste';

function cached(): Spieler[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Spieler[]) : null;
  } catch {
    return null;
  }
}
import { GAMES } from '../games/registry';

interface Spieler {
  id: string;
  name: string;
  avatar: string;
  color: string;
  staende: Record<string, unknown>;
}

interface Platz {
  spieler: Spieler;
  wert: number;
  text: string;
}

/**
 * Bestenliste über alle Profile.
 *
 * Was in einem Spiel „gut" ist, weiß nur das Spiel selbst – deshalb liefert
 * jedes über `bestwert` in der Registry seinen Vergleichswert. Spiele ohne
 * diese Angabe tauchen hier gar nicht auf.
 */
export function Bestenliste({ onExit }: { onExit: () => void }) {
  const [spieler, setSpieler] = useState<Spieler[] | null>(cached);
  const [fehler, setFehler] = useState(false);

  useEffect(() => {
    let abgebrochen = false;
    api
      .loadScores()
      .then(({ spieler }) => {
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(spieler));
        } catch {
          // Ohne Platz gibt es offline eben keine Liste.
        }
        if (!abgebrochen) setSpieler(spieler);
      })
      .catch(() => {
        if (!abgebrochen) setFehler(true);
      });
    return () => {
      abgebrochen = true;
    };
  }, []);

  return (
    <div className="game">
      <header className="game-bar">
        <button className="icon-button" onClick={onExit} aria-label="Zurück zum Launchpad">
          ←
        </button>
        <div className="game-bar-title">
          <strong>Bestenliste</strong>
          <span>über alle Partien</span>
        </div>
        <div style={{ width: '2.75rem' }} />
      </header>

      <div className="bestenliste">
        {fehler && !spieler && <p className="error">Bestenliste konnte nicht geladen werden.</p>}
        {fehler && spieler && <p className="muted">Offline – Stand vom letzten Laden.</p>}
        {!spieler && !fehler && <p className="muted">…</p>}

        {spieler &&
          GAMES.filter((spiel) => spiel.bestwert).map((spiel) => {
            const plaetze: Platz[] = spieler
              .map((s) => {
                const wertung = spiel.bestwert!(s.staende[spiel.id] ?? null);
                return wertung ? { spieler: s, ...wertung } : null;
              })
              .filter((p): p is Platz => p !== null)
              .sort((a, b) => b.wert - a.wert);

            return (
              <section key={spiel.id} className="besten-block">
                <h3 style={{ color: spiel.accent }}>
                  {spiel.icon} {spiel.title}
                </h3>

                {plaetze.length === 0 ? (
                  <p className="muted">Noch nichts gespielt.</p>
                ) : (
                  <ol className="besten-plaetze">
                    {plaetze.map((p, i) => (
                      <li key={p.spieler.id} className={i === 0 ? 'platz platz-erster' : 'platz'}>
                        <span className="platz-nummer">{i + 1}</span>
                        {i === 0 ? (
                          <SiegerAvatar avatar={p.spieler.avatar} color={p.spieler.color} />
                        ) : (
                          <Avatar avatar={p.spieler.avatar} color={p.spieler.color} />
                        )}
                        <span className="platz-name">
                          <strong>{p.spieler.name}</strong>
                          <span className="muted">{p.text}</span>
                        </span>
                        {i === 0 && <span className="platz-krone">👑</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
      </div>
    </div>
  );
}

/** Wer vorne liegt, darf sich zeigen: einmal beim Öffnen, danach auf Tipp. */
function SiegerAvatar({ avatar, color }: { avatar: string; color: string }) {
  const [play, setPlay] = useState(1);
  return (
    <button
      className="avatar-button"
      onClick={() => setPlay((n) => n + 1)}
      aria-label="Siegertier tanzen lassen"
    >
      <Avatar avatar={avatar} color={color} play={play} />
    </button>
  );
}
