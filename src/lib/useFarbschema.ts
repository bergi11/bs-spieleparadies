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
}

const cacheKey = (userId: string) => `bsp.farbschema.${userId}`;

// Dieselbe Farbe wie `--bg` im jeweiligen Schema – färbt auf dem Handy die
// Browserleiste mit.
const THEME_COLOR: Record<Farbschema, string> = { dunkel: '#12121a', hell: '#ffffff' };

function lesen(userId: string | null): Farbschema | null {
  if (!userId) return null;
  const wert = localStorage.getItem(cacheKey(userId));
  return wert === 'hell' || wert === 'dunkel' ? wert : null;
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
 * Farbschema des aktiven Profils. Der Wert aus dem `localStorage` wirkt sofort,
 * der vom Server kommt nach und gewinnt – außer man hat inzwischen selbst
 * umgeschaltet.
 */
export function useFarbschema(userId: string | null) {
  const [schema, setSchema] = useState<Farbschema>(() => lesen(userId) ?? 'dunkel');
  const geaendert = useRef(false);
  const geladen = useRef<Einstellungen>({});

  useEffect(() => {
    // Ohne Profil (Anmeldung, Profilauswahl) bleibt das zuletzt gezeigte Schema.
    if (!userId) return;
    let cancelled = false;
    geaendert.current = false;
    geladen.current = {};
    setSchema(lesen(userId) ?? 'dunkel');

    api
      .loadSave<Einstellungen>(userId, EINSTELLUNGEN_ID)
      .then(({ state }) => {
        if (cancelled) return;
        geladen.current = geaendert.current
          ? { ...state, farbschema: geladen.current.farbschema }
          : (state ?? {});
        const remote = state?.farbschema;
        if (!geaendert.current && (remote === 'hell' || remote === 'dunkel')) {
          setSchema(remote);
          localStorage.setItem(cacheKey(userId), remote);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (userId) anwenden(schema);
  }, [userId, schema]);

  const waehlen = useCallback(
    (next: Farbschema) => {
      if (!userId) return;
      geaendert.current = true;
      setSchema(next);
      localStorage.setItem(cacheKey(userId), next);
      // Andere Felder, die hier später einmal liegen, bleiben erhalten.
      geladen.current = { ...geladen.current, farbschema: next };
      // Schlägt das Schreiben fehl, gilt die Wahl immerhin auf diesem Gerät.
      api.putSave(userId, EINSTELLUNGEN_ID, geladen.current).catch(() => undefined);
    },
    [userId],
  );

  return { schema, waehlen } as const;
}
