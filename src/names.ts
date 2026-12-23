/** Letters that do not decompose into a base letter and a mark. */
const FOLDED: Record<string, string> = {
  Æ: "AE",
  Ð: "D",
  Đ: "D",
  Ħ: "H",
  Ĳ: "IJ",
  Ŀ: "L",
  Ł: "L",
  Ŋ: "N",
  Ø: "O",
  Œ: "OE",
  Þ: "TH",
  Ŧ: "T",
  ẞ: "SS",
};

/** Upper case letters that do not decompose, folded: Ø becomes O. */
export const foldLetters = (upper: string): string =>
  upper.replace(/[ÆÐĐĦĲĿŁŊØŒÞŦẞ]/gu, (letter) => FOLDED[letter] ?? letter);

/** Text for in a URL. Half a surrogate pair, which cannot be encoded, is replaced. */
export const escapeName = (text: string): string =>
  encodeURIComponent(text.toWellFormed());

/**
 * The sort name of an artist name: upper case, without an opening quote and
 * without a leading "The " or "A ". Only one article goes: "The A Team" is
 * "A TEAM".
 */
export const artistSortName = (name: string): string => {
  const upper = name.toUpperCase().trim();
  return upper.startsWith("THE ")
    ? upper.slice(4).replace(/^"/, "")
    : upper.replace(/^"?(?:A )?/, "");
};

/** The escaped name an artist of this name has, as `MusicDBCore.artists` keys it. */
export const artistEscapedName = (name: string): string =>
  escapeName(artistSortName(name));

/**
 * A name to compare with: without case, accents and punctuation. A name of
 * only punctuation, such as "!!!", stays as it is.
 */
export const normalizeName = (name: string): string => {
  const plain = name.trim().toLowerCase();
  const normalized = foldLetters(name.toUpperCase())
    .normalize("NFD")
    // only these marks: others tell Japanese or Hindi names apart
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’‘`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
  return normalized || plain;
};

/** Words of an edition of the same recording. */
const EDITION =
  /\b(?:remaster(?:ed)?|deluxe|expanded|anniversary|edition|bonus|mono|stereo)\b/i;
/** Words of another recording, which is another track. */
const OTHER_RECORDING =
  /\b(?:live|acoustic|demo|remix(?:ed)?|instrumental|karaoke|sessions?|unplugged|rehearsal|alternate|cover)\b/i;
/** "Title (suffix)" or "Title [suffix]". */
const IN_BRACKETS = /^(.*\S)\s*[([]([^()[\]]*)[)\]]\s*$/;
/** "Title - suffix". */
const AFTER_DASH = /^(.*\S)\s+[-–]\s+(.*)$/;
/** "Title feat. guest". */
const GUEST = /^(.*\S)\s+((?:feat|ft)\.\s.*)$/i;

const isExtra = (suffix: string): boolean =>
  !OTHER_RECORDING.test(suffix) &&
  (EDITION.test(suffix) || /^(?:feat|ft|featuring)\b/i.test(suffix));

/**
 * A title without suffixes that name an edition or a guest: "(Remastered)",
 * " - 2011 Remaster", "feat. X". A suffix of another recording, such as
 * "(Live)", stays.
 */
export const withoutExtras = (title: string): string => {
  for (const pattern of [IN_BRACKETS, AFTER_DASH, GUEST]) {
    const [, rest, suffix] = pattern.exec(title) ?? [];
    if (rest && suffix && isExtra(suffix)) return withoutExtras(rest);
  }
  return title.trim();
};
