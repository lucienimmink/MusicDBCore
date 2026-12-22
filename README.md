# MusicDBCore
Core of MusicDB Next.

See the [changelog](CHANGELOG.md) for what changed in each release, including
how to upgrade across breaking changes.

## Requirements

Since version 2 the package is ESM-only and exposes TypeScript source directly;
it does not ship generated JavaScript or declaration files. Use a
TypeScript-aware bundler or runtime that can load `.ts` files from dependencies.
TypeScript consumers need TypeScript 5.3 or newer.

For type-checking with `tsc`, enable Node ESM resolution and `.ts` imports:

```json
{
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "allowImportingTsExtensions": true,
    "noEmit": true
  }
}
```

## Installation

```sh
pnpm add @addasoft/musicdbcore@4
```

The package version is declared in `package.json` and is the source of truth
for code that needs version metadata.

## Parsing a collection

MusicDBCore reads the collection in format 2, `node-music.v2.json`, which
[scanner.py](https://github.com/lucienimmink/scanner.py) 3 writes and
node-mp3stream serves. Its README describes the format: albums that hold
their tracks, and a map of artists that albums and tracks point to by key.

```ts
import { musicdbcore } from "@addasoft/musicdbcore";

const music = new musicdbcore();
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
const album = artist.albums[0];
const track = music.getTrackById("5e9b3c9caec5e269");
track.source.url; // "John Coltrane/Blue Train/01 Blue Train.flac"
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
| `artistsByKey` | Every artist of the file, also those only credited on tracks | The file's key, `Artist.key` |
| `albumsByKey` | Albums | The file's key, `Album.key` |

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

### Track IDs from format 1

A track ID saved before format 2, such as in a playlist or by a plugin,
converts with `trackIdFromV1`. It returns `undefined` for an ID that is
already format 2.

```ts
import { trackIdFromV1 } from "@addasoft/musicdbcore";

let track = music.getTrackById(savedId);
if (!track.id) {
  const converted = await trackIdFromV1(savedId);
  if (converted) track = music.getTrackById(converted);
}
```

## Using models directly

Models are also available through package subpaths:

```ts
import Album from "@addasoft/musicdbcore/models/Album";
import Artist from "@addasoft/musicdbcore/models/Artist";
import Letter from "@addasoft/musicdbcore/models/Letter";
import Search from "@addasoft/musicdbcore/models/Search";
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
const matches = await new Search().doSearch({
  query: "Blue Train",
  keys: ["name"],
  list: [album],
});
```

Direct model construction initializes an individual model; it does not add
the track to the album or the album to the artist. Use
`musicdbcore.parseSourceJson` to build linked collection data.

## Tests

```sh
pnpm test
```

The tests read a collection that scanner.py 3.0.1 wrote for a small tagged
library; `test/fixtures/README.md` says how to make it again.
