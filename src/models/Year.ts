import type Album from "./Album.ts";

export default class Year {
  /** The year, or 0 for albums without one. */
  public year: number;
  public albums: Album[] = [];

  constructor(album: Album) {
    this.year = Number.parseInt(album.year ?? "", 10) || 0;
  }
}
