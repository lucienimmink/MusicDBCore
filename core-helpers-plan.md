# Plan: MusicDBCore 4.0.1, 4.1.0 and 5.0.0

Status: done in MusicDBCore, to be released together as 5.0.0; there is no 4.0.1 or
4.1.0. Moving JSMusicDB to 5.0.0 is still to do.

Different from the plan: letters list their artists by sort name, since lists
now sort a copy and `getNextArtist` has to follow the same order.
`sortAlbumsBy` and `sortArtistsBy` are gone. `getNextAlbum` passes an album of
several artists only under its first one: it kept going round the same albums.
A native search replaces Fuse.js, so there is no Fuse index to keep.
What JSMusicDB does not use is removed or private, such as the sort methods,
`Track.url()`, `VERSION` and `normalizeName`; the changelog lists it.

| Release | Holds |
| --- | --- |
| 4.0.1 | Bug fixes, packaging and cleanup, without breaking changes |
| 4.1.0 | New helpers for finding tracks and reading albums |
| 5.0.0 | The breaking changes: names, return values, player state, URLs |

Each release can go out on its own, in this order.

## 4.0.1: fixes and cleanup

### Bugs

1. **A name that starts with an emoji breaks the whole collection.**
   `Letter` takes the first UTF-16 unit with `substr(0, 1)`, which is half an
   emoji, and `encodeURIComponent` throws a `URIError`. Take the first code
   point instead.
2. **`getNextAlbum` can skip albums.** `getIndex` compares `escapedName` and
   keeps the last match. An album is only unique by that name under its first
   artist, so an artist with two albums "Demo", one of them a collab listed
   under someone else, jumps from the first to past the second. Compare
   `key` for albums and artists, and `letter` for letters. Do not use
   `indexOf`: JSMusicDB passes an album from a playlist saved in IndexedDB,
   which is a copy.
3. **`getTrackById("constructor")` returns a function.** The maps are plain
   objects and inherit from `Object.prototype`. Make them with
   `Object.create(null)`.
4. **Lookups disagree on duplicates.** `getTrackByArtistAndName` returns the
   first match, `getAlbumByArtistAndName` and `getTrackByAlbumAndName` the
   last. All return the first.

### Packaging

- Add `"files": ["src", "CHANGELOG.md"]`. Without it npm also gets the
  tests, `renovate.json` and the plans.
- `VERSION` imports all of `package.json`, which can end up in the app's
  bundle. Make it a constant, with a test that it equals the version in
  `package.json`.
- Delete `typings.json`: its tool is long gone, and it lists lodash.
- Add a CI workflow that runs `pnpm compile` and `pnpm test`. Renovate is set
  to merge updates once checks pass, but this repository has none.

### Code

- One `stripFromName`, in place of the copies in `Artist` and `Letter`, in a
  shared file with the accent table. `normalizeName` in 4.1.0 uses that file
  too.
- `find`, `for…of`, `toSorted` and `Object.values` in place of `some` and
  `forEach` that set an outer variable, and of `Object.keys().sort().map()`.
- One shared `Intl.Collator` instead of a new one per sort.
- Sort albums without a year last on purpose. They are last now because
  `sortValue` compares them as the text `"undefined"`.
- Keep the Fuse index per list until `resetCollection`. Each search sorts the
  list and builds the index again: in a test with 80,000 tracks, reusing it
  took a search from about 80 to 50 ms.
- Measure `parsingTime` with `performance.now()`.
- Remove the `tslint` comments and commented-out code, and move the imports
  in `Letter.ts` to the top.

### TypeScript

Turn on `noUncheckedIndexedAccess` (10 errors to fix), `noImplicitReturns`
(1), `verbatimModuleSyntax` and `erasableSyntaxOnly` (none). Use
`import type` where a model is only used as a type, which removes the
circular imports between the models. Type-check the tests too.

### Tests

One per bug above, albums without a year, and a search after a second
`parseSourceJson` that must not find the old collection.

## 4.1.0: collection helpers

### Why

JSMusicDB and its plugins each write their own code for questions about the
collection: is this the same name, which track is this, how long is this
album. The copies differ, and some have bugs. These helpers move into the
core:

| Helper | Replaces |
| --- | --- |
| `normalizeName` | `loose` in the paste-playlist plugin, `normalise` in missing-albums |
| `matchTrack` | the lookups by name for Last.fm and ListenBrainz playlists, and part of paste-playlist's `find.js` |
| `findTrackById`, `findTracksByIds` | JSMusicDB's `track-ids.ts` |
| `Album.sortedDiscs`, `Album.duration` | the disc sorting in JSMusicDB's `album.ts`, and `totalDuration` for whole albums |

