# Using a collection

[← README](../README.md)

What `MusicDBCore` offers after `parseSourceJson`.

- [Maps](#maps)
- [Credits and artists](#credits-and-artists)
- [Finding tracks](#finding-tracks)
- [Searching](#searching)
- [Discs and playing time](#discs-and-playing-time)
- [Order](#order)
- [Track IDs from format 1](#track-ids-from-format-1)

## Maps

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

## Credits and artists

`Album.credit` and `Track.credit` are the artists as displayed, such as
"Anneke van Giersbergen & Danny Cavanagh"; a track without a credit of its
own has the album's. `Album.artists` and `Track.artists` are the `Artist`
models behind them. `Album.artist` and `Track.artist` are the album's first
artist, which routes use. `Album.isCollection` is true for a compilation and
for an album with a track whose artists differ from the album's.

## Finding tracks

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

## Searching

`searchArtist`, `searchAlbum` and `searchTrack` return what fits a query, best
first. Case, accents, punctuation and the order of words do not count. Only
when nothing fits, words of four letters or more may have a typo, and words of
eight or more two: `metalica` finds "Metallica".

## Discs and playing time

`Album.sortedDiscs` has the tracks of each disc, in the order of the disc
numbers. `Album.duration` is the playing time in ms.

## Order

`Letter.artists` is in the order of the sort names. `Artist.albums` goes from
old to new, with albums without a year last.

## Track IDs from format 1

A track ID saved before format 2, such as in a playlist or by a plugin, is
found by `findTrackById` and `findTracksByIds`. The track has the new ID. To
only convert an ID, use `trackIdFromV1`; it returns `undefined` for an ID that
is already format 2.

```ts
const track = await music.findTrackById(savedId);
```
