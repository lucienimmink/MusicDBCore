# MusicDBCore
Core of MusicDB Next.

See the [changelog](CHANGELOG.md) for what changed in each release, including
how to upgrade across breaking changes.

## Requirements

The package is ESM-only and ships TypeScript source, without generated
JavaScript or declaration files. Use a TypeScript-aware bundler, or a runtime
that can load `.ts` files from dependencies. Plain Node cannot: it refuses to
strip types from files in `node_modules`.

The code uses ES2024, such as `toSorted` and `toWellFormed`. TypeScript
consumers need TypeScript 5.7 or newer, with a `lib` that has these.

For type-checking with `tsc`, enable Node ESM resolution and `.ts` imports:

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "allowImportingTsExtensions": true,
    "noEmit": true
  }
}
```

## Installation

```sh
pnpm add @addasoft/musicdbcore@5
```

The package version is declared in `package.json` and is the source of truth
for code that needs version metadata.

## Parsing a collection

MusicDBCore reads the collection in format 2, `node-music.v2.json`, which
[scanner.py](https://github.com/lucienimmink/scanner.py) 3 writes and
node-mp3stream serves. Its README describes the format: albums that hold
their tracks, and a map of artists that albums and tracks point to by key.

```ts
import { MusicDBCore } from "@addasoft/musicdbcore";

const music = new MusicDBCore();
music.parseSourceJson({
  version: 2,
  artists: {
    a7f3c1d2e4b5a6c7: { name: "John Coltrane" },
  },
  albums: {
    b2d07e1f3a5c9d8b: {
      title: "Blue Train",
      year: "1957",
      credit: "John Coltrane",
      artists: ["a7f3c1d2e4b5a6c7"],
      folder: "John Coltrane/Blue Train",
      tracks: [
        {
          id: "5e9b3c9caec5e269",
          disc: 1,
          number: 1,
          title: "Blue Train",
          file: "01 Blue Train.flac",
          duration: 640000,
          type: "flac",
        },
      ],
    },
  },
});

const artist = music.getArtistByName("John Coltrane");
const album = artist?.albums[0];
const track = music.getTrackById("5e9b3c9caec5e269");
track?.source.url; // "John Coltrane/Blue Train/01 Blue Train.flac"
```

Parsing creates and links the artist, album, letter, track, media source, and
year models. A collection in another format throws an error with the
`code` `UNSUPPORTED_FORMAT`. Pass `false` as the second argument for a
client without FLAC support: FLAC tracks, and albums with only FLAC tracks,
are left out.

### Maps

| Map | Holds | Keyed by |
| --- | --- | --- |
| `artists` | Artists with albums | Escaped sort name, as in URLs: `ANATHEMA` |
| `albums` | Albums, under their first artist | `${artist.escapedName}\|${album.escapedName}` |
| `tracks` | Tracks | Track ID |
| `letters`, `years` | Artists by letter, albums by year | Letter, year |

Two artists of one sort name, which the file tells apart by their
MusicBrainz IDs, each have a page: the second one's `escapedName` has a
suffix, `ANATHEMA~2`. The same goes for two albums of one name by one
artist. An album of several artists is in the `albums` of each of them.

### Credits and artists

`Album.credit` and `Track.credit` are the artists as displayed, such as
"Anneke van Giersbergen & Danny Cavanagh"; a track without a credit of its
own has the album's. `Album.artists` and `Track.artists` are the `Artist`
models behind them. `Album.artist` and `Track.artist` are the album's first
artist, which routes use. `Album.isCollection` is true for a compilation and
for an album with a track whose artists differ from the album's.

### Finding tracks

Lookups return `undefined` for what is not in the collection.

| Method | Finds |
| --- | --- |
| `getTrackById(id)` | The track with this ID |
| `findTrackById(id)`, `findTracksByIds(ids)` | The same, also for format 1 IDs; asynchronous |
| `getTrackByArtistAndName(artist, title)` | A track on an album of the artist, by its exact title without case |
| `matchTrack({ artist, title, album })` | The track another service or a playlist means |
| `searchTrack(query)` | Tracks with a title like the query |

`matchTrack` is for names from elsewhere, such as Last.fm:

```ts
music.matchTrack({ artist: "Bjork", title: "Hidden Place (Remastered)" });
```

The artist can be one of the track or of its album, so it finds a guest on a
compilation. It looks for the same names first, then without accents and
punctuation, then without suffixes such as "(Remastered)" or "feat. X". A
suffix of another recording, such as "(Live)", has to match. `album` is
optional: it picks between several matches, and never rules one out.

### Searching

`searchArtist`, `searchAlbum` and `searchTrack` return what fits a query, best
first. Case, accents, punctuation and the order of words do not count. Only
when nothing fits, words of four letters or more may have a typo, and words of
eight or more two: `metalica` finds "Metallica".

### Discs and playing time

`Album.sortedDiscs` has the tracks of each disc, in the order of the disc
numbers. `Album.duration` is the playing time in ms.

### Order

`Letter.artists` is in the order of the sort names. `Artist.albums` goes from
old to new, with albums without a year last.

### Track IDs from format 1

A track ID saved before format 2, such as in a playlist or by a plugin, is
found by `findTrackById` and `findTracksByIds`. The track has the new ID. To
only convert an ID, use `trackIdFromV1`; it returns `undefined` for an ID that
is already format 2.

```ts
const track = await music.findTrackById(savedId);
```

## Using models directly

Models are also available through package subpaths:

```ts
import Album from "@addasoft/musicdbcore/models/Album";
import Artist from "@addasoft/musicdbcore/models/Artist";
import Letter from "@addasoft/musicdbcore/models/Letter";
import Track from "@addasoft/musicdbcore/models/Track";
import Year from "@addasoft/musicdbcore/models/Year";

const artist = new Artist({ name: "John Coltrane" }, "a7f3c1d2e4b5a6c7");
const album = new Album(
  { title: "Blue Train", year: "1957", folder: "John Coltrane/Blue Train", tracks: [] },
  "b2d07e1f3a5c9d8b",
  [artist]
);
const track = new Track(
  { id: "5e9b3c9caec5e269", title: "Blue Train", file: "01 Blue Train.flac" },
  album
);
const letter = new Letter(artist);
const year = new Year(album);
```

Direct model construction initializes an individual model; it does not add
the track to the album or the album to the artist. Use
`MusicDBCore.parseSourceJson` to build linked collection data.

## Tests

```sh
pnpm test
```

The tests read a collection that scanner.py 3.0.1 wrote for a small tagged
library; `test/fixtures/README.md` says how to make it again.

## Contributors

MusicDBCore is made by [Lucien Immink](https://github.com/lucienimmink), with
thanks to:

- [@rsb1813](https://github.com/rsb1813): track lookup across artists of the
  same name ([#14](https://github.com/lucienimmink/MusicDBCore/pull/14))
