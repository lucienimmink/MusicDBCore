# Changelog

All notable changes to `@addasoft/musicdbcore` are listed here. The project
follows [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- Rows in scanner.py's newer format: `artists`, `albumartists`,
  `artistmbids` and `albumartistmbids` lists next to the single fields, and
  `null` for a field without a value. Both formats can be in one collection.
  `normalizeSource` reads a row of either format the same way: the artist
  and album artist come from the lists when a row has only those, and the
  artist's MusicBrainz id from `albumartistmbids` or `artistmbids` when
  `artistmbid` is empty.
- `SourceJson` fields accept `null`.

### Fixed

- An artist or album takes its MusicBrainz id from any of its rows, not
  only from the first one.

## 3.1.0 - 2026-12-15

### Added

- `Track.segment`: the part of its file a track is, in seconds, read from
  `start` and `end` of a source row. node-mp3stream publishes them for the
  tracks of a cue sheet, so several tracks share one file.
- `SourceJson.start` and `SourceJson.end`: optional, in seconds.

## 3.0.0 - 2026-12-13

### Breaking changes

- Search is now asynchronous. `searchArtist`, `searchAlbum`, `searchTrack`,
  `searchTrackByArtistAndTrack` and `Search.doSearch` return a `Promise` instead
  of an array, so callers must `await` the result:

  ```ts
  // 2.x
  const artists = music.searchArtist("coltrane");
  // 3.x
  const artists = await music.searchArtist("coltrane");
  ```

- `diacritics-normalizr` is no longer a peer dependency. You can remove it from
  your project unless you use it yourself.

### Changed

- Fuse.js loads on the first search instead of when the package is imported, so
  parsing a collection no longer waits for it.
- Accents are now removed with the built-in `String.prototype.normalize`.
  Letters without a decomposed form are folded explicitly, for example Ø to O,
  Æ to AE and Þ to TH.
- Developed and type-checked with TypeScript 7.

## 2.0.1 - 2026-12-03

### Changed

- The public API is fully typed. Collection maps are `Record<string, Model>`,
  `totals` has its own `Totals` type, and the search methods return typed
  arrays instead of `any`.
- `getArtistByName` returns `Artist | undefined`.
- `Search.doSearch` is generic over the type of the list it searches.

### Removed

- The internal `INameToValueMap` interface.

## 2.0.0 - 2026-12-03

### Breaking changes

- The package is ESM-only (`"type": "module"`) and ships its TypeScript source
  directly. It no longer includes generated JavaScript or declaration files in
  `dist`. Use a bundler or runtime that loads `.ts` files from dependencies.
  See [Requirements](README.md#requirements).
- Models are available through the `@addasoft/musicdbcore/models/*` subpaths.
- The core no longer logs `Core init <version>` to the console when it is
  constructed.

### Changed

- The version is read from `package.json`.
- `getTrackById` looks up the track directly instead of scanning every track.
- `resetCollection` also resets `isCoreParsed`.

## 1.13.0 - 2025-03-31

### Added

- Audio properties on `Track`: `samplerate`, `bitrate`, `channels` (default 2)
  and `bits_per_sample`.

## Earlier versions

Releases before 1.13.0 are tagged in the
[Git repository](https://github.com/lucienimmink/MusicDBCore/tags).
