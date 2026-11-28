import { useEffect, useState, type CSSProperties } from 'react';
import { api, type User } from '../lib/api';
import { adoptAll, localStates, pushAll } from '../lib/sync';
import { useOnline } from '../lib/useOnline';
import type { Farbschema } from '../lib/useFarbschema';
import { GAMES } from '../games/registry';

interface Props {
  user: User;
  onOpenGame: (id: string) => void;
  onSwitchUser: () => void;
  onBestenliste: () => void;
  farbschema: Farbschema;
  onFarbschema: (schema: Farbschema) => void;
}

export function Launchpad({
  user,
  onOpenGame,
  onSwitchUser,
  onBestenliste,
  farbschema,
  onFarbschema,
}: Props) {
  const [saves, setSaves] = useState(() => localStates(user.id));
  const online = useOnline();

  // Die Kacheln zeigen den Fortschritt des aktuellen Profils, erst aus der
  // lokalen Kopie, dann vom Server. Nebenbei landen dabei alle Stände lokal,
  // damit jedes Spiel auch offline mit dem richtigen Stand startet.
  useEffect(() => {
    let cancelled = false;
    setSaves(localStates(user.id));
    api
      .loadAllSaves(user.id)
      .then(({ states }) => {
        adoptAll(
          user.id,
          states,
          GAMES.map((game) => game.id),
        );
        void pushAll();
        if (!cancelled) setSaves(localStates(user.id));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  return (
    <div className="launchpad">
      <header className="launch-bar">
        <div>
          <p className="muted">Willkommen zurück</p>
          <h1>{user.name}</h1>
        </div>
        <div className="launch-knoepfe">
          <button
            className="icon-button"
            onClick={() => onFarbschema(farbschema === 'hell' ? 'dunkel' : 'hell')}
            aria-label={farbschema === 'hell' ? 'Dunkles Farbschema' : 'Helles Farbschema'}
          >
            {farbschema === 'hell' ? '🌙' : '☀️'}
          </button>
          <button className="icon-button" onClick={onBestenliste} aria-label="Bestenliste">
            🏆
          </button>
          <button className="avatar-button" onClick={onSwitchUser} aria-label="Profil wechseln">
          <span className="profile-avatar" style={{ background: user.color }}>
            {user.avatar}
            </span>
          </button>
        </div>
      </header>

      {!online && (
        <p className="offline-hinweis">
          Offline – gespielt wird lokal, abgeglichen wird, sobald wieder Netz da ist.
        </p>
      )}

      <div className="tiles">
        {GAMES.map((game) => {
          const summary = game.summary?.(saves[game.id]?.state ?? null) ?? null;
          return (
            <button
              key={game.id}
              className="tile-card"
              style={{ '--accent': game.accent } as CSSProperties}
              onClick={() => onOpenGame(game.id)}
            >
              <span className="tile-icon">{game.icon}</span>
              <span className="tile-title">{game.title}</span>
              <span className="tile-tagline">{summary ?? game.tagline}</span>
            </button>
          );
        })}

        <div className="tile-card tile-placeholder">
          <span className="tile-icon">➕</span>
          <span className="tile-title">Mehr Spiele</span>
          <span className="tile-tagline">Kommen noch</span>
        </div>
      </div>
    </div>
  );
}
