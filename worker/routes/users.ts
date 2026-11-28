import { type Handler, error, json } from '../lib/http';

interface UserRow {
  id: string;
  name: string;
  avatar: string;
  color: string;
  created_at: string;
}

const NAME_MAX = 20;

function checkName(value: unknown): string | Response {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name) return error(400, 'Bitte einen Namen angeben.');
  if (name.length > NAME_MAX) return error(400, `Name darf höchstens ${NAME_MAX} Zeichen haben.`);
  return name;
}

function validAvatar(value: unknown): string | null {
  return typeof value === 'string' && value ? value.slice(0, 8) : null;
}

function validColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}

export const listUsers: Handler = async (_request, env) => {
  const { results } = await env.DB.prepare(
    'SELECT id, name, avatar, color, created_at FROM users ORDER BY created_at',
  ).all<UserRow>();
  return json({ users: results ?? [] });
};

export const createUser: Handler = async (request, env) => {
  let body: { name?: unknown; avatar?: unknown; color?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return error(400, 'Ungültige Anfrage.');
  }

  const name = checkName(body.name);
  if (name instanceof Response) return name;

  const user: UserRow = {
    id: crypto.randomUUID(),
    name,
    avatar: validAvatar(body.avatar) ?? '🎮',
    color: validColor(body.color) ?? '#7c5cff',
    created_at: new Date().toISOString(),
  };

  try {
    await env.DB.prepare(
      'INSERT INTO users (id, name, avatar, color, created_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind(user.id, user.name, user.avatar, user.color, user.created_at)
      .run();
  } catch (err) {
    // Der Unique-Index auf lower(name) greift bei doppelten Namen.
    if (String(err).includes('UNIQUE')) return error(409, 'Diesen Namen gibt es schon.');
    throw err;
  }

  return json({ user }, { status: 201 });
};

/**
 * Name, Icon oder Farbe eines Profils ändern. Felder, die fehlen, bleiben wie
 * sie sind. Die ID bleibt gleich – an ihr hängen die Spielstände.
 */
export const updateUser: Handler = async (request, env) => {
  let body: { id?: unknown; name?: unknown; avatar?: unknown; color?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return error(400, 'Ungültige Anfrage.');
  }
  if (typeof body.id !== 'string' || !body.id) return error(400, 'Feld "id" fehlt.');

  const current = await env.DB.prepare(
    'SELECT id, name, avatar, color, created_at FROM users WHERE id = ?',
  )
    .bind(body.id)
    .first<UserRow>();
  if (!current) return error(404, 'Profil nicht gefunden.');

  let name = current.name;
  if (body.name !== undefined) {
    const checked = checkName(body.name);
    if (checked instanceof Response) return checked;
    name = checked;
  }

  const user: UserRow = {
    ...current,
    name,
    avatar: validAvatar(body.avatar) ?? current.avatar,
    color: validColor(body.color) ?? current.color,
  };

  try {
    await env.DB.prepare('UPDATE users SET name = ?, avatar = ?, color = ? WHERE id = ?')
      .bind(user.name, user.avatar, user.color, user.id)
      .run();
  } catch (err) {
    if (String(err).includes('UNIQUE')) return error(409, 'Diesen Namen gibt es schon.');
    throw err;
  }

  return json({ user });
};

/**
 * Profil löschen. Die Spielstände räumen wir ausdrücklich mit ab, statt uns
 * auf ON DELETE CASCADE zu verlassen – so bleibt es auch dann korrekt, wenn
 * Fremdschlüssel in der Datenbank einmal nicht erzwungen werden.
 */
export const deleteUser: Handler = async (request, env) => {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return error(400, 'Parameter "id" fehlt.');

  const [, deleted] = await env.DB.batch([
    env.DB.prepare('DELETE FROM saves WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
  ]);
  if (!deleted.meta.changes) return error(404, 'Profil nicht gefunden.');
  return json({ ok: true });
};
