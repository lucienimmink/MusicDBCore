import { artistSortName, escapeName } from "../names.ts";
import type Album from "./Album.ts";
import type Letter from "./Letter.ts";
import type { SourceArtist } from "./SourceJson.ts";

export default class Artist {
  public name: string;
  /** Its albums by year; those without one last. */
  public albums: Album[] = [];
  /** The letter it is listed under; an artist without albums has none. */
  public letter?: Letter;
  public sortName: string;
  /**
   * The key in `MusicDBCore.artists` and in URLs. The second artist of one
   * sort name gets a suffix: `ANATHEMA~2`.
   */
  public escapedName: string;
  public mbid: string;
  /** The key in the collection file. */
  public key: string;

  constructor(source: SourceArtist, key: string = "") {
    this.name = source.name ?? "";
    this.sortName = artistSortName(this.name);
    this.escapedName = escapeName(this.sortName);
    this.mbid = source.mbid ?? "";
    this.key = key;
  }
}