Everything is an addition. Existing methods keep their results, so this is a
minor release.

### What changes

#### 1. `normalizeName`

```ts
/** A name to compare with: without case, accents and punctuation. */
export function normalizeName(name: string): string
```

- Lower case, without Latin accents: `Beyoncé` is `beyonce`.
- Letters that do not decompose are folded with the table `Letter.ts` has
  now: `Mø` is `mo`. The table moves to a shared file; `Letter` keeps its
  results.
- `&` is `and`. Apostrophes go: `Don't` is `dont`. Other punctuation is a
  space, and spaces collapse.
- Only the combining marks U+0300 to U+036F go. Removing every mark would
  make different Japanese or Hindi names equal.
- A name of only punctuation, such as `!!!` or `( )`, is returned trimmed
  rather than empty. Otherwise all such names would be equal.

It does not remove a leading "The" or a suffix such as "(Remastered)".
Those are choices of `matchTrack`, not part of what a name is.

#### 2. `matchTrack`

```ts
export interface TrackQuery {
  artist: string;
  title: string;
  /** Picks between several matches; it never rules one out. */
  album?: string;
}

public matchTrack(query: TrackQuery): Track | undefined
```

It tries these in order, and stops at the first that finds a track:

1. Artist and title, ignoring only case.
2. Artist and title through `normalizeName`.
3. The same, without edition suffixes on either title.

The artist may be any of the track's `artists`, the track's `credit`, or the
album's artists or credit. This finds a guest on a compilation, which
`getTrackByArtistAndName` misses because it only looks through the artist's
own albums. Artists compare without a leading "The" or "A", as
`getArtistByName` does.

**Edition suffixes** are a last part in brackets, or after ` - `, with a word
such as remaster(ed), deluxe, mono, stereo or anniversary; and
`feat.`/`ft.` with a name. "Live", "acoustic", "demo" and "remix" stay:
they are other recordings.

**Several matches:** the one on `album` wins, then one on an album that is
not a collection, then the first in the file.

**Speed:** playlists match a list of tracks at a time. The first call builds
an index from normalized artist and title to tracks; later calls only look
up. `resetCollection` clears it. Parsing does not get slower.

**No MusicBrainz IDs.** `Track.mbid` is the release track ID. Services
usually give a recording ID, which is a different one and would never match.
This needs a new field in the scanner first.

#### 3. `findTrackById` and `findTracksByIds`

```ts
public findTrackById(id: string): Promise<Track | undefined>
/** In the order of `ids`; unknown ones are left out. */
public findTracksByIds(ids: readonly string[]): Promise<Track[]>
```

An ID that is not found is converted with `trackIdFromV1` and looked up
again. An ID that is not a string or is empty gives `undefined`, as saved
playlists can hold anything. `getTrackById` stays synchronous and keeps
returning an empty `Track`.

#### 4. `Album.sortedDiscs` and `Album.duration`

- `sortedDiscs` exists but is always empty. Fill it while parsing, in
  order of disc number. JSMusicDB sorts the disc keys as text, which puts disc 10
  before disc 2.
- `duration` is new: the playing time in ms of the album's tracks, without
  skipped FLAC tracks. It is a plain field, not a getter: JSMusicDB stores
  albums in IndexedDB, which drops getters of a class.

### Tests

Add to `test/core.test.ts`. The scanner fixture stays as it is; cases it does
not cover use small collections written in the test.

- `normalizeName`: accents, `Ø`, `&`, apostrophes, `!!!`, and two Japanese
  names that differ only by a mark
- `matchTrack`: a guest on a compilation (Ayreon on "Prog Hits"), `Bjork`
  for `Björk`, a "(Remastered)" title both ways, "(Live)" not matching the
  studio track, `album` as tie-break, the second of two artists of one name,
  no match, and a new collection after `parseSourceJson` runs again
- `findTrackById`: format 2, format 1, unknown and empty IDs;
  `findTracksByIds` keeps the order
- `sortedDiscs` with 10 or more discs; `duration` with and without FLAC

### Documentation

- README: a "Finding tracks" section. The section on format 1 track IDs uses
  `findTrackById` instead of the lookup written out by hand.
- CHANGELOG: a 4.1.0 entry, with the filled `sortedDiscs` under "Fixed".

### Order of work

