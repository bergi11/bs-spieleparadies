import { useState, type FormEvent } from 'react';
import { api, type User } from '../lib/api';
import { AVATARS, Avatar, AvatarEmoji, COLORS } from '../components/Avatar';

interface Props {
  users: User[];
  activeUserId: string | null;
  onSelect: (id: string) => void;
  onChanged: () => Promise<User[]>;
  onClose?: () => void;
  onLogout: () => void;
}

/** Offen ist höchstens ein Formular: ein neues Profil oder ein bestehendes. */
type Form = { kind: 'neu' } | { kind: 'bearbeiten'; user: User } | null;

export function ProfileScreen({ users, activeUserId, onSelect, onChanged, onClose, onLogout }: Props) {
  const [form, setForm] = useState<Form>(users.length === 0 ? { kind: 'neu' } : null);

  return (
    <div className="centered">
      <div className="card profiles">
        <h1>Wer spielt?</h1>

        {users.length > 0 && (
          <ul className="profile-list">
            {users.map((user) => (
              <li key={user.id} className="profile-row">
                <button
                  className={user.id === activeUserId ? 'profile active' : 'profile'}
                  onClick={() => onSelect(user.id)}
                >
                  <Avatar avatar={user.avatar} color={user.color} />
                  <span className="profile-name">{user.name}</span>
                  {user.id === activeUserId && <span className="profile-check">✓</span>}
                </button>
                <button
                  className="icon-button profile-edit"
                  onClick={() => setForm({ kind: 'bearbeiten', user })}
                  aria-label={`${user.name} bearbeiten`}
                >
                  ✎
                </button>
              </li>
            ))}
          </ul>
        )}

        {form ? (
          <ProfileForm
            // Ohne key behielte das Formular beim Wechsel zu einem anderen
            // Profil die Eingaben des vorigen.
            key={form.kind === 'bearbeiten' ? form.user.id : 'neu'}
            user={form.kind === 'bearbeiten' ? form.user : undefined}
            onCancel={users.length > 0 ? () => setForm(null) : undefined}
            onSaved={async (id) => {
              await onChanged();
              setForm(null);
              if (form.kind === 'neu') onSelect(id);
            }}
          />
        ) : (
          <button className="button button-ghost" onClick={() => setForm({ kind: 'neu' })}>
            + Neues Profil
          </button>
        )}

        <div className="profile-footer">
          {onClose && (
            <button className="link" onClick={onClose}>
              Zurück
            </button>
          )}
          <button className="link" onClick={onLogout}>
            Abmelden
          </button>
        </div>
      </div>
    </div>
  );
}

function ProfileForm({
  user,
  onSaved,
  onCancel,
}: {
  user?: User;
  onSaved: (id: string) => void | Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(user?.name ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? AVATARS[0]);
  const [color, setColor] = useState(user?.color ?? COLORS[0]);
  // Zählt jede Auswahl eines Icons hoch und startet damit dessen Animation.
  const [play, setPlay] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Ein älteres Profil kann ein Icon tragen, das nicht mehr zur Auswahl steht –
  // es soll beim Bearbeiten nicht stillschweigend verloren gehen.
  const avatars = AVATARS.includes(avatar) || !user ? AVATARS : [user.avatar, ...AVATARS];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !name.trim()) return;

    setBusy(true);
    setError(null);
    try {
      const input = { name: name.trim(), avatar, color };
      const { user: saved } = user
        ? await api.updateUser(user.id, input)
        : await api.createUser(input);
      await onSaved(saved.id);
    } catch (err) {
      const fallback = user ? 'Profil konnte nicht gespeichert werden.' : 'Profil konnte nicht angelegt werden.';
      setError(err instanceof Error ? err.message : fallback);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="new-profile" onSubmit={submit}>
      <div className="profile-preview">
        <Avatar avatar={avatar} color={color} play={play} />
        <strong>{user ? 'Profil bearbeiten' : 'Neues Profil'}</strong>
      </div>

      <input
        className="input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Name"
        maxLength={20}
        // Beim Bearbeiten will man oft nur das Icon tauschen; die Tastatur
        // würde dann die halbe Auswahl verdecken.
        autoFocus={!user}
        enterKeyHint="done"
      />

      <div className="picker">
        {avatars.map((option) => (
          <button
            key={option}
            type="button"
            className={option === avatar ? 'chip active' : 'chip'}
            onClick={() => {
              setAvatar(option);
              setPlay((n) => n + 1);
            }}
            aria-label={`Icon ${option}`}
            aria-pressed={option === avatar}
          >
            <AvatarEmoji avatar={option} play={option === avatar ? play : 0} />
          </button>
        ))}
      </div>

      <div className="picker">
        {COLORS.map((option) => (
          <button
            key={option}
            type="button"
            className={option === color ? 'swatch active' : 'swatch'}
            style={{ background: option }}
            onClick={() => setColor(option)}
            aria-label={`Farbe ${option}`}
          />
        ))}
      </div>

      {error && <p className="error">{error}</p>}

      <div className="sheet-actions">
        <button className="button" type="submit" disabled={busy || !name.trim()}>
          {busy ? 'Moment…' : user ? 'Speichern' : 'Anlegen'}
        </button>
        {onCancel && (
          <button className="button button-ghost" type="button" onClick={onCancel}>
            Abbrechen
          </button>
        )}
      </div>
    </form>
  );
}
