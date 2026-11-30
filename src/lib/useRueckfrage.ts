import { useEffect, useState } from 'react';

/** So lange wartet ein Knopf mit Rückfrage auf den zweiten Druck. */
const RUECKFRAGE_MS = 3000;

/**
 * Ein Knopf, der erst beim zweiten Druck innerhalb kurzer Zeit auslöst – für
 * Tipps, die etwas kosten, und fürs Aufgeben. Liefert, ob die Rückfrage gerade
 * offen ist, die Druckfunktion und eine Funktion, die die Rückfrage vergisst.
 */
export function useRueckfrage(): [boolean, (aktion: () => void) => void, () => void] {
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    if (!offen) return;
    const timer = setTimeout(() => setOffen(false), RUECKFRAGE_MS);
    return () => clearTimeout(timer);
  }, [offen]);
  const druecken = (aktion: () => void) => {
    if (offen) {
      setOffen(false);
      aktion();
    } else setOffen(true);
  };
  return [offen, druecken, () => setOffen(false)];
}