1. `normalizeName` and the shared table
2. `matchTrack`
3. `findTrackById` and `findTracksByIds`
4. `sortedDiscs` and `duration`
5. README, CHANGELOG and version, then release 4.1.0

Steps 3 and 4 do not depend on the others.

### After the release, in JSMusicDB

- Replace `track-ids.ts`, the disc sorting in `album.ts`, and
  `totalDuration` where it gets a whole album. `local.ts` builds albums
  itself, so it has to set `duration` too. Playlists saved before the update
  hold albums without `duration`.
- Use `matchTrack` for the Last.fm and ListenBrainz playlists. Radio needs a
  check first: it asks for an artist's own tracks, and would now also get
  their guest tracks.
- Keep `drop/match.ts`: it compares lengths and places on the album, which
  `matchTrack` does not.
- Plugins cannot import the core. They profit once the app's
  `library.match` uses `matchTrack`; paste-playlist can then drop most of its
  own search.

### Not in this release

- `artist.appearsOn`, `randomTracks`, `randomAlbums`, `getPreviousAlbum` and
  `getPreviousArtist`: useful, but they replace little code today.
- Radio, playlists, ReplayGain playback and time formatting: they depend on
  Last.fm, the player or the locale, and stay in the app.
- `Track.url()`: see 5.0.0.

## 5.0.0: breaking changes

### Names and files

- `musicdbcore` becomes `MusicDBCore`; `SearchOptions.fuziness` becomes
  `fuzziness`.
- `src/org/arielext/musicdb/` becomes `src/`. The import paths stay the same,
  as `exports` maps them.

### Package

The package keeps shipping only TypeScript source, without a build step.

- Drop `main` and the top-level `types`: `exports` covers both.
- Add `"sideEffects": false`, so bundlers can leave out what is not used.
- README: say that plain Node cannot import the package, as it refuses to
  strip types from files in `node_modules`. It needs a bundler, or a runtime
  that does read them.

### Return values

| Now | 5.0.0 |
| --- | --- |
| `getTrackById`, `getTrackByArtistAndName`, `getTrackByAlbumAndName` return an empty `Track` | `Track \| undefined` |
| `getAlbumByArtistAndName` returns an empty `Album` | `Album \| undefined` |
| `getNextAlbum`, `getNextArtist`, `getNextLetter` can return `undefined` for an empty collection, though typed otherwise | typed with `undefined` |

The models then no longer need to be built without arguments, so `source` is
required and fields such as `Track.album` are no longer `null`.

### Player state leaves the models

A model describes the collection, not what the app does with it.

- `Track`: remove `isPlaying`, `isPaused`, `isLoved`, `position`, `buffered`,
  `showActions`, `date`, `nowPlaying` and `image`.
- `Album`: remove `art` and `isContinues`. `Artist`: remove `art`. `Letter`:
  remove `active`.

JSMusicDB uses the player fields of `Track` in many places, so this is the
largest job. It can start before 5.0.0: keep the state in the app, for example
in a type that holds a `Track` and its state, and stop using the fields.

### Sorting

- `sortkey` and `direction` become unions such as `"asc" | "desc"` instead of
  `string`. JSMusicDB repeats these signatures with `string` in its types.
- `sortAndReturnArtistsBy` and `sortAndReturnAlbumsBy` return a sorted copy.
  They now reorder the collection for everyone, which also changes what
  `getNextAlbum` and `getNextArtist` give.

### URLs

- "The A Team" is filed under T as `TEAM`: both "The " and "A " are removed.
  Remove only the first article, so it becomes `A TEAM` under A. The URL of
  such an artist changes. JSMusicDB has a copy of this rule in
  `utils/player.ts`, which should use `artistEscapedName`.
- `Track.url()` uses the names of the artist and album where `Album.url()`
  uses `escapedName`, so it gives another path, and the wrong artist for
  `ANATHEMA~2`. Use `escapedName`. JSMusicDB does not call it.

### Order of work

1. JSMusicDB keeps the player state itself, still on 4.x
2. Return values and models
3. Sorting and URLs
4. Names, files and `package.json`
5. A migration section in the CHANGELOG, then a prerelease
6. JSMusicDB on the prerelease, then release 5.0.0

## Decided

1. "(Live)" never matches the studio track, also when nothing else does: a
   missing track is better than the wrong one.
2. `matchTrack` finds guest tracks by default. Radio is the one caller to
   check before it switches.
3. "The A Team" moves to `A TEAM` under A in 5.0.0, without a redirect from
   the old URL.
4. The package ships only TypeScript, no compiled files.
