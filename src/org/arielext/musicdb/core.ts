import Album from "./models/Album.ts";
import Artist, { artistEscapedName } from "./models/Artist.ts";
import Letter from "./models/Letter.ts";
import Search from "./models/Search.ts";
import Track from "./models/Track.ts";
import Year from "./models/Year.ts";
import type { SourceCollection } from "./models/SourceJson.ts";
import packageMetadata from "../../../../package.json" with { type: "json" };

export const VERSION: string = packageMetadata.version;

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

// tslint:disable-next-line:class-name
export class musicdbcore {
  /** Artists with albums, keyed by their escaped (sort) name. */
  public artists: Record<string, Artist> = {};
  /**
   * Albums keyed by `${artist.escapedName}|${album.escapedName}`, under their
   * first artist.
   */
  public albums: Record<string, Album> = {};
  /** Every artist of the collection file, by its key there. */
  public artistsByKey: Record<string, Artist> = {};
  /** Albums by their key in the collection file. */
  public albumsByKey: Record<string, Album> = {};
  /** Tracks keyed by id. */
  public tracks: Record<string, Track> = {};
  /** Letters keyed by letter. */
  public letters: Record<string, Letter> = {};
  /** Years keyed by year. */
  public years: Record<string, Year> = {};
  public sortedLetters: Letter[] = [];
  public sortedAlbums: Album[] = [];

  public isCoreParsed = false;

  public totals: Totals = {
    artists: 0,
    albums: 0,
    tracks: 0,
    playingTime: 0,
    parsingTime: 0,
  };

  private search: Search = new Search();

