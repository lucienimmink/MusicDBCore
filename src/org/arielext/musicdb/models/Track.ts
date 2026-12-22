import Album from "./Album.ts";
import Artist from "./Artist.ts";
import MediaSource from "./MediaSource.ts";
import type { SourceTrack } from "./SourceJson.ts";

export default class Track {
  public id: string = "";
  public source: MediaSource | null = null;
  /** The first of the album's artists: the artist the track is listed under in routes. */
  public artist: Artist | null = null;
  /** The track artists: its own, or the album's when it has none. */
  public artists: Artist[] = [];
  public album: Album | null = null;
  /** The track artist as displayed: its own, or the album's credit. */
  public credit: string = "";
  /** Length in ms. */
  public duration: number = 0;
  public title: string = "";
  public disc: number = 1;
  public number: number = 0;
  public type: string = "";
  /** MusicBrainz release track ID. */
  public mbid: string = "";
  public isPlaying = false;
  public isPaused = false;
  public isLoved = false;
  public position = 0;
  public buffered: { start: number; end: number } = {
    start: 0,
    end: 0,
  };
  public showActions = false;
  public date: Date | null = null;
  public nowPlaying: boolean = false;
  public image: string = "";
  public trackGain: number = 0;
  /**
   * The part of its file the track is, in seconds: a track of a cue sheet.
   * Without it the track is the whole file. Several tracks share one file.
   */
  public segment?: { start: number; end?: number };

  public samplerate: number = 0;
  public bitrate: number = 0;
  public channels: number = 0;
  public bits_per_sample: number = 0;

  /**
   * A track of `album`. `artists` are the artists the track's own `artists`
   * keys point to; without them the track has the album's artists.
   */
  constructor(source?: SourceTrack, album?: Album, artists: Artist[] = []) {
    if (source) {
      this.id = source.id;
      this.album = album ?? null;
      this.artist = album?.artist ?? null;
      this.artists = artists.length ? artists : album?.artists ?? [];
      this.credit = source.credit || album?.credit || "";
      this.duration = source.duration ?? 0;
      this.title =
        source.title || source.file.split("/").pop()!.replace(/\.[^.]*$/, "");
      this.source = new MediaSource(source.file, album?.folder);
      this.disc = source.disc || 1;
      this.number = source.number ?? 0;
      this.type = source.type || "mp3";
      this.mbid = source.mbid || "";
      this.trackGain = source.trackgain || 0;

      this.samplerate = source.samplerate || 0;
      this.bitrate = source.bitrate || 0;
      this.channels = source.channels || 2;
      this.bits_per_sample = source.bits_per_sample || 0;
      if (typeof source.start === "number" || typeof source.end === "number") {
        this.segment = {
          start: source.start ?? 0,
          ...(typeof source.end === "number" ? { end: source.end } : {}),
        };
      }
    }
  }

  public url() {
    // tslint:disable-next-line:max-line-length
    return `/letter/${
      this?.artist?.letter?.escapedLetter
    }/artist/${encodeURIComponent(
      this.artist?.name || ""
    )}/album/${encodeURIComponent(
      this.album?.name || ""
    )}/track/${encodeURIComponent(this.title)}`;
  }

  public toJSON() {
    return this.id;
  }
}
