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
pnpm add @addasoft/musicdbcore@3
```

The package version is declared in `package.json` and is the source of truth
for code that needs version metadata.

## Parsing a collection

```ts
import { musicdbcore } from "@addasoft/musicdbcore";

const music = new musicdbcore();
music.parseSourceJson([
  {
    id: "track-1",
    album: "Blue Train",
    title: "Blue Train",
    artist: "John Coltrane",
    albumartist: "John Coltrane",
    year: "1957",
    disc: 1,
    number: 1,
    seconds: 640,
    type: "flac",
    file: "/music/Blue Train/01 Blue Train.flac",
  },
]);

const artist = music.getArtistByName("John Coltrane");
const album = artist.albums[0];
const track = music.getTrackById("track-1");
```

Parsing creates and links the artist, album, letter, track, media source, and
year models. Use the core parser when you need this complete collection graph.

## Using models directly

Models are also available through package subpaths:

```ts
import Album from "@addasoft/musicdbcore/models/Album";
import Artist from "@addasoft/musicdbcore/models/Artist";
import Letter from "@addasoft/musicdbcore/models/Letter";
import MediaSource from "@addasoft/musicdbcore/models/MediaSource";
import Search from "@addasoft/musicdbcore/models/Search";
import Track from "@addasoft/musicdbcore/models/Track";
import Year from "@addasoft/musicdbcore/models/Year";

const row = {
  id: "track-1",
  album: "Blue Train",
  title: "Blue Train",
  artist: "John Coltrane",
  albumartist: "John Coltrane",
  year: "1957",
  disc: 1,
  number: 1,
  seconds: 640,
  file: "/music/Blue Train/01 Blue Train.flac",
};

const artist = new Artist(row);
const album = new Album(row);
const letter = new Letter(row);
const track = new Track(row);
const source = new MediaSource({ file: row.file });
const year = new Year(album);
const matches = await new Search().doSearch({
  query: "Blue Train",
  keys: ["name"],
  list: [album],
});
```

Direct model construction initializes an individual model; it does not connect
the models to each other. Use `musicdbcore.parseSourceJson` to build linked
collection data.
