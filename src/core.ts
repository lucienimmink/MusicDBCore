import Album from "./models/Album.ts";
import Artist from "./models/Artist.ts";
import Letter from "./models/Letter.ts";
import type { SourceCollection } from "./models/SourceJson.ts";
import Track from "./models/Track.ts";
import Year from "./models/Year.ts";
import TrackMatcher, { type TrackQuery } from "./matching.ts";
import { artistSortName } from "./names.ts";
import { createSearch, type SearchFunction } from "./searching.ts";
import { byName, byYear, valuesByKey } from "./sorting.ts";

export { artistEscapedName } from "./names.ts";
export type { TrackQuery } from "./matching.ts";
export type {
  SourceAlbum,
  SourceArtist,
  SourceCollection,
  SourceTrack,
} from "./models/SourceJson.ts";

/** Thrown by `parseSourceJson` for a collection that is not in format 2. */
export class UnsupportedFormatError extends Error {
  public readonly code = "UNSUPPORTED_FORMAT";
  constructor() {
    super("unsupported collection format");
    this.name = "UnsupportedFormatError";
  }
}

const FORMAT_2_ID = /^[0-9a-f]{16}$/;

/**
 * The format 2 id of a format 1 track id; undefined when it isn't one. A
 * format 1 id is base64 of a key string, a format 2 id the first 16 hex
 * characters of the SHA-1 of that same string.
 */
