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

/** Upper case text without accents: É becomes E, Ø becomes O. */
const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[ÆÐĐĦĲĿŁŊØŒÞŦẞ]/gu, (c) => FOLDED[c]);

import Artist from "./Artist.ts";
import { sortValue, type SourceJson } from "./SourceJson.ts";

export default class Letter {
  public letter: string = "";
  public escapedLetter: string = "";
  public artists: Artist[] = [];
  public active = false;

  constructor(json: SourceJson) {
    if (json.album && json.title) {
      this.letter =
        json.letter ||
        this.getFirstLetterOf(
          json.albumArtist || json.albumartist || json.artist || ""
        );
      if (this.letter === "1") {
        this.letter = "#";
      }
      this.escapedLetter = encodeURIComponent(this.letter);
    }
  }
  public url() {
    return `/letter/${this.escapedLetter}/`;
  }
  public sortArtistsBy(
    sortkey: string = "sortName",
    direction: string = "asc"
  ): void {
    if (sortkey === "albums") {
      this.artists.sort((a, b) => {
        if (a.albums.length > b.albums.length) {
          return direction === "asc" ? -1 : 1;
        } else if (a.albums.length < b.albums.length) {
          return direction === "asc" ? 1 : -1;
        }
        return 0;
      });
    } else {
      const enCollator = new Intl.Collator("en");
      this.artists.sort((a, b) => {
        const output = enCollator.compare(
          sortValue(a, sortkey, true),
          sortValue(b, sortkey, true)
        );
        return direction === "asc" ? output : output * -1;
      });
    }
  }
  public sortAndReturnArtistsBy(
    sortkey: string = "name",
    direction = "asc"
  ): Artist[] {
    this.sortArtistsBy(sortkey, direction);
    return this.artists;
  }
  private getFirstLetterOf(name: string): string {
    let ret = "";
    ret = this.stripFromName(name, ["the ", '"', "a "]);
    // now group the 1st char if it is a 'special char'
    return this.groupIfSpecialChar(ret.substr(0, 1));
  }
  private stripFromName(name: string, strip: string[]): string {
    let f = name ? name.toUpperCase() : "";
    f = f.trim();
    strip.forEach((str) => {
      const s = str.toUpperCase();
      if (f.indexOf(s) === 0) {
        f = f.substring(s.length);
      }
    });
    return normalize(f);
  }
  private groupIfSpecialChar(c: string): string {
    if (
      [
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "0",
        "(",
        ")",
        "[",
        "]",
        "{",
        "}",
        "_",
        "-",
        ".",
      ].indexOf(c) !== -1
    ) {
      return "#";
    }
    return c;
  }
}
