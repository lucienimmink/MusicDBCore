# Using models directly

[← README](../README.md)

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