  public resetCollection(): void {
    this.artists = {};
    this.albums = {};
    this.artistsByKey = {};
    this.albumsByKey = {};
    this.tracks = {};
    this.letters = {};
    this.years = {};
    this.sortedLetters = [];
    this.sortedAlbums = [];
    this.isCoreParsed = false;

    this.totals = {
      artists: 0,
      albums: 0,
      tracks: 0,
      playingTime: 0,
      parsingTime: 0,
    };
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
    const start: number = new Date().getTime();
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
    // update parsing time
    this.totals.parsingTime += new Date().getTime() - start;
    this.isCoreParsed = true;
  }
  public getTrackByArtistAndName(artistName: string, trackName: string): Track {
    const coreArtist: Artist | undefined =
      this.artists[artistEscapedName(artistName)];
    let ret: Track = new Track();
    if (coreArtist) {
      coreArtist.albums.some((album) => {
        return album.tracks.some((track) => {
          if (
            track.title &&
            track.title.toLowerCase() === trackName.toLowerCase()
          ) {
            ret = track;
            return true; // break out of the some itterator
          }
        });
      });
    }
    return ret;
  }
  public getTrackById(id: string): Track {
    return this.tracks[id] || new Track();
  }
  /** The artist with this name, or `undefined` when it is not in the collection. */
  public getArtistByName(artistName: string): Artist | undefined {
    return this.artists[artistEscapedName(artistName)];
  }
  public getAlbumByArtistAndName(artist: Artist, albumName: string): Album {
    let ret: Album = new Album();
    artist.albums.forEach((album) => {
      // console.info(album.name, albumName);
      if (album.name.toLowerCase() === albumName.toLowerCase()) {
        ret = album;
      }
    });
    return ret;
  }
  public getTrackByAlbumAndName(album: Album, trackName: string): Track {
    let ret: Track = new Track();
    album.tracks.forEach((track) => {
      if (track.title.toLowerCase() === trackName.toLowerCase()) {
        ret = track;
      }
    });
    return ret;
  }
  public artistsList(): Artist[] {
    return Object.keys(this.artists)
      .sort((a, b) => (a < b ? -1 : 1))
      .map((key) => this.artists[key]);
  }
  public trackList(): Track[] {
    return Object.keys(this.tracks)
      .sort((a, b) => (a < b ? -1 : 1))
      .map((key) => this.tracks[key]);
  }
  public searchArtist(query: string): Promise<Artist[]> {
    return this.search.doSearch({ query, keys: ["name"], list: this.artistsList() });
  }
  public searchAlbum(query: string): Promise<Album[]> {
    return this.search.doSearch({ query, keys: ["name"], list: this.sortedAlbums });
  }
  public searchTrack(query: string): Promise<Track[]> {
    return this.search.doSearch({
      query,
      keys: ["title"],
      list: this.trackList(),
    });
  }
  public searchTrackByArtistAndTrack(artist: string, title: string): Promise<Track[]> {
    return this.search.doSearch<Track>({
      query: { title, artist },
      keys: [
        { name: "title", getFn: (track) => track.title },
        {
          name: "artist",
          getFn: (track) => [track.credit, track.album?.credit || ""],
        },
      ],
      list: this.trackList(),
      fuziness: 0.5,
    });
  }
  public getLatestAdditions(amount: number = 14): Album[] {
    const latest = this.sortedAlbums.slice().sort((a, b) => {
      if (a.modified > b.modified) {
        return -1;
      } else if (a.modified < b.modified) {
        return 1;
      } else {
        return 0;
      }
    });
    return latest.slice(0, amount);
  }
  public getNextAlbum(album: Album): Album {
    const artist = album.artist;
    if (!artist) return album;
    const albumIndex = this.getIndex(artist.albums, album);
    let nextAlbum: Album = artist.albums[albumIndex + 1];
    if (!nextAlbum) {
      // get next artist
      const nextArtist: Artist = this.getNextArtist(artist);
      nextAlbum = nextArtist.albums[0];
    }
    return nextAlbum;
  }
  public getNextArtist(artist: Artist): Artist {
    const letter = artist.letter;
    if (!letter) return artist;
    const artistIndex = this.getIndex(letter.artists, artist);
    let nextArtist: Artist = letter.artists[artistIndex + 1];
    if (!nextArtist) {
      const nextLetter: Letter = this.getNextLetter(letter);
      nextArtist = nextLetter.artists[0];
    }
    return nextArtist;
  }
  public getNextLetter(letter: Letter): Letter {
    const letterIndex = this.getIndex(this.sortedLetters, letter);
    let nextLetter: Letter = this.sortedLetters[letterIndex + 1];
    if (!nextLetter) {
      nextLetter = this.sortedLetters[0];
    }
    return nextLetter;
  }
  private getIndex<T extends { escapedName?: string; escapedLetter?: string }>(
    collection: T[],
    instance: T
  ): number {
    let i = -1;
    collection.forEach((ins, index) => {
      if (ins.escapedName) {
        if (ins.escapedName === instance.escapedName) {
          i = index;
        }
      } else if (ins.escapedLetter) {
        if (ins.escapedLetter === instance.escapedLetter) {
          i = index;
        }
      }
    });
    return i;
  }

  private sortCollections(): void {
    for (const artist of Object.values(this.artists)) {
      artist.sortAndReturnAlbumsBy("year", "asc");
    }

    this.sortedLetters = Object.keys(this.letters)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      .map((key) => {
        const letter: Letter = this.letters[key];
        letter.sortAndReturnArtistsBy("name", "asc");
        return letter;
      });
  }

  /** The artists that keys of the collection file point to. */
  private artistsOf(keys: string[] | undefined): Artist[] {
    return (keys ?? [])
      .map((key) => this.artistsByKey[key])
      .filter((artist): artist is Artist => !!artist);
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
    this.totals.tracks++;
    this.totals.playingTime += track.duration;
  }
  private addAlbum(album: Album): void {
    this.albumsByKey[album.key] = album;
    for (const artist of album.artists) {
      artist.albums.push(album);
    }
    this.sortedAlbums.push(album);
    this.totals.albums++;
    const year: Year = new Year(album);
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
      const letter: Letter = new Letter(artist);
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
