import type Album from "./Album.ts";
import type Artist from "./Artist.ts";
import MediaSource from "./MediaSource.ts";
import type { SourceTrack } from "./SourceJson.ts";

export default class Track {
  public id: string;
  public source: MediaSource;
  /** The first of the album's artists: the artist the track is listed under in routes. */
  public artist?: Artist;
  /** The track artists: its own, or the album's when it has none. */
  public artists: Artist[];
  public album: Album;
  /** The track artist as displayed: its own, or the album's credit. */
  public credit: string;
  /** Length in ms. */
  public duration: number;
  public title: string;
  public disc: number;
  public number: number;
  public type: string;
  /** MusicBrainz release track ID. */
  public mbid: string;
  public trackGain: number;
  /**
   * The part of its file the track is, in seconds: a track of a cue sheet.
   * Without it the track is the whole file. Several tracks share one file.
   */
  public segment?: { start: number; end?: number };

  public samplerate: number;
  public bitrate: number;
  public channels: number;
  public bits_per_sample: number;

  /**
   * A track of `album`. `artists` are the artists the track's own `artists`
   * keys point to; without them the track has the album's artists.
   */
  constructor(source: SourceTrack, album: Album, artists: Artist[] = []) {
    this.id = source.id;
    this.album = album;
    this.artist = album.artist;
    this.artists = artists.length ? artists : album.artists;
    this.credit = source.credit || album.credit;
    this.duration = source.duration ?? 0;
    this.title =
      source.title || source.file.replace(/^.*\//, "").replace(/\.[^.]*$/, "");
    this.source = new MediaSource(source.file, album.folder);
    this.disc = source.disc || 1;
    this.number = source.number ?? 0;
    this.type = source.type || "mp3";
    this.mbid = source.mbid ?? "";
    this.trackGain = source.trackgain ?? 0;

    this.samplerate = source.samplerate ?? 0;
    this.bitrate = source.bitrate ?? 0;
    this.channels = source.channels || 2;
    this.bits_per_sample = source.bits_per_sample ?? 0;

    const { start, end } = source;
    if (start !== undefined || end !== undefined) {
      this.segment = { start: start ?? 0, ...(end !== undefined && { end }) };
    }
  }

  public toJSON(): string {
    return this.id;
  }
}
