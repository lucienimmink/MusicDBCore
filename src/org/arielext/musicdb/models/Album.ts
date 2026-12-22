import Artist from "./Artist.ts";
import Track from "./Track.ts";
import type { SourceAlbum } from "./SourceJson.ts";

export default class Album {
  public name: string = "";
  public sortName: string = "";
  /**
   * The album part of its key in `musicdbcore.albums` and in URLs. The second
   * album of one name by one artist gets a suffix: `DEMO~2`.
   */
  public escapedName: string = "";
  /** The first of `artists`: the artist the album is listed under in routes. */
  public artist: Artist | null = null;
  /** The album artists. The album is in the `albums` of each of them. */
  public artists: Artist[] = [];
  /** The album artist as displayed, such as "A & B" or "Various Artists". */
  public credit: string = "";
  /** Whether the scanner marked the album as a compilation. */
  public compilation: boolean = false;
  /** A compilation, or an album with a track whose artists differ from the album's. */
  public isCollection: boolean = false;
  /** The folder all its files share, with `/`; `""` at the top of the library. */
  public folder: string = "";
  /** The key in the collection file and in `musicdbcore.albumsByKey`. */
  public key: string = "";
  /** Its tracks, by disc and number. */
  public tracks: Track[] = [];
  /** Tracks grouped by disc, keyed `disc-<number>`. */
  public discs: Record<string, Track[]> = {};
  public sortedDiscs: Track[][] = [];
  /** The year as tagged, without month and day. */
  public year: string | undefined;
  public art: string = "";
  public modified = 0;
  /** The type of its tracks, or `mixed`. */
  public type: string = "";
  public isContinues = true;
  public albumGain: number = 0;
  public mbid: string = "";

  /**
   * An album from the collection file. `artists` are the album artists the
   * file's `artists` keys point to. An album without title is named after
   * the last part of its folder.
   */
  constructor(source?: SourceAlbum, key: string = "", artists: Artist[] = []) {
    if (source) {
      this.name =
        source.title || source.folder.split("/").pop() || "Untitled";
      this.sortName = this.name.toUpperCase();
      this.escapedName = encodeURIComponent(this.sortName);
      this.key = key;
      this.artists = artists;
      this.artist = artists[0] ?? null;
      this.credit = source.credit || this.artist?.name || "";
      this.compilation = !!source.compilation;
      this.isCollection = this.compilation;
      this.folder = source.folder;
      this.year = source.year;
      this.modified = source.modified ?? 0;
      this.albumGain = source.albumgain || 0;
      this.mbid = source.mbid || "";

      // strip month/day from universal date strings
      if (this.year?.includes("-")) {
        this.year = this.year.split("-")[0];
      }
    }
  }
  public url() {
    return `/letter/${this.artist?.letter?.escapedLetter}/artist/${this.artist?.escapedName}/album/${this.escapedName}`;
  }
}
