/**
 * Erzeugt die Wortliste für "Galgenmännchen".
 *
 *   node scripts/build-hangman.mjs
 *
 * Gesucht sind Hauptwörter, die man ohne Nachdenken kennt und die sich Buchstabe
 * für Buchstabe erraten lassen. Woher sie kommen, steht in lib/common-nouns.mjs.
 */
import { writeFile } from 'node:fs/promises';
import { commonNouns } from './lib/common-nouns.mjs';

const OUT = new URL('../src/games/hangman/words.json', import.meta.url);

const MIN_LENGTH = 5;
const MAX_LENGTH = 12;
/** So viele Wörter landen im Spiel – die häufigsten zuerst. */
const WORD_COUNT = 2000;

/**
 * Was die Filter nicht greifen: Wörter, die zwar als Hauptwort in Wiktionary
 * stehen, im Alltag aber ein Verb, ein Zahlwort oder eine Anrede sind – und
 * derbe Ausdrücke, die hier niemand vor sich sehen will.
 */
const BLOCKLIST = new Set(
  `ETWAS EINER EINEN UNTER NAMEN DENKE WARTE SCHAU BLEIBE SUCHE GLAUBEN TREFFEN
   GEFALLEN GESCHEHEN SCHREIBEN STECKEN STECHEN KEHRE SCHENK WILLEN BISSCHEN
   LEIDER WEISE TOLLE MEINEN WAREN VERGESSEN SPRECHEN VERLANGEN GESAGT
   SOWIESO TOTAL NORMAL PERFEKT ELEGANT ROYAL FLACH BITTER IDEAL SCHADE ERNST
   SECHS SIEBEN DREIZEHN VIERZEHN SECHZEHN SIEBZEHN ACHTZEHN NEUNZEHN ZWANZIG
   HUNDERT TAUSEND
   HALLO DADDY MOMMY MADAME MISTER BUTCH MARINES UNTERTITEL
   ARSCH ARSCHLOCH WICHSER NEGER NUTTE SCHLAMPE FOTZE MUSCHI TITTEN PENNER
   SPASTI KANAKE ZIGEUNER MISSGEBURT DRECKSACK MISTKERL VAGINA PENIS BUSEN
   SCHWUCHTEL TUNTE HUREN BORDELL`
    .split(/\s+/)
    .filter(Boolean),
);

const { nouns: found } = await commonNouns({
  minLength: MIN_LENGTH,
  maxLength: MAX_LENGTH,
  blocklist: BLOCKLIST,
});

const words = [...found.entries()]
  .sort((a, b) => a[1] - b[1])
  .slice(0, WORD_COUNT)
  .map(([word]) => word)
  .sort();

await writeFile(OUT, JSON.stringify(words));

const byLength = {};
for (const word of words) byLength[word.length] = (byLength[word.length] ?? 0) + 1;
console.log(`${words.length} Wörter geschrieben.`);
console.log(
  Object.keys(byLength)
    .sort((a, b) => a - b)
    .map((length) => `${length}: ${byLength[length]}`)
    .join(', '),
);
