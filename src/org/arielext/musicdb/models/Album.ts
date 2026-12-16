import Artist from "./Artist.ts";
import Track from "./Track.ts";
import type { SourceJson } from "./SourceJson.ts";

export default class Album {
  public name: string = "";
  public sortName: string = "";
  public escapedName: string = "";
  public artist: Artist | null = null;
  public tracks: Track[] = [];
  /** Tracks grouped by disc, keyed `disc-<number>`. */
  public discs: Record<string, Track[]> = {};
  public sortedDiscs: Track[][] = [];
  /** As found in the source: usually a string, `0` when unknown. */
  public year: string | number | undefined;
  public art: string = "";
  public modified = 0;
  public type: string = "";
  public isContinues = true;
  public albumGain: number = 0;
  public mbid: string = "";

  constructor(json: SourceJson) {
    if (json.album && json.title) {
      this.name = json.album;
      this.sortName = this.name.toUpperCase();
      this.escapedName = encodeURIComponent(this.sortName);
      this.year = json.year ?? undefined;
      this.modified = json.modified ?? 0;
      this.albumGain = json.albumgain || 0;
      this.mbid = json.albummbid || "";

      // strip month/day from universal date strings
      if (typeof this.year === "string" && this.year.includes("-")) {
        this.year = this.year.split("-")[0];
      }
    }
  }
  public url() {
    return `/letter/${this.artist?.letter?.escapedLetter}/artist/${this.artist?.escapedName}/album/${this.escapedName}`;
  }
}
