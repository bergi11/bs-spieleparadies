import { ApiError, OfflineError, api } from './api';

/**
 * Lokale Kopie aller Spielstände und ihr Abgleich mit dem Server.
 *
 * Jeder Zug landet zuerst im `localStorage` und geht erst danach ans Netz.
 * So kann man ohne Verbindung weiterspielen, und nichts geht verloren, wenn
 * die App mitten im Funkloch geschlossen wird. Beim nächsten Netz wird
 * nachgeliefert.
 *
 * Damit zwei Geräte sich nicht still überschreiben, merkt sich jeder Eintrag,
 * auf welchem Serverstand (`updatedAt`) er aufbaut. Hat der Server inzwischen
 * einen neueren, entscheidet `resolve`, welcher Stand bleibt.
 */

export interface LocalEntry {
  state: unknown;
  /** Serverstand, auf dem `state` aufbaut. `null`: Auf dem Server gibt es noch keinen. */
  updatedAt: string | null;
  /** Noch nicht beim Server angekommen. */
  dirty: boolean;
  /** Uhrzeit dieses Geräts beim letzten Zug – nur für Konflikte. */
  changedAt: string | null;
  /** Zählt jeden lokalen Zug, damit ein Upload keinen neueren Zug als erledigt markiert. */
  version: number;
}

export type SyncResult = 'ok' | 'offline' | 'fehler';

/** Führt zwei Stände eines Spiels zusammen, wenn beide Seiten etwas geändert haben. */
export type Merge = (local: unknown, remote: unknown) => unknown;

const PREFIX = 'bsp.stand.';
const key = (userId: string, gameId: string) => `${PREFIX}${userId}.${gameId}`;

let merges: Record<string, Merge> = {};

export function setMerges(next: Record<string, Merge>) {
  merges = next;
}

// Falls der `localStorage` voll oder gesperrt ist (privates Fenster), liegt
// der Stand wenigstens im Speicher, bis er hochgeladen ist.
const memory = new Map<string, LocalEntry>();

export function readLocal(userId: string, gameId: string): LocalEntry | null {
  const kept = memory.get(key(userId, gameId));
  if (kept) return kept;
  try {
    const raw = localStorage.getItem(key(userId, gameId));
    return raw ? (JSON.parse(raw) as LocalEntry) : null;
  } catch {
    return null;
  }
}

function allKeys(): string[] {
  const keys = new Set(memory.keys());
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(PREFIX)) keys.add(k);
  }
  return [...keys];
}

const pendingListeners = new Set<() => void>();

/** Meldet, wenn sich etwas daran ändert, was noch hochzuladen ist. */
export function onPendingChange(listener: () => void) {
  pendingListeners.add(listener);
  return () => {
    pendingListeners.delete(listener);
  };
}

function store(userId: string, gameId: string, entry: LocalEntry) {
  const k = key(userId, gameId);
  try {
    localStorage.setItem(k, JSON.stringify(entry));
    memory.delete(k);
  } catch {
    memory.set(k, entry);
  }
  pendingListeners.forEach((listener) => listener());
}

type Listener = (state: unknown) => void;
const listeners = new Map<string, Set<Listener>>();

/** Meldet Stände, die der Abgleich ersetzt hat – nicht die eigenen Züge. */
export function subscribe(userId: string, gameId: string, listener: Listener) {
  const k = key(userId, gameId);
  if (!listeners.has(k)) listeners.set(k, new Set());
  listeners.get(k)!.add(listener);
  return () => {
    listeners.get(k)?.delete(listener);
  };
}

function announce(userId: string, gameId: string, state: unknown) {
  listeners.get(key(userId, gameId))?.forEach((listener) => listener(state));
}

/** Ein eigener Zug: sofort lokal ablegen, hochladen erledigt `push`. */
export function writeLocal(userId: string, gameId: string, state: unknown) {
  const previous = readLocal(userId, gameId);
  store(userId, gameId, {
    state,
    updatedAt: previous?.updatedAt ?? null,
    dirty: true,
    changedAt: new Date().toISOString(),
    version: (previous?.version ?? 0) + 1,
  });
}

/**
 * Stand vom Server übernehmen, sofern lokal nichts Ungesendetes liegt.
 * Ungesendetes wird nicht angefasst – darum kümmert sich `push`.
 */
function adopt(userId: string, gameId: string, state: unknown, updatedAt: string | null) {
  const local = readLocal(userId, gameId);
  if (local?.dirty) return;
  if (local && local.updatedAt === updatedAt) return;
  store(userId, gameId, {
    state,
    updatedAt,
    dirty: false,
    changedAt: null,
    version: (local?.version ?? 0) + 1,
  });
  announce(userId, gameId, state);
}

/** Alte Zeilen tragen SQLites `datetime('now')` ohne Zeitzone – das ist UTC. */
function time(value: string | null): number {
  if (!value) return 0;
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  return Date.parse(iso) || 0;
}

function resolve(gameId: string, local: LocalEntry, remote: unknown, remoteAt: string | null) {
  if (remote === null) return local.state;
  const merge = merges[gameId];
  if (merge) return merge(local.state, remote);
  // Ohne eigene Regel gewinnt, was zuletzt gespielt wurde.
  return time(local.changedAt) >= time(remoteAt) ? local.state : remote;
}

// Ein Upload je Spielstand gleichzeitig; wer währenddessen ankommt, hängt sich an.
const running = new Map<string, Promise<SyncResult>>();

/** Ungesendeten lokalen Stand zum Server bringen. */
export function push(userId: string, gameId: string): Promise<SyncResult> {
  const k = key(userId, gameId);
  const before = running.get(k) ?? Promise.resolve<SyncResult>('ok');
  const next = before.then(() => pushNow(userId, gameId));
  running.set(k, next);
  void next.finally(() => {
    if (running.get(k) === next) running.delete(k);
  });
  return next;
}

