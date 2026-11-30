import type { ComponentType } from 'react';
import type { User } from '../lib/api';
import { Wordle } from './wordle/Wordle';
import { mergeSaves as mergeWordle } from './wordle/logic';
import { WordPuzzle } from './wordpuzzle/WordPuzzle';
import { Clever } from './clever/Clever';
import { CleverHochDrei } from './clever3/CleverHochDrei';
import { Hangman } from './hangman/Hangman';
import { Intersections } from './intersections/Intersections';
import { Skyscrapers } from './skyscrapers/Skyscrapers';
import { Nonogram } from './nonogram/Nonogram';
import { Bridges } from './bridges/Bridges';
import { Crossword } from './crossword/Crossword';
import { Blocks } from './blocks/Blocks';
import { Waudoku } from './waudoku/Waudoku';
import { Sudoku } from './sudoku/Sudoku';
import { Chess } from './chess/Chess';

export interface GameProps {
  user: User;
  onExit: () => void;
}

export interface GameDefinition {
  id: string;
  title: string;
  tagline: string;
  icon: string;
  accent: string;
  component: ComponentType<GameProps>;
  /** Kurzer Fortschrittstext für die Kachel im Launchpad. */
  summary?: (state: unknown) => string | null;
  /**
   * Wert für die Bestenliste – höher ist besser. `null`, wenn noch nichts
   * zu werten ist. `text` steht in der Liste, `wert` bestimmt die Reihenfolge.
   */
  bestwert?: (state: unknown) => { wert: number; text: string } | null;
  /**
   * Führt zwei Stände zusammen, wenn offline auf zwei Geräten am selben Profil
   * gespielt wurde. Ohne Angabe gewinnt der zuletzt gespielte.
   */
  merge?: (local: unknown, remote: unknown) => unknown;
}

/**
 * Zentrale Liste aller Spiele. Ein neues Spiel braucht nur eine Komponente
 * und einen Eintrag hier – Launchpad und Routing ziehen sich den Rest.
 */
