import { artistSortName, escapeName, foldLetters } from "../names.ts";
import type Artist from "./Artist.ts";

/** The letter to list a name under: without accents, `#` for digits and brackets. */
const firstLetterOf = (name: string): string => {
  const sortName = artistSortName(name).normalize("NFD").replace(/\p{M}/gu, "");
  // by code point: an emoji is two characters
  const [first = ""] = foldLetters(sortName);
  return /[\d()[\]{}_.-]/.test(first) ? "#" : first;
};

export default class Letter {
  public letter: string;
  public escapedLetter: string;
  /** Its artists by sort name. */
  public artists: Artist[] = [];

  /** The letter an artist is listed under, from its name. */
  constructor(artist: Artist) {
    this.letter = firstLetterOf(artist.name);
    this.escapedLetter = escapeName(this.letter);
  }
}