async function pushNow(userId: string, gameId: string): Promise<SyncResult> {
  // Ein Konflikt kann sich wiederholen, wenn das andere Gerät gerade auch
  // schreibt. Nach ein paar Runden wird es beim nächsten Abgleich erneut versucht.
  for (let attempt = 0; attempt < 3; attempt++) {
    const local = readLocal(userId, gameId);
    if (!local?.dirty) return 'ok';

    try {
      const { updatedAt } = await api.putSave(userId, gameId, local.state, local.updatedAt);
      const after = readLocal(userId, gameId);
      if (after) {
        store(userId, gameId, {
          ...after,
          updatedAt,
          dirty: after.version !== local.version,
        });
      }
      if (after && after.version !== local.version) continue;
      return 'ok';
    } catch (err) {
      if (err instanceof OfflineError) return 'offline';
      if (err instanceof ApiError && err.status === 409) {
        const remote = err.payload.state ?? null;
        const remoteAt = typeof err.payload.updatedAt === 'string' ? err.payload.updatedAt : null;
        const current = readLocal(userId, gameId) ?? local;
        const winner = resolve(gameId, current, remote, remoteAt);
        store(userId, gameId, {
          state: winner,
          updatedAt: remoteAt,
          dirty: winner !== remote,
          changedAt: current.changedAt,
          version: current.version + 1,
        });
        if (winner !== current.state) announce(userId, gameId, winner);
        continue;
      }
      if (err instanceof ApiError && err.status === 401) {
        // Abgelaufene Anmeldung: Der Stand bleibt liegen, bis wieder angemeldet ist.
        return 'offline';
      }
      return 'fehler';
    }
  }
  return 'ok';
}

/**
 * Abgleich beim Öffnen eines Spiels: Ungesendetes hochladen, sonst den
 * Serverstand holen.
 */
export async function refresh(userId: string, gameId: string): Promise<SyncResult> {
  if (readLocal(userId, gameId)?.dirty) return push(userId, gameId);
  try {
    const { state, updatedAt } = await api.loadSave(userId, gameId);
    adopt(userId, gameId, state, updatedAt);
    // Während des Ladens kann schon ein Zug passiert sein.
    if (readLocal(userId, gameId)?.dirty) return push(userId, gameId);
    return 'ok';
  } catch (err) {
    return err instanceof OfflineError || (err instanceof ApiError && err.status === 401)
      ? 'offline'
      : 'fehler';
  }
}

/**
 * Alle Stände eines Profils auf einmal übernehmen, wie sie das Launchpad lädt.
 * Spiele ohne Eintrag auf dem Server werden als "noch leer" vermerkt – so
 * lässt sich ein neues Spiel auch offline anfangen, ohne zu riskieren, dass
 * ein leerer Startzustand einen unbekannten echten Stand überschreibt.
 */
export function adoptAll(
  userId: string,
  states: Record<string, { state: unknown; updatedAt: string }>,
  knownGameIds: string[],
) {
  for (const [gameId, { state, updatedAt }] of Object.entries(states)) {
    adopt(userId, gameId, state, updatedAt);
  }
  for (const gameId of knownGameIds) {
    if (!(gameId in states) && !readLocal(userId, gameId)) adopt(userId, gameId, null, null);
  }
}

/** Alle lokal gespeicherten Stände eines Profils, für die Kacheln im Launchpad. */
export function localStates(userId: string): Record<string, { state: unknown }> {
  const result: Record<string, { state: unknown }> = {};
  const prefix = `${PREFIX}${userId}.`;
  for (const k of allKeys()) {
    if (!k.startsWith(prefix)) continue;
    const entry = readLocal(userId, k.slice(prefix.length));
    if (entry && entry.state !== null) result[k.slice(prefix.length)] = { state: entry.state };
  }
  return result;
}

/** Wie viele Spielstände eines Profils noch nicht beim Server sind. */
export function pendingCount(userId: string): number {
  const prefix = `${PREFIX}${userId}.`;
  return allKeys().filter(
    (k) => k.startsWith(prefix) && readLocal(userId, k.slice(prefix.length))?.dirty,
  ).length;
}

/** Alles Ungesendete aller Profile nachliefern. */
export async function pushAll(): Promise<void> {
  const pending: [string, string][] = [];
  for (const k of allKeys()) {
    // Profil-IDs enthalten keinen Punkt, Spiel-IDs auch nicht – das erste
    // Trennzeichen genügt.
    const rest = k.slice(PREFIX.length);
    const dot = rest.indexOf('.');
    if (dot < 0) continue;
    const userId = rest.slice(0, dot);
    const gameId = rest.slice(dot + 1);
    if (readLocal(userId, gameId)?.dirty) pending.push([userId, gameId]);
  }
  for (const [userId, gameId] of pending) {
    if ((await push(userId, gameId)) === 'offline') return;
  }
}

/**
 * Stände von Profilen, die es auf dem Server nicht mehr gibt, wegräumen –
 * sonst versucht der Abgleich ewig, sie hochzuladen.
 */
export function forgetOtherUsers(userIds: string[]) {
  const keep = new Set(userIds);
  for (const k of allKeys()) {
    if (keep.has(k.slice(PREFIX.length).split('.')[0])) continue;
    memory.delete(k);
    localStorage.removeItem(k);
  }
}

/** Beim Start und immer, wenn das Netz oder die App zurückkommt, nachliefern. */
export function startSync() {
  const run = () => void pushAll();
  window.addEventListener('online', run);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') run();
  });
  run();
}