export const GAMES: GameDefinition[] = [
  {
    id: 'wordle',
    title: 'Wörtchen',
    tagline: 'Tägliches Worträtsel',
    icon: '🔤',
    accent: '#3ddc97',
    component: Wordle,
    summary: (state) => {
      const s = state as { stats?: { played?: number; streak?: number } } | null;
      if (!s?.stats?.played) return null;
      const { played = 0, streak = 0 } = s.stats;
      return `${played} gespielt · Serie ${streak}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { won?: number; maxStreak?: number } } | null;
      if (!s?.stats?.won) return null;
      const { won = 0, maxStreak = 0 } = s.stats;
      return { wert: won, text: `${won} gelöst · beste Serie ${maxStreak}` };
    },
    merge: mergeWordle,
  },
  {
    id: 'wordpuzzle',
    title: 'Wortsalat',
    tagline: 'Buchstaben zu Wörtern verbinden',
    icon: '🔡',
    accent: '#ffb703',
    component: WordPuzzle,
    summary: (state) => {
      const s = state as { level?: number; bonusTotal?: number } | null;
      if (!s?.level) return null;
      const bonus = s.bonusTotal ?? 0;
      return bonus ? `Level ${s.level} · ✦ ${bonus}` : `Level ${s.level}`;
    },
    bestwert: (state) => {
      const s = state as { solved?: number; bonusTotal?: number } | null;
      if (!s?.solved) return null;
      return { wert: s.solved, text: `${s.solved} Level · ✦ ${s.bonusTotal ?? 0}` };
    },
  },
  {
    id: 'clever',
    title: 'Clever 4Ever',
    tagline: 'Würfelspiel, Solo',
    icon: '🎲',
    accent: '#ff8c42',
    component: Clever,
    summary: (state) => {
      const s = state as { laufend?: unknown; beste?: number; partien?: number } | null;
      if (s?.laufend) return 'Partie läuft';
      if (!s?.partien) return null;
      return `${s.partien} Partien · beste ${s.beste ?? 0}`;
    },
    bestwert: (state) => {
      const s = state as { beste?: number; partien?: number } | null;
      if (!s?.partien) return null;
      return { wert: s.beste ?? 0, text: `${s.beste ?? 0} Punkte · ${s.partien} Partien` };
    },
  },
  {
    id: 'clever3',
    title: 'Clever hoch drei',
    tagline: 'Würfelspiel, Solo',
    icon: '🦊',
    accent: '#2ec4b6',
    component: CleverHochDrei,
    summary: (state) => {
      const s = state as { laufend?: unknown; beste?: number; partien?: number } | null;
      if (s?.laufend) return 'Partie läuft';
      if (!s?.partien) return null;
      return `${s.partien} Partien · beste ${s.beste ?? 0}`;
    },
    bestwert: (state) => {
      const s = state as { beste?: number; partien?: number } | null;
      if (!s?.partien) return null;
      return { wert: s.beste ?? 0, text: `${s.beste ?? 0} Punkte · ${s.partien} Partien` };
    },
  },
  {
    id: 'hangman',
    title: 'Galgenmännchen',
    tagline: 'Buchstaben raten, Strich für Strich',
    icon: '🪢',
    accent: '#ff5d8f',
    component: Hangman,
    summary: (state) => {
      const s = state as { stats?: { played?: number; streak?: number } } | null;
      if (!s?.stats?.played) return null;
      const { played = 0, streak = 0 } = s.stats;
      return `${played} gespielt · Serie ${streak}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { won?: number; maxStreak?: number } } | null;
      if (!s?.stats?.won) return null;
      const { won = 0, maxStreak = 0 } = s.stats;
      return { wert: won, text: `${won} gerettet · beste Serie ${maxStreak}` };
    },
  },
  {
    id: 'intersections',
    title: 'Schnittpunkte',
    tagline: 'Wörter für Zeile und Spalte finden',
    icon: '✚',
    accent: '#4cc9f0',
    component: Intersections,
    summary: (state) => {
      const s = state as { raetsel?: number; stats?: { geloest?: number } } | null;
      if (!s?.raetsel) return null;
      const geloest = s.stats?.geloest ?? 0;
      return geloest ? `Rätsel ${s.raetsel} · ${geloest} gelöst` : `Rätsel ${s.raetsel}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { geloest?: number; makellos?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { geloest = 0, makellos = 0 } = s.stats;
      return { wert: geloest, text: `${geloest} gelöst · ${makellos} ohne Tipp` };
    },
  },
  {
    id: 'skyscrapers',
    title: 'Wolkenkratzer',
    tagline: 'Häuser zählen, Höhen ausschließen',
    icon: '🏙️',
    accent: '#c77dff',
    component: Skyscrapers,
    summary: (state) => {
      const s = state as { raetsel?: number; stats?: { geloest?: number } } | null;
      if (!s?.raetsel) return null;
      const geloest = s.stats?.geloest ?? 0;
      return geloest ? `Rätsel ${s.raetsel} · ${geloest} gelöst` : `Rätsel ${s.raetsel}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { geloest?: number; makellos?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { geloest = 0, makellos = 0 } = s.stats;
      return { wert: geloest, text: `${geloest} gelöst · ${makellos} ohne Tipp` };
    },
  },
  {
    id: 'nonogram',
    title: 'Bildgitter',
    tagline: 'Zahlen am Rand, Bild im Gitter',
    icon: '🖼️',
    accent: '#f4a261',
    component: Nonogram,
    summary: (state) => {
      const s = state as { bild?: number; stats?: { geloest?: number } } | null;
      if (!s?.bild) return null;
      const geloest = s.stats?.geloest ?? 0;
      return geloest ? `Bild ${s.bild} · ${geloest} gelöst` : `Bild ${s.bild}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { geloest?: number; makellos?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { geloest = 0, makellos = 0 } = s.stats;
      return { wert: geloest, text: `${geloest} gelöst · ${makellos} ohne Tipp` };
    },
  },
  {
    id: 'bridges',
    title: 'Brücken',
    tagline: 'Inseln zu einem Netz verbinden',
    icon: '🌉',
    accent: '#2a9d8f',
    component: Bridges,
    summary: (state) => {
      const s = state as { raetsel?: number; stats?: { geloest?: number } } | null;
      if (!s?.raetsel) return null;
      const geloest = s.stats?.geloest ?? 0;
      return geloest ? `Rätsel ${s.raetsel} · ${geloest} gelöst` : `Rätsel ${s.raetsel}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { geloest?: number; makellos?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { geloest = 0, makellos = 0 } = s.stats;
      return { wert: geloest, text: `${geloest} gelöst · ${makellos} ohne Tipp` };
    },
  },
  {
    id: 'crossword',
    title: 'Kreuzchen',
    tagline: 'Mini-Kreuzworträtsel, fünf mal fünf',
    icon: '📝',
    accent: '#5b8cff',
    component: Crossword,
    summary: (state) => {
      const s = state as { raetsel?: number; stats?: { geloest?: number } } | null;
      if (!s?.raetsel) return null;
      const geloest = s.stats?.geloest ?? 0;
      return geloest ? `Rätsel ${s.raetsel} · ${geloest} gelöst` : `Rätsel ${s.raetsel}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { geloest?: number; makellos?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { geloest = 0, makellos = 0 } = s.stats;
      return { wert: geloest, text: `${geloest} gelöst · ${makellos} ohne Tipp` };
    },
  },
  {
    id: 'blocks',
    title: 'Klötzchen',
    tagline: 'Formen legen, Reihen räumen',
    icon: '🧱',
    accent: '#8ac926',
    component: Blocks,
    summary: (state) => {
      const s = state as {
        partie?: { vorbei?: boolean; punkte?: number } | null;
        beste?: number;
        partien?: number;
      } | null;
      if (s?.partie && !s.partie.vorbei) return `Partie läuft · ${s.partie.punkte ?? 0} Punkte`;
      if (!s?.partien) return null;
      return `${s.partien} Partien · beste ${s.beste ?? 0}`;
    },
    bestwert: (state) => {
      const s = state as { beste?: number; partien?: number } | null;
      if (!s?.partien) return null;
      return { wert: s.beste ?? 0, text: `${s.beste ?? 0} Punkte · ${s.partien} Partien` };
    },
  },
  {
    id: 'waudoku',
    title: 'Waudoku',
    tagline: 'Hunde verteilen, keiner berührt den anderen',
    icon: '🐶',
    accent: '#ff8fa3',
    component: Waudoku,
    summary: (state) => {
      const s = state as { stats?: { punkte?: number; geloest?: number; serie?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { punkte = 0, serie = 0 } = s.stats;
      return `${punkte} Punkte · Serie ${serie}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { punkte?: number; geloest?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { punkte = 0, geloest = 0 } = s.stats;
      return { wert: punkte, text: `${punkte} Punkte · ${geloest} gelöst` };
    },
  },
  {
    id: 'sudoku',
    title: 'Sudoku',
    tagline: 'Neun Ziffern, jede einmal',
    icon: '🔢',
    accent: '#4dabf7',
    component: Sudoku,
    summary: (state) => {
      const s = state as { stats?: { punkte?: number; geloest?: number; serie?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { punkte = 0, serie = 0 } = s.stats;
      return `${punkte} Punkte · Serie ${serie}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { punkte?: number; geloest?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { punkte = 0, geloest = 0 } = s.stats;
      return { wert: punkte, text: `${punkte} Punkte · ${geloest} gelöst` };
    },
  },
  {
    id: 'chess',
    title: 'Schachmatt',
    tagline: 'Matt in eins, zwei oder drei',
    icon: '♟️',
    accent: '#d4a373',
    component: Chess,
    summary: (state) => {
      const s = state as { stats?: { punkte?: number; geloest?: number; serie?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { punkte = 0, serie = 0 } = s.stats;
      return `${punkte} Punkte · Serie ${serie}`;
    },
    bestwert: (state) => {
      const s = state as { stats?: { punkte?: number; geloest?: number } } | null;
      if (!s?.stats?.geloest) return null;
      const { punkte = 0, geloest = 0 } = s.stats;
      return { wert: punkte, text: `${punkte} Punkte · ${geloest} gelöst` };
    },
  },
];

export const gameById = (id: string) => GAMES.find((game) => game.id === id);
