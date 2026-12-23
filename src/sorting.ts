import type Album from "./models/Album.ts";
import type Artist from "./models/Artist.ts";

const collator = new Intl.Collator("en");

/** Artists by their sort name, by the rules of English. */
export const byName = (a: Artist, b: Artist): number =>
  collator.compare(a.sortName, b.sortName);

/** Albums from old to new; those without a year last. */
export const byYear = (a: Album, b: Album): number =>
  Number(!a.year) - Number(!b.year) ||
  collator.compare(a.year ?? "", b.year ?? "");

/** The values of a map, in the order of their keys. */
export const valuesByKey = <T>(map: Record<string, T>): T[] =>
  Object.entries(map)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, value]) => value);
