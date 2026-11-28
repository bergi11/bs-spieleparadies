import { useEffect, useState, type CSSProperties } from 'react';
import { api, type User } from '../lib/api';
import { adoptAll, localStates, onPendingChange, pendingCount, pushAll } from '../lib/sync';
import { useOnline } from '../lib/useOnline';
import type { Farbschema } from '../lib/useEinstellungen';
import { GAMES, type GameDefinition } from '../games/registry';

interface Props {
  user: User;
  onOpenGame: (id: string) => void;
  onSwitchUser: () => void;
  onBestenliste: () => void;
  farbschema: Farbschema;
  onFarbschema: (schema: Farbschema) => void;
  favoriten: string[];
  onFavorit: (gameId: string) => void;
}

export function Launchpad({
  user,
  onOpenGame,
  onSwitchUser,
  onBestenliste,
  farbschema,
  onFarbschema,
  favoriten,
  onFavorit,
}: Props) {
  const [saves, setSaves] = useState(() => localStates(user.id));
  const online = useOnline();
  const [pending, setPending] = useState(() => pendingCount(user.id));

  useEffect(() => {
    setPending(pendingCount(user.id));
    return onPendingChange(() => setPending(pendingCount(user.id)));
  }, [user.id]);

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
    // `online` steht drin, damit nach dem Funkloch gleich frisch geladen wird.
  }, [user.id, online]);

  // Merkt das Handy nicht, dass das Netz zurück ist (WLAN ohne Internet),
  // fragt das Launchpad selbst ab und zu nach.
  useEffect(() => {
    if (online) return;
    const timer = setInterval(() => void api.checkSession().catch(() => undefined), 20_000);
    return () => clearInterval(timer);
  }, [online]);

  // Favoriten in der Reihenfolge, in der sie markiert wurden. IDs von Spielen,
  // die es nicht mehr gibt, fallen still heraus.
  const favoritenSpiele = favoriten.flatMap((id) => GAMES.filter((game) => game.id === id));
  const restSpiele = GAMES.filter((game) => !favoriten.includes(game.id));

  const kachel = (game: GameDefinition, favorit: boolean) => {
    const summary = game.summary?.(saves[game.id]?.state ?? null) ?? null;
    return (
      <div
        key={game.id}
        className={favorit ? 'tile-wrap tile-favorit' : 'tile-wrap'}
        style={{ '--accent': game.accent } as CSSProperties}
      >
        <button className="tile-card" onClick={() => onOpenGame(game.id)}>
          <span className="tile-icon">{game.icon}</span>
          <span className="tile-title">{game.title}</span>
          <span className="tile-tagline">{summary ?? game.tagline}</span>
        </button>
        <button
          className="tile-stern"
          onClick={() => onFavorit(game.id)}
          aria-pressed={favorit}
          aria-label={favorit ? `${game.title} aus den Favoriten nehmen` : `${game.title} zu den Favoriten`}
        >
          {favorit ? '★' : '☆'}
        </button>
      </div>
    );
  };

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
        <div className="offline-hinweis" role="status">
          <strong>📴 Du spielst offline</strong>
          <span>
            {pending === 0
              ? 'Alles ist auf diesem Handy gespeichert.'
              : pending === 1
                ? '1 Spielstand wartet auf den Abgleich.'
                : `${pending} Spielstände warten auf den Abgleich.`}{' '}
            Sobald wieder Netz da ist, geht es von selbst los.
          </span>
        </div>
      )}

      {favoritenSpiele.length > 0 && (
        <section className="tile-gruppe" aria-label="Favoriten">
          <h3>⭐ Favoriten</h3>
          <div className="tiles">{favoritenSpiele.map((game) => kachel(game, true))}</div>
        </section>
      )}

      <section className="tile-gruppe" aria-label="Alle Spiele">
        {favoritenSpiele.length > 0 && <h3>Alle Spiele</h3>}
        <div className="tiles">
          {restSpiele.map((game) => kachel(game, false))}

          <div className="tile-card tile-placeholder">
            <span className="tile-icon">➕</span>
            <span className="tile-title">Mehr Spiele</span>
            <span className="tile-tagline">Kommen noch</span>
          </div>
        </div>
      </section>
    </div>
  );
}