export async function trackIdFromV1(id: string): Promise<string | undefined> {
  if (!id || FORMAT_2_ID.test(id)) {
    return undefined;
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    // the key string is UTF-8: hash its bytes, not the decoded text
    bytes = Uint8Array.from(atob(id), (c) => c.charCodeAt(0));
  } catch {
    return undefined;
  }
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

const sameArtists = (a: Artist[], b: Artist[]) =>
  a.length === b.length && a.every((artist, i) => artist === b[i]);

export interface Totals {
  artists: number;
  albums: number;
  tracks: number;
  /** Total playing time in milliseconds. */
  playingTime: number;
  /** Time spent parsing the last collection, in milliseconds. */
  parsingTime: number;
}

const emptyTotals = (): Totals => ({
  artists: 0,
  albums: 0,
  tracks: 0,
  playingTime: 0,
  parsingTime: 0,
});

/** A map without the properties of an object, such as `constructor`. */
const emptyMap = <T>(): Record<string, T> => Object.create(null);

/** The item after the first that is `isCurrent`; the first item when none is. */
const itemAfter = <T>(
  list: readonly T[],
  isCurrent: (item: T) => boolean
): T | undefined => list[list.findIndex(isCurrent) + 1];

const sameText = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

interface Lookups {
  matcher?: TrackMatcher;
  artistsBySortName?: Partial<Record<string, Artist[]>>;
  artists?: SearchFunction<Artist>;
  albums?: SearchFunction<Album>;
  titles?: SearchFunction<Track>;
}

export class MusicDBCore {
  /** Artists with albums, keyed by their escaped (sort) name. */
  public artists = emptyMap<Artist>();
  /**
   * Albums keyed by `${artist.escapedName}|${album.escapedName}`, under their
   * first artist.
   */
  public albums = emptyMap<Album>();
  /** Every artist of the collection file, by its key there. */
  private artistsByKey = emptyMap<Artist>();
  /** Albums by their key in the collection file. */
  private albumsByKey = emptyMap<Album>();
  /** Tracks keyed by id. */
  public tracks = emptyMap<Track>();
  /** Letters keyed by letter. */
  public letters = emptyMap<Letter>();
  /** Years keyed by year. */
  public years = emptyMap<Year>();
  public sortedLetters: Letter[] = [];
  /** The albums in the order of the collection file. */
  public sortedAlbums: Album[] = [];

  public totals: Totals = emptyTotals();

  /** What lookups made of this collection, on their first use. */
  private lookups: Lookups = {};

  private resetCollection(): void {
    this.artists = emptyMap();
    this.albums = emptyMap();
    this.artistsByKey = emptyMap();
    this.albumsByKey = emptyMap();
    this.tracks = emptyMap();
    this.letters = emptyMap();
    this.years = emptyMap();
    this.sortedLetters = [];
    this.sortedAlbums = [];
    this.totals = emptyTotals();
    this.lookups = {};
  }
  /**
   * Builds the collection from a collection file in format 2. Throws an
   * `UnsupportedFormatError` for anything else. Without FLAC support, FLAC
   * tracks and albums with only FLAC tracks are left out.
   */
  public parseSourceJson(
    json: SourceCollection,
    isFlacSupported: boolean = true
  ): void {
    const start = performance.now();
    if (json?.version !== 2) {
      throw new UnsupportedFormatError();
    }
    this.resetCollection();
    for (const [key, source] of Object.entries(json.artists ?? {})) {
      this.artistsByKey[key] = new Artist(source, key);
    }
    let skipped = 0;
    for (const [key, source] of Object.entries(json.albums ?? {})) {
      const album = new Album(source, key, this.artistsOf(source.artists));
      for (const sourceTrack of source.tracks ?? []) {
        if (sourceTrack.type === "flac" && !isFlacSupported) {
          skipped++;
          continue;
        }
        const track = new Track(
          sourceTrack,
          album,
          this.artistsOf(sourceTrack.artists)
        );
        this.addTrack(album, track);
      }
      if (album.tracks.length) {
        this.addAlbum(album);
      }
    }
    if (skipped) {
      console.warn(`skipped ${skipped} flac tracks, flac is not supported`);
    }
    this.listArtistsAndAlbums();
    this.sortCollections();
    this.totals.parsingTime = performance.now() - start;
  }
  /**
   * The first matching track on an album by any artist of this sort name.
   * Artists are checked in collection order. `matchTrack` finds guests as well.
   */
  public getTrackByArtistAndName(
    artistName: string,
    trackName: string
  ): Track | undefined {
    for (const artist of this.artistsNamed(artistName)) {
      for (const album of artist.albums) {
        const track = this.getTrackByAlbumAndName(album, trackName);
        if (track) return track;
      }
    }
    return undefined;
  }
  /**
   * The track that another service or a playlist means by these names. The
   * artist can be one of the track or of its album. Without the same names it
   * ignores accents and punctuation, and then suffixes such as
   * "(Remastered)"; never "(Live)", which is another recording.
   */
  public matchTrack(query: TrackQuery): Track | undefined {
    this.lookups.matcher ??= new TrackMatcher(Object.values(this.tracks));
    return this.lookups.matcher.match(query);
  }
  public getTrackById(id: string): Track | undefined {
    return this.tracks[id];
  }
  /**
   * The track with this id, also when it is a format 1 id, saved before the
   * collection moved to format 2. Anything that is not an id finds nothing.
   */
  public async findTrackById(id: unknown): Promise<Track | undefined> {
    if (typeof id !== "string") return undefined;
    const track = this.getTrackById(id);
    if (track) return track;
    const converted = await trackIdFromV1(id);
    return converted === undefined ? undefined : this.getTrackById(converted);
  }
  /** The tracks with these ids, in their order; unknown ones are left out. */
  public async findTracksByIds(ids: readonly unknown[]): Promise<Track[]> {
    const tracks = await Promise.all(ids.map((id) => this.findTrackById(id)));
    return tracks.filter((track) => track !== undefined);
  }
  /** Artists with albums grouped by sort name, independent of URL suffixes. */
  private artistsNamed(name: string): Artist[] {
    this.lookups.artistsBySortName ??= Object.groupBy(
      Object.values(this.artists),
      (artist) => artist.sortName
    );
    return this.lookups.artistsBySortName[artistSortName(name)] ?? [];
  }
  /** The first artist with this name, or `undefined` when none has it. */
  public getArtistByName(artistName: string): Artist | undefined {
    return this.artistsNamed(artistName)[0];
  }
  public getAlbumByArtistAndName(
    artist: Artist,
    albumName: string
  ): Album | undefined {
    return artist.albums.find((album) => sameText(album.name, albumName));
  }
  private getTrackByAlbumAndName(
    album: Album,
    trackName: string
  ): Track | undefined {
    return album.tracks.find((track) => sameText(track.title, trackName));
  }
  public artistsList(): Artist[] {
    return valuesByKey(this.artists);
  }
  public searchArtist(query: string): Artist[] {
    this.lookups.artists ??= createSearch(this.artistsList(), ({ name }) => [name]);
    return this.lookups.artists(query);
  }
  public searchAlbum(query: string): Album[] {
    this.lookups.albums ??= createSearch(this.sortedAlbums, ({ name }) => [name]);
    return this.lookups.albums(query);
  }
  public searchTrack(query: string): Track[] {
    this.lookups.titles ??= createSearch(Object.values(this.tracks), ({ title }) => [title]);
    return this.lookups.titles(query);
  }
  public getLatestAdditions(amount: number = 14): Album[] {
    return this.sortedAlbums
      .toSorted((a, b) => b.modified - a.modified)
      .slice(0, amount);
  }
  /*
   * What comes after an album, artist or letter. These can be copies, such as
   * from a saved playlist, so they are found by key.
   */

  /**
   * The artist's next album, or the first one of the next artist. An album of
   * several artists only counts under its first, so that going from album to
   * album passes each one once before it starts again.
   */
  public getNextAlbum(album: Album): Album | undefined {
    const { artist } = album;
    if (!artist) return undefined;
    const next = itemAfter(this.albumsUnder(artist), ({ key }) => key === album.key);
    if (next) return next;
    let nextArtist = this.getNextArtist(artist);
    // some artists are never the first of an album; stop after a full round
    for (let i = 0; nextArtist && i < this.totals.artists; i++) {
      const [first] = this.albumsUnder(nextArtist);
      if (first) return first;
      nextArtist = this.getNextArtist(nextArtist);
    }
    return undefined;
  }
  /** The letter's next artist, or the first one of the next letter. */
  private getNextArtist(artist: Artist): Artist | undefined {
    const { letter } = artist;
    if (!letter) return undefined;
    const artists = this.letters[letter.letter]?.artists ?? [];
    return (
      itemAfter(artists, ({ key }) => key === artist.key) ??
      this.getNextLetter(letter)?.artists[0]
    );
  }
  /** The next letter; the first one after the last. */
  private getNextLetter({ letter }: Letter): Letter | undefined {
    return (
      itemAfter(this.sortedLetters, (other) => other.letter === letter) ??
      this.sortedLetters[0]
    );
  }

  /** The albums that have this artist as their first. */
  private albumsUnder({ key }: Artist): Album[] {
    const albums = this.artistsByKey[key]?.albums ?? [];
    return albums.filter((album) => album.artist?.key === key);
  }

  private sortCollections(): void {
    for (const artist of Object.values(this.artists)) {
      artist.albums.sort(byYear);
    }
    this.sortedLetters = valuesByKey(this.letters);
    for (const letter of this.sortedLetters) {
      letter.artists.sort(byName);
    }
  }

  /** The artists that keys of the collection file point to. */
  private artistsOf(keys: string[] | undefined): Artist[] {
    return (keys ?? [])
      .map((key) => this.artistsByKey[key])
      .filter((artist) => artist !== undefined);
  }
  private addTrack(album: Album, track: Track): void {
    album.type =
      album.type && album.type !== track.type ? "mixed" : track.type;
    album.tracks.push(track);
    // group by discnumber
    (album.discs[`disc-${track.disc}`] ??= []).push(track);
    if (!sameArtists(track.artists, album.artists)) {
      album.isCollection = true;
    }
    this.tracks[track.id] = track;
    album.duration += track.duration;
    this.totals.tracks++;
    this.totals.playingTime += track.duration;
  }
  private addAlbum(album: Album): void {
    album.sortedDiscs = Object.values(album.discs).sort(
      ([a], [b]) => (a?.disc ?? 0) - (b?.disc ?? 0)
    );
    this.albumsByKey[album.key] = album;
    for (const artist of album.artists) {
      artist.albums.push(album);
    }
    this.sortedAlbums.push(album);
    this.totals.albums++;
    const year = new Year(album);
    (this.years[year.year] ??= year).albums.push(album);
  }
  /**
   * Lists the artists with albums in `artists` and their letters, and the
   * albums in `albums`, giving a suffix to the second of one escaped name.
   */
  private listArtistsAndAlbums(): void {
    for (const artist of Object.values(this.artistsByKey)) {
      if (!artist.albums.length) {
        continue;
      }
      artist.escapedName = this.uniqueKey(artist.escapedName, (name) => name, this.artists);
      this.artists[artist.escapedName] = artist;
      this.totals.artists++;
      const letter = new Letter(artist);
      const stored = (this.letters[letter.letter] ??= letter);
      stored.artists.push(artist);
      artist.letter = stored;
    }
    for (const album of Object.values(this.albumsByKey)) {
      const prefix = `${album.artist?.escapedName ?? ""}|`;
      album.escapedName = this.uniqueKey(
        album.escapedName,
        (name) => prefix + name,
        this.albums
      );
      this.albums[prefix + album.escapedName] = album;
    }
  }
  /** `name`, or `name~2`, `name~3` and so on when `map` already holds it. */
  private uniqueKey(
    name: string,
    keyOf: (name: string) => string,
    map: Record<string, unknown>
  ): string {
    let unique = name;
    for (let i = 2; keyOf(unique) in map; i++) {
      unique = `${name}~${i}`;
    }
    return unique;
  }
}
