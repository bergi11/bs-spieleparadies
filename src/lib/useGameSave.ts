import { useCallback, useEffect, useRef, useState } from 'react';
import { push, readLocal, refresh, subscribe, writeLocal } from './sync';

export type SaveStatus = 'laden' | 'bereit' | 'speichert' | 'fehler';

/**
 * Lädt den Spielstand eines Nutzers und schreibt Änderungen zurück.
 *
 * Jeder Zug liegt sofort lokal (siehe `sync.ts`), deshalb lässt sich auch
 * ohne Netz spielen. Ans Netz geht er verzögert: Das bündelt schnelle Züge
 * zu einem Schreibvorgang, statt bei jedem Tastendruck die Datenbank zu belasten.
 */
export function useGameSave<T>(userId: string, gameId: string, fallback: T) {
  const initial = () => readLocal(userId, gameId);
  const [state, setState] = useState<T>(() => (initial()?.state as T | null) ?? fallback);
  const [status, setStatus] = useState<SaveStatus>(() => (initial() ? 'bereit' : 'laden'));

  const timer = useRef<ReturnType<typeof setTimeout>>();
  const loaded = useRef(false);
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  useEffect(() => {
    let cancelled = false;
    const local = readLocal(userId, gameId);
    loaded.current = local !== null;
    setState((local?.state as T | null) ?? fallbackRef.current);
    setStatus(local ? 'bereit' : 'laden');

    // Der Abgleich kann den Stand ersetzen: beim ersten Laden, oder wenn ein
    // anderes Gerät inzwischen weitergespielt hat.
    const stop = subscribe(userId, gameId, (next) => {
      if (cancelled) return;
      loaded.current = true;
      setState((next as T | null) ?? fallbackRef.current);
      setStatus('bereit');
    });

    void refresh(userId, gameId).then((result) => {
      if (cancelled) return;
      if (result === 'fehler' || (!loaded.current && result === 'offline')) {
        // Ohne Netz und ohne lokale Kopie wissen wir nicht, ob es einen Stand
        // gibt. Dann lieber nichts schreiben als einen echten zu überschreiben.
        setStatus('fehler');
      } else if (readLocal(userId, gameId)) {
        loaded.current = true;
        setStatus('bereit');
      }
    });

    return () => {
      cancelled = true;
      stop();
    };
  }, [userId, gameId]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!readLocal(userId, gameId)?.dirty) return;
    setStatus('speichert');
    const result = await push(userId, gameId);
    // Offline ist kein Fehler: Der Stand liegt lokal und geht später raus.
    setStatus(result === 'fehler' ? 'fehler' : 'bereit');
  }, [userId, gameId]);

  const save = useCallback(
    (updater: T | ((previous: T) => T)) => {
      setState((previous) => {
        const next = typeof updater === 'function' ? (updater as (p: T) => T)(previous) : updater;
        // Vor dem ersten erfolgreichen Laden nichts zurückschreiben – sonst
        // könnte ein leerer Startzustand einen echten Spielstand überschreiben.
        if (loaded.current) {
          writeLocal(userId, gameId, next);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), 600);
        }
        return next;
      });
    },
    [userId, gameId, flush],
  );

  // Beim Verlassen der Seite noch Ausstehendes wegschreiben.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      void flush();
    };
  }, [flush]);

  return { state, save, status } as const;
}
