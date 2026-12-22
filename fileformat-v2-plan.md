# Plan: MusicDBCore 4.0.0 reads format 2

Status: done in 4.0.0. Part of the move to format 2 described in scanner.py's
`fileformat-plan.md`; scanner.py 3.0.0 writes format 2 already.

## Why

scanner.py 3.0.0 writes `node-music.v2.json`: albums that hold their tracks,
and a map of artists that albums and tracks point to by key. That is close
to the shape MusicDBCore builds, so parsing becomes a direct mapping instead
of rebuilding artists and albums from a row per track. MusicDBCore 4.0.0
reads only format 2.

## Format 2

```javascript
{
  "version": 2,
  "generated": 1766400000000,
  "artists": {
    "a7f3c1d2e4b5a6c7": { "name": "Anneke van Giersbergen", "mbid": "…" },
    "c19e0b2a3d4f5e6a": { "name": "Danny Cavanagh" }
  },
  "albums": {
    "b2d07e1f3a5c9d8b": {
      "title": "In Parallel",
      "year": "2009",
      "credit": "Anneke van Giersbergen & Danny Cavanagh",
      "artists": ["a7f3c1d2e4b5a6c7", "c19e0b2a3d4f5e6a"],
      "compilation": false,
      "mbid": "…",
      "albumgain": -8.1,
      "folder": "Anneke/In Parallel",
      "modified": 1477837993000,
      "tracks": [
        {
          "id": "5e9b3c9caec5e269", "disc": 1, "number": 1,
          "title": "Feel Alive", "file": "01 - Feel Alive.flac",
          "duration": 278000, "trackgain": -9.2, "type": "flac",
          "samplerate": 44100, "bits_per_sample": 16, "channels": 2,
          "bitrate": 900
        }
      ]
    }
  }
}
```

The full description is in scanner.py's README. Points that matter here:

- Fields without a value are left out, except `folder`, which is `""` for an
  album at the top of the library.
- A track's `credit` and `artists` are left out when they are the album's.
- Tracks come sorted by disc and number.
- `file` is the path from the album's `folder`. A cue track shares its
  `file` with others and has `start` and `end`, in seconds.
- `duration` is in milliseconds. There is no `seconds`, `path`, `url`,
  `albumArtist`, `name`, `sortName`, `bio` or `letter` any more.
- `mbid` on a track is the MusicBrainz release track ID.

## What changes

### Parsing (`core.ts`)

`parseSourceJson(json, isFlacSupported)` takes the format 2 object.

1. Reject anything without `version: 2` with an error whose message is
   `unsupported collection format`, and a `code` of
   `UNSUPPORTED_FORMAT`. JSMusicDB turns that into "update node-mp3stream".
2. Make one `Artist` per entry of `artists`, keyed by the file's key in a
   new `artistsByKey`.
3. For each album: make an `Album`, link it to each artist in its
   `artists`, and make its tracks in order. A track links to the artists of
   its own `artists`, or the album's when it has none.
4. Letters come from each artist's sort name; years from albums, as now.
5. Sort artists and albums with `Intl.Collator`, as now. Tracks need no
   sorting.

Remove `parseLine`, `parseTree`, `SourceTree`, `normalizeSource`,
`instanceIfPresent` and the format 1 fields of `SourceJson`. Replace
`SourceJson` with types for the format 2 file (`SourceCollection`,
`SourceArtist`, `SourceAlbum`, `SourceTrack`).

The filter for clients without FLAC support stays: skip a FLAC track, and
an album with only FLAC tracks.

### Keys: keep the public maps

JSMusicDB looks artists up as `mdb.artists[escapedName]` and albums as
`mdb.albums["artistEscapedName|albumEscapedName"]` in about 20 places, and
builds every URL from those names (`/letter/A/artist/ANATHEMA/album/…`).
Changing the keys would change every URL and break bookmarks. So:

- `artists`, `albums`, `tracks`, `letters` and `years` keep their keys.
- New: `artistsByKey` and `albumsByKey`, keyed by the file's keys, and
  `Artist.key` and `Album.key`.
- Format 2 can tell apart two artists of one name by their MusicBrainz IDs.
  They would share an `escapedName`; give the second one a suffix
  (`ANATHEMA~2`) so both have their own page.
- An album listed under several artists has one entry in `albums`, under
  its first artist, and is in each artist's `albums` list.

### Models

| Model | Change |
| --- | --- |
| `Artist` | Built from a `SourceArtist`: `name`, `mbid`, `key`. `sortName` derived from the name, as now. `albumArtist` and `bio` go. `isCollection` moves to `Album`. |
| `Album` | `name` from `title`; an album without `title` is named after its folder's last part. `credit`, `artists: Artist[]`, `compilation`, `folder`, `key`. `artist` stays, as the first of `artists`, for the routes. `isCollection`: `compilation`, or any track whose artists differ from the album's. |
| `Track` | `credit` (the track artist as displayed, the album's when the track has none) replaces `trackArtist`; `artists: Artist[]`. `artist` stays as the first of the album's artists. `mbid` is new. `duration` from `duration` only. `disc` defaults to 1; `guessBySource` goes. |
| `MediaSource` | `url` is `folder + "/" + file`, or `file` when `folder` is `""`: the same path as format 1's `path`, which `POST /api/media` and the player expect. |
| `Letter` | Built from an `Artist`, not from a source row. |
| `Year` | Unchanged. |

`Track.toJSON()` still returns only the `id`.

### Converting format 1 track IDs

Plugins and playlists saved before the upgrade hold format 1 IDs. A format
1 ID is base64 of a key string; a format 2 ID is the first 16 hex characters
of the SHA-1 of that same string. Export:

```ts
/** The format 2 id of a format 1 track id; undefined when it isn't one. */
export async function trackIdFromV1(id: string): Promise<string | undefined>
```

It uses `crypto.subtle.digest("SHA-1", …)`, which browsers and Node both
have. A 16-character lowercase hex string is already a format 2 ID: return
`undefined` for it. `getTrackById` stays synchronous; callers that find
nothing convert and look up again. JSMusicDB does that in two places.

Decode base64 to bytes and hash the bytes (the key string is UTF-8), so
names with accents convert correctly. Test with an ID from a real format 1
file and the format 2 ID scanner 3.0.0 gives the same track.

### Search

`searchTrackByArtistAndTrack` matches the track's `credit` and its album's
`credit`, instead of `artist.albumArtist || artist.name`.

## Tests

There are no tests yet. Add `node --test` with a small format 2 sample:

- a collab album with two artists: listed under both, one entry in `albums`
- a VA album: track credits differ, `isCollection` is true
- an album at the top of the library: `MediaSource.url` is the bare file
- an album in `CD1/`/`CD2/`: two discs, the paths keep the disc folder
- a cue track: `segment` from `start` and `end`
- two artists of one name with different IDs: two pages
- a format 1 array is rejected with `UNSUPPORTED_FORMAT`
- `trackIdFromV1` on a known pair of IDs, one with accents
- FLAC filtering with `isFlacSupported = false`

## Documentation

- README: format 2 only, the new fields and maps, `trackIdFromV1`.
- CHANGELOG: a 4.0.0 entry with the breaking changes. Move the "Unreleased"
  entry about scanner rows with `artists` lists into 3.3.0 or drop it, as
  4.0.0 no longer reads rows.

## Release

MusicDBCore 4.0.0, a breaking change. Release it before JSMusicDB's next
major, which depends on it.
