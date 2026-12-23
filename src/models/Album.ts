import { escapeName } from "../names.ts";
import type Artist from "./Artist.ts";
import type { SourceAlbum } from "./SourceJson.ts";
import type Track from "./Track.ts";

export default class Album {
  public name: string;
  public sortName: string;
  /**
   * The album part of its key in `MusicDBCore.albums` and in URLs. The second
   * album of one name by one artist gets a suffix: `DEMO~2`.
   */
  public escapedName: string;
  /** The first of `artists`: the artist the album is listed under in routes. */
  public artist?: Artist;
  /** The album artists. The album is in the `albums` of each of them. */
  public artists: Artist[];
  /** The album artist as displayed, such as "A & B" or "Various Artists". */
  public credit: string;
  /** Whether the scanner marked the album as a compilation. */
  public compilation: boolean;
  /** A compilation, or an album with a track whose artists differ from the album's. */
  public isCollection: boolean;
  /** The folder all its files share, with `/`; `""` at the top of the library. */
  public folder: string;
  /** The key in the collection file. */
  public key: string;
  /** Its tracks, by disc and number. */
  public tracks: Track[] = [];
  /** Tracks grouped by disc, keyed `disc-<number>`. */
  public discs: Record<string, Track[]> = {};
  /** The tracks of each disc, in the order of the disc numbers. */
  public sortedDiscs: Track[][] = [];
  /** The playing time of its tracks, in ms. */
  public duration: number = 0;
  /** The year as tagged, without month and day. */
  public year?: string;
  /** When the scanner first saw its newest folder, in ms. */
  public modified: number;
  /** The type of its tracks, or `mixed`. */
  public type: string = "";
  public albumGain: number;
  public mbid: string;

  /**
   * An album from the collection file. `artists` are the album artists the
   * file's `artists` keys point to. An album without title is named after
   * the last part of its folder.
   */
  constructor(source: SourceAlbum, key: string = "", artists: Artist[] = []) {
    this.name = source.title || source.folder.split("/").at(-1) || "Untitled";
    this.sortName = this.name.toUpperCase();
    this.escapedName = escapeName(this.sortName);
    this.key = key;
    this.artists = artists;
    this.artist = artists[0];
    this.credit = source.credit || this.artist?.name || "";
    this.compilation = !!source.compilation;
    this.isCollection = this.compilation;
    this.folder = source.folder;
    this.year = source.year?.split("-")[0];
    this.modified = source.modified ?? 0;
    this.albumGain = source.albumgain ?? 0;
    this.mbid = source.mbid ?? "";
  }
  public url(): string {
    return `/letter/${this.artist?.letter?.escapedLetter}/artist/${this.artist?.escapedName}/album/${this.escapedName}`;
  }
}
