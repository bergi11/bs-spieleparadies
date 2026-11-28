/**
 * Geläufige deutsche Hauptwörter, wie sie "Galgenmännchen" und "Wörtchen"
 * als Rätselwörter brauchen. Drei Quellen:
 *
 *  - Wiktionary-Substantive aus gambolputty/german-nouns (MIT, Daten CC BY-SA).
 *    Liefert die Wortart und die Beugung – daran erkennen wir, was wirklich ein
 *    Hauptwort ist und was nur zufällig groß geschrieben wird.
 *  - Wortliste des Wortspiels Tanglet, gespiegelt in kamilmielnik/
 *    scrabble-dictionaries. Sie enthält keine Eigennamen, sortiert also Städte
 *    und Vornamen aus, die in Wiktionary zusätzlich als Substantiv stehen.
 *  - Häufigkeitsliste aus hermitdave/FrequencyWords für die Reihenfolge: nur die
 *    geläufigsten Wörter kommen ins Spiel.
 *
 * Umlaute und ß bleiben außen vor – die Bildschirmtastaturen der Spiele haben
 * dafür keine Tasten, solche Wörter wären also gar nicht zu erraten.
 */

const NOUNS = 'https://raw.githubusercontent.com/gambolputty/german-nouns/master/german_nouns/nouns.csv';
const WORDLIST =
  'https://raw.githubusercontent.com/kamilmielnik/scrabble-dictionaries/master/german/german.txt';
const FREQUENCY =
  'https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/de/de_50k.txt';

/**
 * Wortarten, die kein Rätselwort abgeben. "adjektivische Deklination" trifft
 * die Fälle wie "die Kleine" oder "der Beste": laut Wiktionary Substantive,
 * gelesen aber als Eigenschaftswort.
 */
const SKIP_POS =
  /Vorname|Nachname|Toponym|Eigenname|Abkürzung|Akronym|Affix|Suffix|Präfix|Gebundenes|Straßenname|adjektivische Deklination/;

export async function fetchText(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} → HTTP ${response.status}`);
  return response.text();
}

/** CSV-Zeile in Felder zerlegen; Felder dürfen in Anführungszeichen stehen. */
function splitCsv(line) {
  const fields = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (line[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      fields.push(field);
      field = '';
    } else field += char;
  }

  fields.push(field);
  return fields;
}

/**
 * Liefert `nouns` (Wort in Großbuchstaben → Rang in der Häufigkeitsliste,
 * kleiner heißt geläufiger) und `wordlist`, die ganze Tanglet-Liste in
 * Großbuchstaben – die taugt auch als Liste erlaubter Eingaben.
 */
export async function commonNouns({ minLength, maxLength, blocklist }) {
  const [rawNouns, rawWordlist, rawFrequency] = await Promise.all([
    fetchText(NOUNS),
    fetchText(WORDLIST),
    fetchText(FREQUENCY),
  ]);

  const wordlist = new Set(rawWordlist.split(/\r?\n/).map((line) => line.trim().toUpperCase()));

  const rank = new Map();
  rawFrequency.split(/\r?\n/).forEach((line, index) => {
    const word = line.split(' ')[0];
    if (word && !rank.has(word)) rank.set(word, index);
  });

  const [header, ...rows] = rawNouns.split(/\r?\n/);
  const columns = splitCsv(header);
  const columnAt = (name) => {
    const index = columns.indexOf(name);
    if (index < 0) throw new Error(`Spalte "${name}" fehlt – Format der Wiktionary-Daten geändert?`);
    return index;
  };

  const LEMMA = columnAt('lemma');
  const POS = columnAt('pos');
  const GENUS = [columnAt('genus'), columnAt('genus 1'), columnAt('genus 2')];
  /** Alle Spalten, in denen eine Mehrzahlform stehen kann. */
  const PLURAL = columns
    .map((name, index) => (name.startsWith('nominativ plural') ? index : -1))
    .filter((index) => index >= 0);

  /** Reines A–Z mit passender Länge, erster Buchstabe groß. */
  const shape = new RegExp(`^[A-Z][a-z]{${minLength - 1},${maxLength - 1}}$`);
  const nouns = new Map();

  for (const row of rows) {
    if (!row) continue;
    const fields = splitCsv(row);

    const lemma = fields[LEMMA];
    const pos = fields[POS] ?? '';
    if (!pos.includes('Substantiv') || SKIP_POS.test(pos)) continue;
    if (!shape.test(lemma)) continue;

    /**
     * Sächlich und ohne Mehrzahl: das sind fast durchweg die substantivierten
     * Verben und Partikeln – "das Gehen", "das Jetzt", "das Nichts". Als
     * Rätselwort taugen sie nicht, weil sie sich wie ein Verb lesen.
     */
    const genus = GENUS.map((index) => fields[index]).filter(Boolean);
    const hasPlural = PLURAL.some((index) => fields[index]);
    if (genus.length === 1 && genus[0] === 'n' && !hasPlural) continue;

    const word = lemma.toUpperCase();
    if (blocklist.has(word) || nouns.has(word)) continue;
    // Ohne Eintrag in der Spielwortliste ist es ein Eigenname, ohne Rang in der
    // Häufigkeitsliste kennt es niemand.
    if (!wordlist.has(word)) continue;

    const place = rank.get(lemma.toLowerCase());
    if (place === undefined) continue;

    nouns.set(word, place);
  }

  return { nouns, wordlist };
}
