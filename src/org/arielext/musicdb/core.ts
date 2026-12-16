import Album from "./models/Album.ts";
import Artist from "./models/Artist.ts";
import Letter from "./models/Letter.ts";
import Search from "./models/Search.ts";
import Track from "./models/Track.ts";
import Year from "./models/Year.ts";
import {
  normalizeSource,
  type SourceJson,
  type SourceTree,
} from "./models/SourceJson.ts";
import packageMetadata from "../../../../package.json" with { type: "json" };

export const VERSION: string = packageMetadata.version;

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
  /** Artists keyed by their escaped (sort) name. */
  public artists: Record<string, Artist> = {};
  /** Albums keyed by `${artist.escapedName}|${album.escapedName}`. */
  public albums: Record<string, Album> = {};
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
  public parseSourceJson(
    json: SourceJson[] | { tree: SourceTree },
    isFlacSupported: boolean = true
  ): void {
    const start: number = new Date().getTime();
    this.resetCollection();
    if (Array.isArray(json)) {
      // this json is flat; all lines in the json is 1 track
      for (const line of json) {
        this.parseLine(line, isFlacSupported);
      }
    } else if (json.tree) {
      // this json is build up as an object; with nested data
      this.parseTree(json.tree);
    }
    this.sortCollections();
    // update parsing time
    this.totals.parsingTime += new Date().getTime() - start;
    this.isCoreParsed = true;
  }
  public getTrackByArtistAndName(artistName: string, trackName: string): Track {
    const artist: Artist = new Artist({ name: artistName, dummy: true });
    const coreArtist: Artist | undefined = this.artists[artist.escapedName];
    let ret: Track = new Track({});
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
    return this.tracks[id] || new Track({});
  }
  /** The artist with this name, or `undefined` when it is not in the collection. */
  public getArtistByName(artistName: string): Artist | undefined {
    const artist: Artist = new Artist({ name: artistName, dummy: true });
    return this.artists[artist.escapedName];
  }
  public getAlbumByArtistAndName(artist: Artist, albumName: string): Album {
    let ret: Album = new Album({});
    artist.albums.forEach((album) => {
      // console.info(album.name, albumName);
      if (album.name.toLowerCase() === albumName.toLowerCase()) {
        ret = album;
      }
    });
    return ret;
  }
  public getTrackByAlbumAndName(album: Album, trackName: string): Track {
    let ret: Track = new Track({});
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
          getFn: (track) => track.artist?.albumArtist || track.artist?.name || "",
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

    for (const album of Object.values(this.albums)) {
      for (const tracks of Object.values(album.discs)) {
        tracks.sort((a, b) => a.number - b.number);
      }
      album.tracks.sort(
        (a, b) => a.disc - b.disc || a.number - b.number
      );
    }

    this.sortedLetters = Object.keys(this.letters)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      .map((key) => {
        const letter: Letter = this.letters[key];
        letter.sortAndReturnArtistsBy("name", "asc");
        return letter;
      });
  }

  /** Returns the instance stored under `key`, storing `obj` when there is none. */
  private instanceIfPresent<T>(
    key: string,
    map: Record<string, T>,
    obj: T,
    excecuteIfNew: () => void
  ): T {
    if (map[key]) {
      return map[key];
    }
    map[key] = obj;
    excecuteIfNew();
    return obj;
  }
  private handleLetter(letter: Letter): Letter {
    return this.instanceIfPresent(letter.letter, this.letters, letter, () => {
      return;
    });
  }
  private handleArtist(letter: Letter, artist: Artist): Artist {
    const stored = this.instanceIfPresent(
      artist.escapedName,
      this.artists,
      artist,
      () => {
        letter.artists.push(artist);
        artist.letter = letter;
        this.totals.artists++;
      }
    );
    // any row of the artist may have its id: not every scanner row does
    stored.mbid ||= artist.mbid;
    return stored;
  }
  private handleAlbum(
    artist: Artist,
    album: Album,
    isFlacSupported: boolean = true
  ): Album {
    const stored = this.instanceIfPresent(
      artist.escapedName + "|" + album.escapedName,
      this.albums,
      album,
      () => {
        if (
          (album.type === "flac" && isFlacSupported) ||
          album.type !== "flac"
        ) {
          album.artist = artist;
          artist.albums.push(album);
          this.sortedAlbums.push(album);
          this.totals.albums++;
          if (this.years[String(album.year)]) {
            this.years[String(album.year)].albums.push(album);
          } else {
            const year: Year = new Year(album);
            year.albums.push(album);
            this.years[year.year] = year;
          }
        }
      }
    );
    stored.mbid ||= album.mbid;
    return stored;
  }
  private handleTrack(
    artist: Artist,
    album: Album,
    track: Track,
    isFlacSupported: boolean = true
  ): Track {
    return this.instanceIfPresent(
      track.id,
      this.tracks,
      track,
      () => {
        album.type =
          album.type && album.type !== track.type ? "mixed" : track.type;
        if (
          (track.type === "flac" && isFlacSupported) ||
          track.type !== "flac"
        ) {
          this.totals.tracks++;
          this.totals.playingTime += track.duration;
          track.artist = artist;
          track.album = album;
          album.tracks.push(track);
          // group by discnumber
          const disc: number = track.disc;
          if (!album.discs[`disc-${disc}`]) {
            album.discs[`disc-${disc}`] = [];
          }
          album.discs[`disc-${disc}`].push(track);
        } else {
          console.warn("skipping flac track, flac is not supported");
        }
      }
    );
  }

  private parseLine(source: SourceJson, isFlacSupported: boolean = true): void {
    // older and newer scanner rows read the same
    const line = normalizeSource(source);
    let letter: Letter = new Letter(line);
    if (letter.letter) {
      letter = this.handleLetter(letter);
    }
    let artist: Artist = new Artist(line);
    if (artist.name) {
      artist = this.handleArtist(letter, artist);
    }
    let album: Album = new Album(line);
    if (album.name) {
      album = this.handleAlbum(artist, album, isFlacSupported);
    }
    let track: Track = new Track(line);
    if (track.title) {
      track = this.handleTrack(artist, album, track, isFlacSupported);
    }
  }

  private parseTree(tree: SourceTree): void {
    // tslint:disable-next-line:forin
    for (const l in tree) {
      let letter: Letter = new Letter(normalizeSource(tree[l]));
      letter = this.handleLetter(letter);
      // tslint:disable-next-line:forin
      for (const a in tree[l].artists) {
        // add artist in letter
        let artist: Artist = new Artist(normalizeSource(tree[l].artists[a]));
        artist = this.handleArtist(letter, artist);
        // tslint:disable-next-line:forin
        for (const aa in tree[l].artists[a].albums) {
          // add albums in artist in letter
          let album: Album = new Album(
            normalizeSource(tree[l].artists[a].albums[aa])
          );
          album = this.handleAlbum(artist, album);
          // tslint:disable-next-line:forin
          for (const t in tree[l].artists[a].albums[aa].tracks) {
            let track: Track = new Track(
              normalizeSource(tree[l].artists[a].albums[aa].tracks[t])
            );
            track = this.handleTrack(artist, album, track);
          }
        }
      }
    }
  }
}
