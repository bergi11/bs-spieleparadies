import React from 'react';
import { createRoot } from 'react-dom/client';
import { App, LAST_USER_KEY } from './App';
import { zuletztGewaehltesAnwenden } from './lib/useEinstellungen';
import { setMerges, startSync } from './lib/sync';
import { GAMES } from './games/registry';
import './styles.css';

zuletztGewaehltesAnwenden(localStorage.getItem(LAST_USER_KEY));

setMerges(
  Object.fromEntries(GAMES.flatMap((game) => (game.merge ? [[game.id, game.merge]] : []))),
);
startSync();

// Nur im Build: Im Entwicklungsserver würde ein Cache jede Änderung verdecken.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
