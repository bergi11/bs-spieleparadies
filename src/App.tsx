import { useCallback, useEffect, useState } from 'react';
import { ApiError, OfflineError, api, type User } from './lib/api';
import { forgetOtherUsers } from './lib/sync';
import { useHashRoute } from './lib/useHashRoute';
import { useTastatur } from './lib/useTastatur';
import { useEinstellungen } from './lib/useEinstellungen';
import { LoginScreen } from './screens/LoginScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { Launchpad } from './screens/Launchpad';
import { Bestenliste } from './screens/Bestenliste';
import { gameById } from './games/registry';

export const LAST_USER_KEY = 'bsp.lastUser';
// Beides merkt sich die App, damit sie ohne Netz direkt startet, statt beim
// Login hängen zu bleiben. Ob die Anmeldung noch gilt, prüft sie nebenher.
const SIGNED_IN_KEY = 'bsp.angemeldet';
const USERS_KEY = 'bsp.profile';

type AuthState = 'prüfen' | 'gesperrt' | 'offen';

function cachedUsers(): User[] | null {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    return raw ? (JSON.parse(raw) as User[]) : null;
  } catch {
    return null;
  }
}

function rememberSignedIn(signedIn: boolean) {
  if (signedIn) localStorage.setItem(SIGNED_IN_KEY, '1');
  else localStorage.removeItem(SIGNED_IN_KEY);
}

export function App() {
  const [auth, setAuth] = useState<AuthState>(() =>
    localStorage.getItem(SIGNED_IN_KEY) && cachedUsers() ? 'offen' : 'prüfen',
  );
  const [users, setUsers] = useState<User[] | null>(cachedUsers);
  const [noConnection, setNoConnection] = useState(false);
  const [userId, setUserId] = useState<string | null>(() => localStorage.getItem(LAST_USER_KEY));
  const { route, navigate, back } = useHashRoute();

  useTastatur();
  const einstellungen = useEinstellungen(auth === 'offen' ? userId : null);

  useEffect(() => {
    api
      .checkSession()
      .then(({ authenticated }) => {
        rememberSignedIn(authenticated);
        setAuth(authenticated ? 'offen' : 'gesperrt');
      })
      .catch((err) => {
        // Ohne Netz bleibt offen, wer schon drin war; alle anderen sehen den Login.
        if (err instanceof OfflineError) setAuth((current) => (current === 'offen' ? 'offen' : 'gesperrt'));
        else setAuth('gesperrt');
      });
  }, []);

  const refreshUsers = useCallback(async () => {
    const { users: list } = await api.listUsers();
    setUsers(list);
    localStorage.setItem(USERS_KEY, JSON.stringify(list));
    forgetOtherUsers(list.map((user) => user.id));
    return list;
  }, []);

  useEffect(() => {
    if (auth !== 'offen') return;
    setNoConnection(false);
    refreshUsers().catch((err) => {
      // Ein abgelaufenes Cookie merken wir erst beim ersten echten Aufruf.
      if (err instanceof ApiError && err.status === 401) {
        rememberSignedIn(false);
        setAuth('gesperrt');
      } else if (err instanceof OfflineError) {
        setNoConnection(true);
      }
    });
  }, [auth, refreshUsers]);

  const selectUser = useCallback((id: string | null) => {
    setUserId(id);
    if (id) localStorage.setItem(LAST_USER_KEY, id);
    else localStorage.removeItem(LAST_USER_KEY);
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => undefined);
    selectUser(null);
    setUsers(null);
    localStorage.removeItem(USERS_KEY);
    rememberSignedIn(false);
    setAuth('gesperrt');
    navigate('/');
  }, [navigate, selectUser]);

  if (auth === 'prüfen') {
    return <div className="splash">…</div>;
  }

  if (auth === 'gesperrt') {
    return (
      <LoginScreen
        onUnlocked={() => {
          rememberSignedIn(true);
          setAuth('offen');
        }}
      />
    );
  }

  if (!users) {
    return noConnection ? (
      <div className="centered">
        <p className="muted">Keine Verbindung. Beim ersten Start braucht die App einmal Netz.</p>
      </div>
    ) : (
      <div className="splash">…</div>
    );
  }

  // Ein gelöschtes oder auf einem anderen Gerät entferntes Profil fällt hier raus.
  const user = users.find((candidate) => candidate.id === userId) ?? null;

  if (!user || route === '/profile') {
    return (
      <ProfileScreen
        users={users}
        activeUserId={user?.id ?? null}
        onSelect={(id) => {
          selectUser(id);
          navigate('/');
        }}
        onChanged={refreshUsers}
        onClose={user ? () => navigate('/') : undefined}
        onLogout={logout}
      />
    );
  }

  if (route === '/bestenliste') return <Bestenliste onExit={back} />;

  const gameMatch = route.match(/^\/game\/(.+)$/);
  if (gameMatch) {
    const game = gameById(gameMatch[1]);
    if (game) {
      const Game = game.component;
      return <Game user={user} onExit={back} />;
    }
  }

  return (
    <Launchpad
      user={user}
      onOpenGame={(id) => navigate(`/game/${id}`)}
      onSwitchUser={() => navigate('/profile')}
      onBestenliste={() => navigate('/bestenliste')}
      farbschema={einstellungen.schema}
      onFarbschema={einstellungen.waehlen}
      favoriten={einstellungen.favoriten}
      onFavorit={einstellungen.favoritUmschalten}
    />
  );
}
