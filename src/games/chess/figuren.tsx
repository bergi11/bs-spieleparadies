import type { ReactNode } from 'react';
import { BAUER, DAME, KOENIG, LAEUFER, SPRINGER, TURM } from './logic';

/**
 * Die Schachfiguren, selbst gezeichnet. Unicode-Figuren sähen auf jedem Handy
 * anders aus, und iOS macht aus dem Bauern ein buntes Emoji.
 *
 * Gezeichnet auf 45×45. Füllung, Umriss und die feinen Linien kommen aus
 * CSS-Variablen, damit weiße und schwarze Figuren dieselben Pfade teilen.
 */
const SOCKEL = <rect x="11" y="34" width="23" height="5" rx="2" />;

const FORMEN: Record<number, ReactNode> = {
  [BAUER]: (
    <>
      <path d="M16.5 34c.6-6 2.4-10.2 4.3-13.2h3.4c1.9 3 3.7 7.2 4.3 13.2z" />
      <circle cx="22.5" cy="15.5" r="5.2" />
      {SOCKEL}
    </>
  ),
  [TURM]: (
    <>
      <path d="M14.5 34 16 18.5h13L30.5 34z" />
      <path d="M12.5 18.5V10h4.3v3.6h3.6V10h4.2v3.6h3.6V10h4.3v8.5z" />
      <path className="figur-linie" d="M16 18.5h13M15 30.5h15" />
      {SOCKEL}
    </>
  ),
  [LAEUFER]: (
    <>
      <path d="M16 31c-2.2-6.2.6-12.5 6.5-18 5.9 5.5 8.7 11.8 6.5 18z" />
      <circle cx="22.5" cy="9" r="2.8" />
      <rect x="14.5" y="30" width="16" height="4" rx="1.5" />
      <path className="figur-linie" d="m20 18 5.5 5.5" />
      {SOCKEL}
    </>
  ),
  [DAME]: (
    <>
      <path d="M12 34 9 16.5l6.5 8.5 1.3-12 4 11 1.7-13 1.7 13 4-11 1.3 12 6.5-8.5-3 17.5z" />
      <circle cx="9" cy="14.5" r="2.4" />
      <circle cx="16.8" cy="11.5" r="2.4" />
      <circle cx="22.5" cy="9.5" r="2.4" />
      <circle cx="28.2" cy="11.5" r="2.4" />
      <circle cx="36" cy="14.5" r="2.4" />
      <path className="figur-linie" d="M13.5 30h18" />
      {SOCKEL}
    </>
  ),
  [KOENIG]: (
    <>
      <path d="M12.5 34c-2.6-6.4-1.6-12.6 3.6-13.8 3.2-.7 5.4 1.6 6.4 4.3 1-2.7 3.2-5 6.4-4.3 5.2 1.2 6.2 7.4 3.6 13.8z" />
      <path d="M19.2 21.5c-.6-4.6 6-4.6 6.6 0l-3.3 4z" />
      <path d="M21.2 5h2.6v4h3.6v2.6h-3.6v5.6h-2.6v-5.6h-3.6V9h3.6z" />
      <path className="figur-linie" d="M14 30h17" />
      {SOCKEL}
    </>
  ),
  [SPRINGER]: (
    <>
      <path d="M12.5 39c.2-6.6 2.8-10.6 6.2-14.2-1.6.5-3.3 1-4.8 1.6l-2.2 1.2c-1.7.6-3-.6-2.6-2.2l1.3-4.4c1.6-4.2 4.5-7 8.3-8.4l1.7-4 2.6 3.7c6.9 1.3 10.7 7.6 11.3 14.7.4 4.4-.1 8.5-.8 12z" />
      <circle className="figur-auge" cx="18" cy="15.6" r="1.4" />
      <path className="figur-linie" d="M23.8 10.8c4 1.9 6.1 5.3 7 9.5" />
    </>
  ),
};

export function Figur({ figur, className }: { figur: number; className?: string }) {
  const art = Math.abs(figur);
  return (
    <svg
      viewBox="0 0 45 45"
      className={`figur ${figur > 0 ? 'figur-weiss' : 'figur-schwarz'}${className ? ` ${className}` : ''}`}
      aria-hidden="true"
    >
      {FORMEN[art]}
    </svg>
  );
}

/** Für die Auswahl bei der Umwandlung, in der Reihenfolge, in der man sie meist braucht. */
export const UMWANDLUNG = [DAME, TURM, LAEUFER, SPRINGER];
