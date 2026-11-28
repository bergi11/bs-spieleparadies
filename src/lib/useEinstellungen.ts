import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';

export type Farbschema = 'dunkel' | 'hell';

/**
 * Die Einstellungen eines Profils liegen wie ein Spielstand in `saves`, unter
 * einer ID, die kein Spiel tragen darf. So braucht es weder eine neue Tabelle
 * noch einen neuen Endpunkt, und die Wahl gilt auf jedem Gerät.
 */
export const EINSTELLUNGEN_ID = 'einstellungen';

interface Einstellungen {
  farbschema?: Farbschema;
  /** Spiel-IDs in der Reihenfolge, in der sie markiert wurden. */
  favoriten?: string[];
}

type Feld = keyof Einstellungen;

const cacheKey = (userId: string) => `bsp.farbschema.${userId}`;
const favoritenKey = (userId: string) => `bsp.favoriten.${userId}`;
// Felder, deren Änderung den Server noch nicht erreicht hat. Sie gewinnen beim
// nächsten Laden gegen den Serverstand, sonst ginge eine Wahl im Funkloch verloren.
const offenKey = (userId: string) => `bsp.einstellungen.offen.${userId}`;

// Dieselbe Farbe wie `--bg` im jeweiligen Schema – färbt auf dem Handy die
// Browserleiste mit.
const THEME_COLOR: Record<Farbschema, string> = { dunkel: '#12121a', hell: '#ffffff' };

function istSchema(wert: unknown): wert is Farbschema {
  return wert === 'hell' || wert === 'dunkel';
}

function istFavoritenliste(wert: unknown): wert is string[] {
  return Array.isArray(wert) && wert.every((id) => typeof id === 'string');
}

function lesen(userId: string | null): Farbschema | null {
  if (!userId) return null;
  const wert = localStorage.getItem(cacheKey(userId));
  return istSchema(wert) ? wert : null;
}

function jsonLesen(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function favoritenLesen(userId: string | null): string[] {
  if (!userId) return [];
  const wert = jsonLesen(favoritenKey(userId));
  return istFavoritenliste(wert) ? wert : [];
}

function offeneLesen(userId: string): Feld[] {
  const wert = jsonLesen(offenKey(userId));
  return Array.isArray(wert) ? wert.filter((f): f is Feld => f === 'farbschema' || f === 'favoriten') : [];
}

function offeneSchreiben(userId: string, felder: Iterable<Feld>) {
  const liste = [...new Set(felder)];
  if (liste.length) localStorage.setItem(offenKey(userId), JSON.stringify(liste));
  else localStorage.removeItem(offenKey(userId));
}

export function anwenden(schema: Farbschema) {
  document.documentElement.dataset.farbschema = schema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[schema]);
}

/** Vor dem ersten Rendern aufrufen, damit die Seite nicht erst dunkel aufblitzt. */
export function zuletztGewaehltesAnwenden(lastUserId: string | null) {
  anwenden(lesen(lastUserId) ?? 'dunkel');
}

/**
 * Einstellungen des aktiven Profils: Farbschema und Favoriten. Die Werte aus
 * dem `localStorage` wirken sofort, die vom Server kommen nach und gewinnen –
 * außer man hat inzwischen selbst etwas geändert.
 */
export function useEinstellungen(userId: string | null) {
  const [schema, setSchema] = useState<Farbschema>(() => lesen(userId) ?? 'dunkel');
  const [favoriten, setFavoriten] = useState<string[]>(() => favoritenLesen(userId));
  // Felder, die seit dem Laden auf diesem Gerät geändert wurden.
  const geaendert = useRef(new Set<Feld>());
  const geladen = useRef<Einstellungen>({});

  const speichern = useCallback((id: string, felder: Feld[]) => {
    offeneSchreiben(id, [...offeneLesen(id), ...felder]);
    api
      .putSave(id, EINSTELLUNGEN_ID, geladen.current)
      .then(() => offeneSchreiben(id, []))
      // Schlägt das Schreiben fehl, gilt die Wahl immerhin auf diesem Gerät
      // und geht beim nächsten Laden mit raus.
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    // Ohne Profil (Anmeldung, Profilauswahl) bleibt das zuletzt gezeigte Schema.
    if (!userId) return;
    let cancelled = false;
    const offen = offeneLesen(userId);
    geaendert.current = new Set(offen);
    const lokal: Einstellungen = { farbschema: lesen(userId) ?? undefined, favoriten: favoritenLesen(userId) };
    geladen.current = lokal;
    setSchema(lokal.farbschema ?? 'dunkel');
    setFavoriten(lokal.favoriten ?? []);

    api
      .loadSave<Einstellungen>(userId, EINSTELLUNGEN_ID)
      .then(({ state }) => {
        if (cancelled) return;
        const remote = state ?? {};
        const next: Einstellungen = { ...remote };
        // Lokal Geändertes behält seinen Wert, der Rest kommt vom Server.
        for (const feld of geaendert.current) {
          if (geladen.current[feld] === undefined) delete next[feld];
          else (next as Record<Feld, unknown>)[feld] = geladen.current[feld];
        }
        geladen.current = next;

        if (!geaendert.current.has('farbschema') && istSchema(remote.farbschema)) {
          setSchema(remote.farbschema);
          localStorage.setItem(cacheKey(userId), remote.farbschema);
        }
        if (!geaendert.current.has('favoriten') && istFavoritenliste(remote.favoriten)) {
          setFavoriten(remote.favoriten);
          localStorage.setItem(favoritenKey(userId), JSON.stringify(remote.favoriten));
        }
        if (offen.length) speichern(userId, offen);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [userId, speichern]);

  useEffect(() => {
    if (userId) anwenden(schema);
  }, [userId, schema]);

  const waehlen = useCallback(
    (next: Farbschema) => {
      if (!userId) return;
      geaendert.current.add('farbschema');
      setSchema(next);
      localStorage.setItem(cacheKey(userId), next);
      // Andere Felder bleiben erhalten.
      geladen.current = { ...geladen.current, farbschema: next };
      speichern(userId, ['farbschema']);
    },
    [userId, speichern],
  );

  const favoritUmschalten = useCallback(
    (gameId: string) => {
      if (!userId) return;
      const bisher = geladen.current.favoriten ?? [];
      const next = bisher.includes(gameId)
        ? bisher.filter((id) => id !== gameId)
        : [...bisher, gameId];
      geaendert.current.add('favoriten');
      setFavoriten(next);
      localStorage.setItem(favoritenKey(userId), JSON.stringify(next));
      geladen.current = { ...geladen.current, favoriten: next };
      speichern(userId, ['favoriten']);
    },
    [userId, speichern],
  );

  return { schema, waehlen, favoriten, favoritUmschalten } as const;
}
