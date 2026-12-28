# Changelog

All notable changes to `@addasoft/musicdbcore` are listed here. The project
follows [Semantic Versioning](https://semver.org/).

## 5.0.1 - 2026-12-28

### Fixed

- `getTrackByArtistAndName` finds tracks on albums by every artist of the same
  sort name, not only by the first one. `getArtistByName` treats a name such as
  "Ann~2" as a name, not as the URL of a second "Ann". Thanks to
  [@rsb1813](https://github.com/rsb1813)
  ([#14](https://github.com/lucienimmink/MusicDBCore/pull/14)).

## 5.0.0 - 2026-12-24

Cleans up the API, fixes lookups, and adds helpers for finding tracks. The
collection file is still format 2.

### Breaking changes

- `musicdbcore` is now `MusicDBCore`:

  ```ts
  // 4.x
  import { musicdbcore } from "@addasoft/musicdbcore";
  // 5.x
  import { MusicDBCore } from "@addasoft/musicdbcore";
  ```

- `getTrackById`, `getTrackByArtistAndName` and `getAlbumByArtistAndName`
  return `undefined` when they find nothing, not an empty model. Check the
  result instead of its `id` or `name`.
- `getNextAlbum` can return `undefined`, for an album without artist.
- Models are always built from a source: `new Track()` and `new Album()`
  without arguments are gone, and `Track` needs its album. `Track.album` and
  `Track.source` are always there. `Album.artist`, `Track.artist` and
  `Artist.letter` are `undefined` instead of `null` when there is none.
- Player and display state is no longer part of the models. Keep it in your
  app. Removed: `isPlaying`, `isPaused`, `isLoved`, `position`, `buffered`,
  `showActions`, `date`, `nowPlaying` and `image` of `Track`; `art` and
  `isContinues` of `Album`; `art` of `Artist`; `active` of `Letter`.
- The artists of a letter are in the order of their sort name instead of their
  name, so `getNextAlbum` follows the order that lists show.
- Only one article is removed from an artist's name: "The A Team" is `A TEAM`
  under A, no longer `TEAM` under T. The URL of such an artist changes.
- Search is native code; `fuse.js` is no longer a peer dependency. You can
  remove it from your project unless you use it yourself.
- `searchArtist`, `searchAlbum` and `searchTrack` return an array instead of a
  `Promise`. `await` still works on it; `.then` does not.
- Searches find other things: every word of the query has to be there, in any
  order, and typos only count when nothing matches without them.
- Removed, as nothing used them:
  - `searchTrackByArtistAndTrack`: use `matchTrack`.
  - `trackList()`: use `Object.values(music.tracks)`.
  - `sortAndReturnAlbumsBy`, `sortAlbumsBy`, `sortAndReturnArtistsBy` and
    `sortArtistsBy`: `Artist.albums` is in order of year and `Letter.artists`
    in order of sort name. For another order, sort a copy.
  - `url()` of `Track`, `Artist` and `Letter`; `Album.url()` stays.
  - `isCoreParsed`, `VERSION` and `models/Search`.
- No longer public: `artistsByKey`, `albumsByKey`, `getTrackByAlbumAndName`,
  `getNextArtist`, `getNextLetter` and `resetCollection`. `parseSourceJson`
  replaces the collection by itself.
- `artistEscapedName` is exported from the package instead of from
  `models/Artist`; `artistSortName` is no longer exported.
- `main` and the top-level `types` are gone from `package.json`; `exports` has
  both.

### Added

- `matchTrack({ artist, title, album })`: the track that another service or a
  playlist means. It finds guests on compilations, and overlooks accents,
  punctuation and suffixes such as "(Remastered)", but never "(Live)".
- `findTrackById(id)` and `findTracksByIds(ids)`, which also find tracks by
  their format 1 ID.
- `Album.duration`: the playing time in ms.

### Fixed

- An artist whose name starts with an emoji no longer breaks the whole
  collection.
- `getNextAlbum` no longer skips albums when an artist has two of one name.
- `getNextAlbum` no longer keeps going round the same few albums after one of
  several artists. Such an album comes up only under its first artist, so each
  album has its turn once.
- `Album.sortedDiscs` is filled; it was always empty.
- `getTrackById("constructor")` and the like find nothing, instead of a
  property of every object.
- `getAlbumByArtistAndName` returns the first of several matches, as
  `getTrackByArtistAndName` does.

### Changed

- Searches are faster. The first one makes an index, which is kept until the
  collection changes.
- The package no longer holds the tests and development files.

## 4.0.0 - 2026-12-22

Reads the collection in format 2, `node-music.v2.json`, which scanner.py 3
writes. Format 1 is no longer read: update node-mp3stream to the version that
serves format 2.

### Breaking changes

- `parseSourceJson(json, isFlacSupported)` takes a format 2 collection
  (`SourceCollection`). Anything else throws an `UnsupportedFormatError`
  with the message `unsupported collection format` and a `code` of
  `UNSUPPORTED_FORMAT`. Flat arrays of rows and the `{ tree }` shape are
  gone.
- `SourceJson`, `SourceTree` and `normalizeSource` are removed. The types of
  the file are `SourceCollection`, `SourceArtist`, `SourceAlbum` and
  `SourceTrack`, exported from the package.
- Models are built from the file's entries, not from a row:
  `new Artist(source, key)`, `new Album(source, key, artists)`,
  `new Track(source, album, artists)`, `new Letter(artist)` and
  `new MediaSource(file, folder)`. Without arguments they make an empty
  model, as `new Track({})` did.
- `Artist.albumArtist`, `Artist.bio` and `Artist.isCollection` are removed.
  `Album.isCollection` replaces the last one: true for a compilation, or for
  an album with a track whose artists differ from the album's.
- `Track.trackArtist` is replaced by `Track.credit`: the track artist as
  displayed, the album's credit when the track has none.
- `Track.duration` comes from the file's `duration` only (ms); `seconds` is
  no longer read. `Track.disc` defaults to 1 instead of being guessed from
  the path.
- `MediaSource.url` is the album's `folder` and the track's `file` joined
  with `/`: the same path as format 1's `path`.
- `musicdbcore.artists` holds only artists with albums. An artist only
  credited on tracks of others' albums is in `artistsByKey`.
- The second artist of one sort name gets a suffix on its `escapedName`
  (`ANATHEMA~2`), and so does the second album of one name by one artist, so
  each has its own page. Format 1 merged them.
- An album listed under several artists has one entry in `albums`, under its
  first artist, and is in the `albums` of each of them.
- `searchTrackByArtistAndTrack` matches the track's and the album's credit.

### Added

- `musicdbcore.artistsByKey` and `musicdbcore.albumsByKey`, keyed by the
  file's keys, and `Artist.key` and `Album.key`.
- `Album.artists`, `Album.credit`, `Album.compilation` and `Album.folder`;
  `Track.artists` and `Track.mbid` (the MusicBrainz release track ID).
- `trackIdFromV1(id)`: the format 2 ID of a track ID saved before the
  upgrade, such as in a playlist or by a plugin; `undefined` for an ID that
  is already format 2. `getTrackById` stays synchronous: when it finds
  nothing, convert and look up again.

  ```ts
  let track = music.getTrackById(id);
  if (!track.id) {
    const converted = await trackIdFromV1(id);
    if (converted) track = music.getTrackById(converted);
  }
  ```

- Tests: `pnpm test`.

### Fixed

- Albums without a year are all in `years["0"]`; each used to replace the
  one before.

## 3.2.0 - 2026-12-16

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
