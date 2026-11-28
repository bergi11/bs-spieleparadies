/**
 * Erzeugt die Wortlisten für "Wörtchen" neu.
 *
 *   node scripts/build-words.mjs
 *
 * Fünf Buchstaben:
 *  - wordle-de (MIT): kuratierte Lösungswörter, im ausgelieferten Bundle
 *    als Array eingebettet. Wir ziehen die drei Wortgruppen heraus – die
 *    kleinste davon ist die Lösungsliste in ihrer Tagesreihenfolge.
 *  - Wortliste von davidak: ergänzt die erlaubten Rateworte.
 *
 * Sechs und sieben Buchstaben: Eine kuratierte Liste wie bei wordle-de gibt
 * es dafür nicht. Die Lösungen sind deshalb die geläufigsten Hauptwörter aus
 * lib/common-nouns.mjs (dieselbe Quelle wie beim Galgenmännchen), von Hand
 * ausgedünnt. Erlaubt ist, was in der Tanglet-Liste (mit allen Beugungsformen)
 * oder bei davidak steht.
 *
 * Die Lösungsliste enthält bewusst keine Umlaute und kein ß. Deshalb
 * beschränken wir auch die Rateworte auf A–Z: die Bildschirmtastatur hat
 * keine Umlauttasten, sonst wären solche Wörter gar nicht eingebbar.
 */
import { writeFile } from 'node:fs/promises';
import { commonNouns, fetchText } from './lib/common-nouns.mjs';

const BUNDLE = 'https://raw.githubusercontent.com/wordle-de/wordle-de.github.io/main/main.js';
const WORTLISTE = 'https://raw.githubusercontent.com/davidak/wortliste/master/wortliste.txt';
const OUT_DIR = new URL('../src/games/wordle/', import.meta.url);

/**
 * Nur reine A-Z-Wörter mit genau fünf Buchstaben. Die Prüfung läuft bewusst
 * vor dem Großschreiben: toUpperCase() macht aus einem ß zwei S, wodurch ein
 * Wort seine Länge wechseln würde.
 */
const plain = (word) => (/^[A-Za-z]{5}$/.test(word) ? word.toUpperCase() : null);

/** Findet zusammenhängende Ketten kurz aufeinanderfolgender Wort-Literale. */
function extractClusters(source) {
  const tokens = [...source.matchAll(/["']([A-Za-zÄÖÜäöüß]{5})["']/g)].map((match) => ({
    word: match[1],
    at: match.index,
  }));

  const clusters = [];
  let current = [tokens[0]];
  for (let i = 1; i < tokens.length; i++) {
    // In einem Array-Literal liegen die Einträge dicht beieinander; ein
    // größerer Abstand bedeutet, dass hier anderer Code steht.
    if (tokens[i].at - tokens[i - 1].at < 12) current.push(tokens[i]);
    else {
      clusters.push(current);
      current = [tokens[i]];
    }
  }
  clusters.push(current);
  return clusters.filter((cluster) => cluster.length > 100);
}

const bundle = await fetchText(BUNDLE);
const clusters = extractClusters(bundle).sort((a, b) => a.length - b.length);
if (clusters.length < 2) throw new Error('Wortgruppen im Bundle nicht gefunden – Format geändert?');

// Die kleinste Gruppe ist die kuratierte Lösungsliste, die übrigen sind
// die alphabetischen Listen zulässiger Eingaben.
const [solutionCluster, ...validClusters] = clusters;
const solutions = [...new Set(solutionCluster.map((token) => plain(token.word)).filter(Boolean))];

const valid = new Set(solutions);
for (const cluster of validClusters) {
  for (const { word } of cluster) {
    const normalised = plain(word);
    if (normalised) valid.add(normalised);
  }
}

const wortliste = await fetchText(WORTLISTE);
for (const line of wortliste.split(/\r?\n/)) {
  const word = plain(line.trim());
  if (word) valid.add(word);
}

await writeFile(new URL('solutions.json', OUT_DIR), JSON.stringify(solutions));
await writeFile(new URL('valid.json', OUT_DIR), JSON.stringify([...valid].sort()));

console.log(`5: ${solutions.length} Lösungswörter, ${valid.size} erlaubte Rateworte geschrieben.`);

// ---------------------------------------------------------------------------
// Sechs und sieben Buchstaben
// ---------------------------------------------------------------------------

const LONG_LENGTHS = [6, 7];
/**
 * So viele Lösungen je Länge. Weil jede Länge nur an etwa jedem dritten Tag
 * drankommt, reicht das für gut fünf Jahre ohne Wiederholung. Weiter hinten in der Häufigkeitsliste kippt es in Fachwörter und Anglizismen;
 * bis hierhin ist die Liste von Hand gesichtet.
 */
const LONG_COUNT = 700;

/**
 * Was die Filter nicht greifen. Die Häufigkeitsliste stammt aus
 * Filmuntertiteln, daher die vielen englischen Wörter und Namen. Dazu Verb-
 * und Eigenschaftswortformen, die Wiktionary auch als Hauptwort führt,
 * Mehrzahlformen, derbe Ausdrücke und alles, was niemand als Tageswort sehen will.
 */
