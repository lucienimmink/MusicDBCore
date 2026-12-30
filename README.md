# MusicDBCore
Core of MusicDB Next.

See the [changelog](CHANGELOG.md) for what changed in each release, including
how to upgrade across breaking changes.

## Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [Parsing a collection](#parsing-a-collection)
- [Tests](#tests)
- [Documentation](#documentation)
- [Credits](#credits)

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
node-mp3stream serves. Its
[documentation](https://github.com/lucienimmink/scanner.py/blob/main/docs/OUTPUT-FORMAT.md) describes the format: albums that hold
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

## Tests

```sh
pnpm test
```

The tests read a collection that scanner.py 3.0.1 wrote for a small tagged
library; `test/fixtures/README.md` says how to make it again.

## Documentation

| Document                                 | What it covers                                             |
| ---------------------------------------- | ---------------------------------------------------------- |
| [Using a collection](docs/COLLECTION.md) | Maps, credits, finding tracks, searching and old track IDs |
| [Using models directly](docs/MODELS.md)  | Making an artist, album or track of your own               |
| [Changelog](CHANGELOG.md)                | What changed in each release, and how to upgrade           |

## Credits

MusicDBCore is made by [Lucien Immink](https://github.com/lucienimmink), with
thanks to:

- [@rsb1813](https://github.com/rsb1813): track lookup across artists of the
  same name ([#14](https://github.com/lucienimmink/MusicDBCore/pull/14))
