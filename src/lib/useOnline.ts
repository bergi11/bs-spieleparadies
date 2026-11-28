import { useEffect, useState } from 'react';
import { isReachable, onReachableChange } from './api';

/**
 * Ob gerade Verbindung zum Server besteht: Das Gerät meldet Netz, und die
 * letzte Anfrage ist angekommen. Nur für Hinweise – der Abgleich verlässt
 * sich nicht darauf.
 */
export function useOnline() {
  const check = () => navigator.onLine && isReachable();
  const [online, setOnline] = useState(check);
  useEffect(() => {
    const update = () => setOnline(check());
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    const stop = onReachableChange(update);
    update();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      stop();
    };
  }, []);
  return online;
}