const LONG_BLOCKLIST = new Set(
  `SCHICK VORAUS PACKEN GEMEIN LECKER SCHAFF EXTREM WECKEN HINWEG STEIGE GEWANN
   BACKEN BENIMM BLICKE REIHEN ZWECKE SIMPEL RUTSCH ZELTEN ROMANE SCHUBS FERNER
   ROCKEN STARRE SPRECH KNICKS GURGEL MASSIV PINKEL ZEHNTE LINKER DREIER
   WALKER MICHEL JERSEY COUNTY STEVEN MYLORD ACTION AVENUE MASTER TIMING PARDON
   DINNER STUART SHARON PORTER BLONDE MYLADY MERLIN RANGER POLICE SUMMER CENTER
   MARINA GINGER BARBIE CHRIST BUDDHA PHASER CAESAR KRAMER PASCHA STRIKE YAKUZA
   WAGNER NEWTON AURORA PASCAL DOUBLE WARNER YANKEE SALOON LEAGUE AGENCY MOBILE
   GRAZIE ECLAIR GRINGO CUTTER BEAUTY NOBODY JUMPER BALBOA STOKES MAQUIS BUREAU
   JINGLE NESTOR ATTILA PICKUP CASTOR DIGGER LEADER SPORTS MAGNUM GENFER CIRCUS
   CORPUS KIMBER ESKIMO IRANER MOSLEM HETERO WIENER
   FRESSE NIGGER FREIER SCHISS SPERMA KONDOM PISSER NIPPEL PIMMEL HERPES MACKER
   KLAPSE INZEST FICKER DOMINA SUIZID
   SPRECHE LEISTEN SCHWARZ SCHRIEB SCHWERE SCHIFFE TREIBEN FRISCHE NEGATIV
   VERLASS POSITIV SCHLIEF DEUTSCH SCHALTE SCHENKE PLATTEN MODERNE SCHAUTE
   SCHNEID STOPFEN GEMEINE IDIOTIN STRENGE PARISER VERLAUB FEUCHTE BITTERE
   GROTESK RADIKAL SPATZEN NIEMAND HINTERN
   COLLEGE MEETING WHISKEY SERVICE SHUTTLE DARLING HIGHWAY QUENTIN WEBSITE
   SIGNORA MARQUIS MADONNA COUNTRY CAMELOT STALKER SKIPPER STETSON ALABAMA
   PREMIER JUNGFER PLAYBOY SCOOTER TWITTER GALLIER ANGELUS MASTERS FEELING
   BIGFOOT CUPCAKE GRIZZLY HASHTAG ACCOUNT QUINTUS DINGSDA SCHULZE FORTUNE
   GROUPIE CARTOON BANSHEE SOUNDSO COTTAGE JACUZZI PEANUTS MYSTERY DISPLAY
   SPOILER KOMTESS NANKING ASIATIN CLASSIC VICOMTE ZAMPANO
   BASTARD SCHWANZ GESTAPO ECSTASY TALIBAN UNZUCHT RASSIST SCHLITZ KNACKER
   SPANNER BLOWJOB TRIPPER ANMACHE EINLAUF ORALSEX DSCHINN`
    .split(/\s+/)
    .filter(Boolean),
);

/** Fester Zufall, damit ein neuer Lauf dieselbe Tagesreihenfolge ergibt. */
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(words, seed) {
  const random = seededRandom(seed);
  const result = [...words];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Die langen Ratewortlisten sind groß und landen im Bundle, das auch offline
 * starten muss. Darum stehen sie als ein String: je Wort die Zahl der
 * Buchstaben, die es mit dem vorigen gemeinsam hat, dann der Rest. In der
 * sortierten Liste halbiert das die Größe auch nach gzip. Entpackt wird in
 * src/games/wordle/words.ts (`unpackSorted`).
 */
function packSorted(words) {
  let packed = '';
  let previous = '';
  for (const word of words) {
    let shared = 0;
    // Höchstens neun, damit es eine Ziffer bleibt; mindestens ein Buchstabe
    // muss folgen, sonst fehlte die Grenze zum nächsten Wort.
    while (shared < Math.min(9, word.length - 1) && word[shared] === previous[shared]) shared++;
    packed += shared + word.slice(shared);
    previous = word;
  }
  return packed;
}

const { nouns, wordlist } = await commonNouns({
  minLength: Math.min(...LONG_LENGTHS),
  maxLength: Math.max(...LONG_LENGTHS),
  blocklist: LONG_BLOCKLIST,
});

for (const length of LONG_LENGTHS) {
  const exact = new RegExp(`^[A-Za-z]{${length}}$`);
  const fits = (word) => (exact.test(word) ? word.toUpperCase() : null);

  // Alphabetisch vor dem Mischen: so hängt die Tagesreihenfolge nur von der
  // Auswahl ab, nicht davon, wie die Häufigkeitsliste Gleichstände ordnet.
  const picked = [...nouns.entries()]
    .filter(([word]) => word.length === length)
    .sort((a, b) => a[1] - b[1])
    .slice(0, LONG_COUNT)
    .map(([word]) => word)
    .sort();
  const longSolutions = shuffled(picked, length);

  const longValid = new Set(longSolutions);
  for (const word of wordlist) {
    const normalised = fits(word);
    if (normalised) longValid.add(normalised);
  }
  for (const line of wortliste.split(/\r?\n/)) {
    const normalised = fits(line.trim());
    if (normalised) longValid.add(normalised);
  }

  await writeFile(new URL(`solutions${length}.json`, OUT_DIR), JSON.stringify(longSolutions));
  await writeFile(new URL(`valid${length}.json`, OUT_DIR), JSON.stringify(packSorted([...longValid].sort())));
  console.log(`${length}: ${longSolutions.length} Lösungswörter, ${longValid.size} erlaubte Rateworte geschrieben.`);
}
