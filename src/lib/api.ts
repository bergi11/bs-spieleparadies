export interface User {
  id: string;
  name: string;
  avatar: string;
  color: string;
  created_at: string;
}

/** Der Server hat geantwortet, aber mit einem Fehler. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly payload: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/**
 * Der Server war nicht zu erreichen – kein Netz, Funkloch oder Zeitüberschreitung.
 * Eigene Klasse, weil die App dann mit dem lokalen Stand weitermacht, statt
 * einen Fehler zu zeigen.
 */
export class OfflineError extends Error {
  constructor() {
    super('Keine Verbindung.');
  }
}

/*
 * Ob der Server zuletzt erreichbar war. `navigator.onLine` allein reicht nicht:
 * Im Funkloch oder in einem WLAN ohne Internet meldet das Handy trotzdem Netz.
 */
let reachable = true;
const reachableListeners = new Set<() => void>();

function setReachable(next: boolean) {
  if (reachable === next) return;
  reachable = next;
  reachableListeners.forEach((listener) => listener());
}

export function isReachable() {
  return reachable;
}

export function onReachableChange(listener: () => void) {
  reachableListeners.add(listener);
  return () => {
    reachableListeners.delete(listener);
  };
}

// Im Funkloch hängt eine Anfrage sonst minutenlang, statt sauber zu scheitern.
const TIMEOUT_MS = 10_000;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      signal: controller.signal,
      headers: init?.body ? { 'Content-Type': 'application/json', ...init?.headers } : init?.headers,
    });
  } catch {
    setReachable(false);
    throw new OfflineError();
  } finally {
    clearTimeout(timer);
  }
  setReachable(true);

  const payload = await response.json().catch(() => ({}) as Record<string, unknown>);
  if (!response.ok) {
    const message = typeof payload.error === 'string' ? payload.error : 'Etwas ist schiefgelaufen.';
    throw new ApiError(message, response.status, payload);
  }
  return payload as T;
}

export const api = {
  checkSession: () => request<{ authenticated: boolean }>('/api/session'),

  login: (password: string) =>
    request<{ ok: true }>('/api/login', { method: 'POST', body: JSON.stringify({ password }) }),

  logout: () => request<{ ok: true }>('/api/session', { method: 'DELETE' }),

  listUsers: () => request<{ users: User[] }>('/api/users'),

  createUser: (input: { name: string; avatar: string; color: string }) =>
    request<{ user: User }>('/api/users', { method: 'POST', body: JSON.stringify(input) }),

  updateUser: (id: string, input: { name: string; avatar: string; color: string }) =>
    request<{ user: User }>('/api/users', {
      method: 'PATCH',
      body: JSON.stringify({ id, ...input }),
    }),

  deleteUser: (id: string) =>
    request<{ ok: true }>(`/api/users?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),

  loadSave: <T>(userId: string, gameId: string) =>
    request<{ state: T | null; updatedAt: string | null }>(
      `/api/saves?user=${encodeURIComponent(userId)}&game=${encodeURIComponent(gameId)}`,
    ),

  loadAllSaves: (userId: string) =>
    request<{ states: Record<string, { state: unknown; updatedAt: string }> }>(
      `/api/saves?user=${encodeURIComponent(userId)}`,
    ),

  /** Alle Profile mit allen Spielständen – Grundlage der Bestenliste. */
  loadScores: () =>
    request<{
      spieler: {
        id: string;
        name: string;
        avatar: string;
        color: string;
        staende: Record<string, unknown>;
      }[];
    }>('/api/scores'),

  /**
   * Mit `baseUpdatedAt` schreibt der Server nur, wenn sein Stand noch derselbe
   * ist, auf dem der lokale beruht – sonst antwortet er mit 409 und seinem Stand.
   */
  putSave: (userId: string, gameId: string, state: unknown, baseUpdatedAt?: string | null) =>
    request<{ ok: true; updatedAt: string }>('/api/saves', {
      method: 'PUT',
      body: JSON.stringify(
        baseUpdatedAt === undefined
          ? { userId, gameId, state }
          : { userId, gameId, state, baseUpdatedAt },
      ),
    }),
};
