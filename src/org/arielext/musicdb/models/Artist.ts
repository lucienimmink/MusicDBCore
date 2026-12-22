import Album from "./Album.ts";
import Letter from "./Letter.ts";
import { sortValue, type SourceArtist } from "./SourceJson.ts";

const stripFromName = (name: string, strip: string[]): string => {
  let f = name ? name.toUpperCase() : "";
  f = f.trim();
  strip.forEach((str) => {
    const s = str.toUpperCase();
    if (f.indexOf(s) === 0) {
      f = f.substring(s.length);
    }
  });
  return f;
};

/** The sort name of an artist name: upper case, without a leading "The " or "A ". */
export const artistSortName = (name: string): string =>
  stripFromName(name.toUpperCase(), ["the ", '"', "a "]);

/** The escaped name an artist of this name has, as `musicdbcore.artists` keys it. */
export const artistEscapedName = (name: string): string =>
  encodeURIComponent(artistSortName(name));

export default class Artist {
  public name: string = "";
  public art: string = "";
  public albums: Album[] = [];
  public letter: Letter | null = null;
  public sortName: string = "";
  /**
   * The key in `musicdbcore.artists` and in URLs. The second artist of one
   * sort name gets a suffix: `ANATHEMA~2`.
   */
  public escapedName: string = "";
  public mbid: string = "";
  /** The key in the collection file and in `musicdbcore.artistsByKey`. */
  public key: string = "";

  constructor(source?: SourceArtist, key: string = "") {
    if (source?.name) {
      this.name = source.name;
      this.sortName = artistSortName(this.name);
      this.escapedName = encodeURIComponent(this.sortName);
      this.mbid = source.mbid || "";
      this.key = key;
    }
  }

  public url() {
    return `/letter/${this.letter?.escapedLetter}/artist/${this.escapedName}/`;
  }
  public sortAlbumsBy(
    sortkey: string = "name",
    direction: string = "asc"
  ): void {
    const enCollator = new Intl.Collator("en");
    const uppercase = sortkey !== "year";
    this.albums.sort((a, b) => {
      const output = enCollator.compare(
        sortValue(a, sortkey, uppercase),
        sortValue(b, sortkey, uppercase)
      );
      return direction === "asc" ? output : output * -1;
    });
  }
  public sortAndReturnAlbumsBy(
    sortkey: string = "name",
    direction: string = "asc"
  ): Album[] {
    this.sortAlbumsBy(sortkey, direction);
    return this.albums;
  }
}
