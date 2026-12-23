import { normalizeName } from "./names.ts";

/** Finds the items for what someone typed, best first. */
export type SearchFunction<T> = (query: string) => T[];

/** How well a word of the query fits a word of an item: lower is better. */
const EXACT = 0;
const START = 1;
const INSIDE = 2;
const NO_MATCH = 255;

/** How many typos a word may have: none in a short word or a number. */
const typosIn = (word: string): number => {
  if (word.length < 4 || /\d/.test(word)) return 0;
  return word.length < 8 ? 1 : 2;
};

/**
 * The typos in `typed` when it is meant as `word`, or as the start of it: a
 * letter missing, extra, wrong, or swapped with the next.
 */
const typosBetween = (typed: string, word: string): number => {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let i = 1; i <= typed.length; i++) {
    const current = [i];
    for (let j = 1; j <= word.length; j++) {
      const same = typed[i - 1] === word[j - 1];
      let typos = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (same ? 0 : 1)
      );
      const swapped =
        typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1];
      if (i > 1 && j > 1 && swapped) {
        typos = Math.min(typos, (beforePrevious[j - 2] ?? 0) + 1);
      }
      current.push(typos);
    }
    beforePrevious = previous;
    previous = current;
  }
  return Math.min(...previous);
};

const compareWords = (typed: string, word: string, maxTypos: number): number => {
  if (word === typed) return EXACT;
  if (word.startsWith(typed)) return START;
  if (word.includes(typed)) return INSIDE;
  if (!maxTypos || word.length < typed.length - maxTypos) return NO_MATCH;
  const typos = typosBetween(typed, word);
  return typos <= maxTypos ? INSIDE + typos : NO_MATCH;
};

/** Whether a whole text is what was typed, starts with it, or neither. */
const compareTexts = (typed: string, texts: readonly string[]): number => {
  if (texts.some((text) => text === typed || text === `the ${typed}`)) return EXACT;
  return texts.some((text) => text.startsWith(typed)) ? START : INSIDE;
};

const withoutSpaces = (text: string) => text.replaceAll(" ", "");

/**
 * A search through the texts of a list. Case, accents and punctuation do not
 * count. Every word of the query has to be in the item, in any order. Only
 * when that finds nothing, words may have typos.
 */
export const createSearch = <T>(
  list: readonly T[],
  textsOf: (item: T) => string[]
): SearchFunction<T> => {
  const texts = list.map((item) => textsOf(item).map(normalizeName));
  /** The places in the list of the items that have a word. */
  const places = new Map<string, number[]>();
  texts.forEach((ofItem, place) => {
    for (const word of new Set(ofItem.flatMap((text) => text.split(" ")))) {
      const known = places.get(word);
      if (known) known.push(place);
      else places.set(word, [place]);
    }
  });

  /** The score of each item for one word of the query. */
  const scoresOf = (typed: string, withTypos: boolean): Uint8Array => {
    const scores = new Uint8Array(list.length).fill(NO_MATCH);
    const maxTypos = withTypos ? typosIn(typed) : 0;
    for (const [word, placesOfWord] of places) {
      const score = compareWords(typed, word, maxTypos);
      if (score === NO_MATCH) continue;
      for (const place of placesOfWord) {
        scores[place] = Math.min(scores[place] ?? NO_MATCH, score);
      }
    }
    return scores;
  };

  const find = (typed: string, withTypos: boolean): T[] => {
    const perWord = typed
      .split(" ")
      .map((word) => scoresOf(word, withTypos));
    const joined = withoutSpaces(typed);
    const found: { item: T; score: number; whole: number; length: number }[] = [];
    list.forEach((item, place) => {
      const ofItem = texts[place] ?? [];
      let score = 0;
      for (const scores of perWord) {
        const ofWord = scores[place] ?? NO_MATCH;
        score += ofWord === NO_MATCH ? Infinity : ofWord;
      }
      if (score === Infinity) {
        // "acdc" for "AC/DC"
        if (!ofItem.some((text) => withoutSpaces(text) === joined)) return;
        score = START;
      }
      found.push({
        item,
        score,
        whole: compareTexts(typed, ofItem),
        length: Math.min(...ofItem.map((text) => text.length)),
      });
    });
    return found
      .sort((a, b) => a.score - b.score || a.whole - b.whole || a.length - b.length)
      .map(({ item }) => item);
  };

  return (query) => {
    const typed = normalizeName(query);
    if (!typed) return [];
    const found = find(typed, false);
    return found.length ? found : find(typed, true);
  };
};
