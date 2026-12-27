import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MusicDBCore,
  trackIdFromV1,
  type SourceAlbum,
  type SourceCollection,
  type SourceTrack,
} from "../src/core.ts";
import { normalizeName } from "../src/names.ts";
import { createSearch } from "../src/searching.ts";

/**
 * A collection that scanner.py 3.0.1 wrote for a small tagged library,
 * with fixed times: see test/fixtures/README.md.
 */
const fixture = (): SourceCollection =>
  JSON.parse(
    readFileSync(new URL("./fixtures/node-music.v2.json", import.meta.url), "utf8")
  );

/** A value that has to be there. */
const some = <T>(value: T | undefined): T => {
  assert.ok(value !== undefined);
  return value;
};

/** A collection of artists by name, and albums that name theirs. */
const collection = (
  albums: (Partial<SourceAlbum> & { by: string[] })[]
): SourceCollection => ({
  version: 2,
  artists: Object.fromEntries(
    albums
      .flatMap(({ by, tracks = [] }) => [
        ...by,
        ...tracks.flatMap(({ artists = [] }) => artists),
      ])
      .map((name) => [name, { name }])
  ),
  albums: Object.fromEntries(
    albums.map(({ by, ...album }, i) => [
      `album${i}`,
      { folder: `folder${i}`, artists: by, tracks: [song(`t${i}`)], ...album },
    ])
  ),
});
const song = (id: string, more: Partial<SourceTrack> = {}): SourceTrack => ({
  id,
  title: id,
  file: `${id}.mp3`,
  duration: 1000,
  ...more,
});

const parse = (json = fixture(), isFlacSupported = true) => {
  const music = new MusicDBCore();
  music.parseSourceJson(json, isFlacSupported);
  return music;
};

const albumWithKey = (music: MusicDBCore, key: string) =>
  music.sortedAlbums.find((album) => album.key === key);

describe("parseSourceJson", () => {
  it("rejects a format 1 collection", () => {
    const music = new MusicDBCore();
    assert.throws(
      // @ts-expect-error format 1 is a row per track
      () => music.parseSourceJson([{ id: "x", title: "X", album: "Y" }]),
      { message: "unsupported collection format", code: "UNSUPPORTED_FORMAT" }
    );
    assert.throws(
      // @ts-expect-error not a collection
      () => music.parseSourceJson({ version: 3, artists: {}, albums: {} }),
      { code: "UNSUPPORTED_FORMAT" }
    );
  });

  it("counts the collection", () => {
    const music = parse();
    assert.equal(music.totals.albums, 9);
    assert.equal(music.totals.tracks, 14);
    // Opeth and Ayreon are only on the compilation, but Opeth has an album
    assert.equal(music.totals.artists, 9);
  });

  it("lists a collab album under both artists, with one entry in albums", () => {
    const music = parse();
    const anneke = music.getArtistByName("Anneke van Giersbergen")!;
    const danny = music.getArtistByName("Danny Cavanagh")!;
    const album = some(albumWithKey(music, "054e5f395cd9ddd9"));
    assert.equal(album.name, "In Parallel");
    assert.equal(album.credit, "Anneke van Giersbergen & Danny Cavanagh");
    assert.deepEqual(album.artists, [anneke, danny]);
    assert.equal(album.artist, anneke);
    assert.ok(anneke.albums.includes(album));
    assert.deepEqual(danny.albums, [album]);
    // sorted by year
    assert.deepEqual(anneke.albums.map((a) => a.name), ["In Parallel", "Drive"]);
    const keys = Object.keys(music.albums).filter((key) => music.albums[key] === album);
    assert.deepEqual(keys, ["ANNEKE%20VAN%20GIERSBERGEN|IN%20PARALLEL"]);
    assert.equal(album.mbid, "33333333-3333-3333-3333-333333333333");
    assert.equal(anneke.mbid, "11111111-1111-1111-1111-111111111111");
    assert.equal(anneke.key, "b1e140da86726840");
    assert.equal(album.isCollection, false);
    const track = some(album.tracks[0]);
    assert.equal(track.credit, album.credit);
    assert.deepEqual(track.artists, [anneke, danny]);
    assert.equal(track.artist, anneke);
  });

  it("marks a various artists album as a collection with track credits", () => {
    const music = parse();
    const album = some(music.albums["VARIOUS%20ARTISTS|PROG%20HITS"]);
    assert.equal(album.compilation, true);
    assert.equal(album.isCollection, true);
    assert.equal(album.credit, "Various Artists");
    assert.deepEqual(album.tracks.map((t) => t.credit), ["Opeth", "Ayreon"]);
    assert.deepEqual(album.tracks.map((t) => t.artists[0]?.name), ["Opeth", "Ayreon"]);
    assert.equal(album.tracks[0]?.artist?.name, "Various Artists");
    // an artist only on others' albums has no page
    assert.equal(music.getArtistByName("Ayreon"), undefined);
  });

  it("marks an album with a track of other artists as a collection", () => {
    const json = fixture();
    const drive = some(json.albums["56ace40142d6fe05"]);
    json.albums["056e5f395cd9ddd9"] = {
      ...drive,
      title: "Guest",
      tracks: [
        {
          ...some(drive.tracks[0]),
          id: "0000000000000001",
          credit: "Anneke van Giersbergen feat. Danny Cavanagh",
          artists: ["b1e140da86726840", "b928676e4ed70131"],
        },
      ],
    };
    const album = some(albumWithKey(parse(json), "056e5f395cd9ddd9"));
    assert.equal(album.compilation, false);
    assert.equal(album.isCollection, true);
  });

  it("keeps the bare file of an album at the top of the library", () => {
    const music = parse();
    const track = some(music.getTrackById("739f1b2b82b635d2"));
    assert.equal(track.album.folder, "");
    assert.equal(track.source.url, "Loose Track.mp3");
  });

  it("keeps the disc folders in the paths of a two disc album", () => {
    const music = parse();
    const bjork = some(music.getArtistByName("Björk"));
    const album = some(music.getAlbumByArtistAndName(bjork, "Vespertine"));
    assert.equal(album.folder, "Björk/Vespertine");
    assert.deepEqual(Object.keys(album.discs), ["disc-1", "disc-2"]);
    assert.deepEqual(album.tracks.map((t) => [t.disc, t.number]), [[1, 1], [2, 1]]);
    assert.deepEqual(album.tracks.map((t) => t.source.url), [
      "Björk/Vespertine/CD1/01 - Hidden Place.mp3",
      "Björk/Vespertine/CD2/01 - Pagan Poetry.mp3",
    ]);
    assert.equal(album.artist?.letter?.letter, "B");
    assert.equal(album.url(), "/letter/B/artist/BJ%C3%96RK/album/VESPERTINE");
  });

  it("reads the segment of a cue track", () => {
    const music = parse();
    const { tracks } = some(music.albums["OPETH|BLACKWATER%20PARK"]);
    const [leper, bleak] = [some(tracks[0]), some(tracks[1])];
    assert.deepEqual(leper.segment, { start: 0, end: 623 });
    assert.deepEqual(bleak.segment, { start: 623, end: 1500 });
    assert.equal(bleak.source.url, leper.source.url);
    assert.equal(bleak.source.url, "Opeth/Blackwater Park/Opeth - Blackwater Park.flac");
    assert.equal(bleak.duration, 877000);
    assert.equal(music.getTrackById("739f1b2b82b635d2")?.segment, undefined);
  });

  it("gives two artists of one name a page each", () => {
    const music = parse();
    const first = some(music.artists["ANATHEMA"]);
    const second = some(music.artists["ANATHEMA~2"]);
    assert.notEqual(first, second);
    assert.deepEqual(
      [first.mbid, second.mbid].sort(),
      ["44444444-4444-4444-4444-444444444444", "55555555-5555-5555-5555-555555555555"]
    );
    assert.equal(first.albums.length, 1);
    assert.equal(second.albums.length, 1);
    assert.equal(music.albums[`ANATHEMA~2|${second.albums[0]?.escapedName}`], second.albums[0]);
    assert.equal(music.letters["A"]?.artists.filter((a) => a.name === "Anathema").length, 2);
  });

  it("gives the second album of one name by one artist a suffix", () => {
    const json = fixture();
    const drive = some(json.albums["56ace40142d6fe05"]);
    json.albums["ffffffffffffffff"] = {
      ...drive,
      folder: "Anneke/Drive (live)",
      tracks: [{ ...some(drive.tracks[0]), id: "0000000000000002" }],
    };
    const music = parse(json);
    assert.equal(music.albums["ANNEKE%20VAN%20GIERSBERGEN|DRIVE"]?.key, "56ace40142d6fe05");
    assert.equal(music.albums["ANNEKE%20VAN%20GIERSBERGEN|DRIVE~2"]?.key, "ffffffffffffffff");
  });

  it("names an album without title after its folder", () => {
    const json = fixture();
    delete some(json.albums["dd7cf0fa01f27fa5"]).title;
    const album = albumWithKey(parse(json), "dd7cf0fa01f27fa5");
    assert.equal(album?.name, "Judgement");
  });

  it("leaves out FLAC tracks and FLAC albums without FLAC support", () => {
    const music = parse(fixture(), false);
    assert.equal(albumWithKey(music, "054e5f395cd9ddd9"), undefined);
    assert.equal(albumWithKey(music, "12a4558a9aa5ea03"), undefined);
    assert.equal(music.getArtistByName("Anneke van Giersbergen"), undefined);
    assert.equal(music.getArtistByName("Opeth"), undefined);
    const mixed = some(albumWithKey(music, "f62b2707ea727062"));
    assert.deepEqual(mixed.tracks.map((t) => t.title), ["Lossy"]);
    assert.equal(mixed.type, "mp3");
    assert.equal(music.totals.tracks, 8);
    assert.equal(albumWithKey(parse(), "f62b2707ea727062")?.type, "mixed");
  });

  it("groups albums by year", () => {
    const music = parse();
    assert.deepEqual(
      some(music.years["2001"]).albums.map((a) => a.name).sort(),
      ["Blackwater Park", "Vespertine"]
    );
  });

  it("returns only the id of a track as JSON", () => {
    const music = parse();
    assert.equal(JSON.stringify([music.getTrackById("765a79be72e510ab")]), '["765a79be72e510ab"]');
  });
});

describe("createSearch", () => {
  const search = (names: string[], query: string) => createSearch(names, (name) => [name])(query);
  const artists = [
    "Red Hot Chili Peppers", "Metallica", "Björk", "Led Zeppelin", "The Beatles", "AC/DC", "Queensrÿche", "Queen", "!!!", "坂本龍一",
  ];

  it("overlooks case, accents, punctuation and the order of words", () => {
    assert.deepEqual(search(artists, "BJORK"), ["Björk"]);
    assert.deepEqual(search(artists, "zeppelin led"), ["Led Zeppelin"]);
    assert.deepEqual(search(artists, "acdc"), ["AC/DC"]);
    assert.deepEqual(search(artists, "!!!"), ["!!!"]);
    assert.deepEqual(search(artists, "坂本"), ["坂本龍一"]);
  });
  it("overlooks typos, also while a word is not finished", () => {
    assert.deepEqual(search(artists, "metalica"), ["Metallica"]);
    assert.deepEqual(search(artists, "metalic"), ["Metallica"]);
    assert.deepEqual(search(artists, "led zepelin"), ["Led Zeppelin"]);
    assert.deepEqual(search(artists, "beatels"), ["The Beatles"]);
    assert.deepEqual(search(artists, "chilli peppers"), ["Red Hot Chili Peppers"]);
  });
  it("allows typos only when nothing matches without", () => {
    assert.deepEqual(search(["Live", "Love"], "love"), ["Love"]);
    assert.deepEqual(search(["1984", "1985"], "1986"), []);
  });
  it("lists the best match first", () => {
    assert.deepEqual(
      search(["Glove", "Lovely", "All You Need Is Love", "Love Me Do", "Love"], "love"),
      ["Love", "Love Me Do", "All You Need Is Love", "Lovely", "Glove"]
    );
    assert.deepEqual(search(artists, "queen"), ["Queen", "Queensrÿche"]);
  });
  it("finds nothing for an empty query or another name", () => {
    assert.deepEqual(search(artists, "  "), []);
    assert.deepEqual(search(artists, "radiohead"), []);
  });
});

describe("trackIdFromV1", () => {
  // format 1 ids that scanner.py 2.5.2 wrote for the tracks of the fixture
  it("converts a format 1 id to the id scanner.py 3 gives the track", async () => {
    assert.equal(
      await trackIdFromV1("T3BldGhCbGFja3dhdGVyIFBhcmsxMkJsZWFrX2ZsYWM="),
      "765a79be72e510ab"
    );
  });
  it("converts ids of names with accents", async () => {
    assert.equal(
      await trackIdFromV1("QmrDtnJrVmVzcGVydGluZTExSGlkZGVuIFBsYWNlX21wMw=="),
      "b22e61ead8c40065"
    );
    assert.equal(
      await trackIdFromV1("TcO2dGxleSBDcsO8ZVNpbmdsZXMxMUxvb3NlIFRyYWNrX21wMw=="),
      "739f1b2b82b635d2"
    );
  });
  it("finds the track after converting", async () => {
    const music = parse();
    const id = "QW5hdGhlbWFKdWRnZW1lbnQxMURlZXBfbXAz";
    assert.equal(music.getTrackById(id), undefined);
    assert.equal((await music.findTrackById(id))?.title, "Deep");
  });
  it("returns undefined for a format 2 id or no id", async () => {
    assert.equal(await trackIdFromV1("765a79be72e510ab"), undefined);
    assert.equal(await trackIdFromV1(""), undefined);
    assert.equal(await trackIdFromV1("not base64!"), undefined);
  });
});

describe("artists and letters", () => {
  const letterOf = (name: string) =>
    some(parse(collection([{ by: [name] }])).artistsList()[0]).letter?.letter;

  it("lists a name that starts with an emoji", () => {
    assert.equal(letterOf("😀 Band"), "😀");
  });
  it("reads a name with half a surrogate pair", () => {
    assert.equal(parse(collection([{ by: ["\ud83d Band"] }])).totals.artists, 1);
  });
  it("groups by letter without accents, and digits and brackets under #", () => {
    assert.equal(letterOf("Émile"), "E");
    assert.equal(letterOf("Ørsted"), "O");
    assert.equal(letterOf("(hed) p.e."), "#");
    assert.equal(letterOf("10cc"), "#");
    assert.equal(letterOf('"Weird Al" Yankovic'), "W");
  });
  it("removes only one article", () => {
    const [artist] = parse(collection([{ by: ["The A Team"] }])).artistsList();
    assert.equal(artist?.sortName, "A TEAM");
    assert.equal(artist?.letter?.letter, "A");
    assert.equal(letterOf("The Beatles"), "B");
    assert.equal(letterOf("A Perfect Circle"), "P");
  });
});

describe("lookups", () => {
  it("finds tracks on albums by either artist of the same name", () => {
    const music = parse();
    assert.equal(music.getTrackByArtistAndName("Anathema", "Deep")?.id, "7c2634d5d2c34bab");
    assert.equal(music.getTrackByArtistAndName("anathema", "other song")?.id, "4d76a869b5f084d8");
    assert.equal(music.getTrackByArtistAndName("Anathema", "Other Song (Mono)"), undefined);
  });
  it("keeps the first match and treats a literal ~2 as part of the name", () => {
    const music = parse(
      collection([
        { by: ["Ann"], tracks: [song("a", { title: "X" })] },
        { by: ["The Ann"], tracks: [song("b", { title: "X" }), song("Y")] },
        { by: ["Ann~2"], tracks: [song("c", { title: "X" })] },
      ])
    );
    assert.equal(music.getTrackByArtistAndName("Ann", "X")?.id, "a");
    assert.equal(music.getTrackByArtistAndName("Ann", "Y")?.id, "Y");
    assert.equal(music.getArtistByName("Ann~2")?.name, "Ann~2");
    assert.equal(music.getTrackByArtistAndName("Ann~2", "X")?.id, "c");
  });
  it("finds nothing for names that every object has", () => {
    const music = parse();
    assert.equal(music.getTrackById("constructor"), undefined);
    assert.equal(music.albums["toString"], undefined);
  });
  it("returns the first of two of one name", () => {
    const music = parse(
      collection([
        { by: ["Ann"], title: "Demo", year: "2000", tracks: [song("a", { title: "X" }), song("b", { title: "X" })] },
        { by: ["Ann"], title: "Demo", year: "2001" },
      ])
    );
    const album = some(music.getAlbumByArtistAndName(some(music.getArtistByName("ann")), "demo"));
    assert.equal(album.year, "2000");
    assert.equal(music.getTrackByArtistAndName("Ann", "x")?.id, "a");
    assert.equal(music.getTrackByArtistAndName("Ann", "none"), undefined);
  });
});

describe("what comes next", () => {
  const demos = () =>
    parse(
      collection([
        { by: ["Ann"], title: "Demo", year: "2000" },
        { by: ["Ann"], title: "Mid", year: "2001" },
        { by: ["Bob", "Ann"], title: "Demo", year: "2002" },
        { by: ["Ann"], title: "End", year: "2003" },
      ])
    );

  it("does not skip albums when two have one name", () => {
    const music = demos();
    const [first, second] = some(music.artists["ANN"]).albums;
    assert.equal(music.getNextAlbum(some(first)), second);
  });
  it("finds the album from a copy, such as of a saved playlist", () => {
    const music = demos();
    const [first, second] = some(music.artists["ANN"]).albums;
    assert.equal(music.getNextAlbum(structuredClone(some(first))), second);
  });
  it("continues with the next artist, and after the last with the first", () => {
    const music = demos();
    const [ann, bob] = [some(music.artists["ANN"]), some(music.artists["BOB"])];
    assert.equal(music.getNextAlbum(some(ann.albums.at(-1))), bob.albums[0]);
  });
  it("passes every album once before it starts again, also those of several artists", () => {
    // Danny is only the second artist of an album, without an own one
    for (const music of [parse(), demos()]) {
      const start = some(music.sortedAlbums[0]);
      const passed = [start];
      let album = some(music.getNextAlbum(start));
      while (album !== start && passed.length <= music.totals.albums) {
        passed.push(album);
        album = some(music.getNextAlbum(album));
      }
      assert.equal(passed.length, music.totals.albums);
      assert.equal(new Set(passed).size, music.totals.albums);
    }
  });
});

describe("sorting", () => {
  it("has albums by year, those without one last", () => {
    const music = parse(
      collection([
        { by: ["Ann"], title: "None" },
        { by: ["Ann"], title: "New", year: "2020-01-02" },
        { by: ["Ann"], title: "Old", year: "1999" },
      ])
    );
    const names = some(music.artists["ANN"]).albums.map(({ name }) => name);
    assert.deepEqual(names, ["Old", "New", "None"]);
  });
  it("has the artists of a letter by sort name", () => {
    const music = parse(collection([{ by: ["The Beatles"] }, { by: ["Björk"] }, { by: ["Air"] }, { by: ["Beck"] }]));
    assert.deepEqual(
      music.sortedLetters.map(({ artists }) => artists.map(({ name }) => name)),
      [["Air"], ["The Beatles", "Beck", "Björk"]]
    );
  });
});

describe("albums", () => {
  it("sorts discs by number and adds up the playing time", () => {
    const tracks = Array.from({ length: 11 }, (_, i) => song(`t${i}`, { disc: i + 1 }));
    const [album] = parse(collection([{ by: ["Ann"], tracks: tracks.toReversed() }])).sortedAlbums;
    assert.deepEqual(
      album?.sortedDiscs.map(([track]) => track?.disc),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
    );
    assert.equal(album?.duration, 11000);
  });
  it("leaves skipped FLAC tracks out of the playing time", () => {
    const json = collection([
      { by: ["Ann"], tracks: [song("a", { type: "flac" }), song("b", { type: "mp3" })] },
    ]);
    assert.equal(parse(json).sortedAlbums[0]?.duration, 2000);
    assert.equal(parse(json, false).sortedAlbums[0]?.duration, 1000);
  });
});

describe("normalizeName", () => {
  it("overlooks case, accents and punctuation", () => {
    assert.equal(normalizeName("Beyoncé"), "beyonce");
    assert.equal(normalizeName("MØ"), "mo");
    assert.equal(normalizeName("Simon & Garfunkel"), "simon and garfunkel");
    assert.equal(normalizeName("Don’t  Stop!"), "dont stop");
  });
  it("keeps names of only punctuation apart", () => {
    assert.equal(normalizeName(" !!! "), "!!!");
    assert.notEqual(normalizeName("( )"), normalizeName("!!!"));
  });
  it("keeps Japanese names apart that differ by a mark", () => {
    assert.notEqual(normalizeName("がき"), normalizeName("かき"));
  });
});

describe("matchTrack", () => {
  const match = (titles: string[], title: string) =>
    parse(
      collection([
        { by: ["Ann"], tracks: titles.map((name) => song(name)) },
      ])
    ).matchTrack({ artist: "Ann", title })?.title;

  it("finds a guest on a compilation", () => {
    const track = parse().matchTrack({ artist: "ayreon", title: "day eleven - love" });
    assert.equal(track?.id, "803927f8ef815e9b");
  });
  it("overlooks accents", () => {
    const track = parse().matchTrack({ artist: "Bjork", title: "Hidden Place" });
    assert.equal(track?.id, "b22e61ead8c40065");
  });
  it("overlooks editions and guests, on either side", () => {
    assert.equal(match(["Song"], "Song (2011 Remastered)"), "Song");
    assert.equal(match(["Song [Deluxe Edition]"], "song"), "Song [Deluxe Edition]");
    assert.equal(match(["Song"], "Song - Remastered 2009"), "Song");
    assert.equal(match(["Song"], "Song (feat. Bob) [Mono]"), "Song");
    assert.equal(match(["Song"], "Song ft. Bob"), "Song");
  });
  it("never matches another recording with the studio track", () => {
    for (const suffix of [
      "(Live)",
      "- Live at Wembley",
      "(Live) [Remastered]",
      "(Live, 2011 Remaster)",
      "feat. Bob (Live)",
      "(Acoustic)",
      "(Remix)",
    ]) {
      assert.equal(match(["Song"], `Song ${suffix}`), undefined, suffix);
      assert.equal(match([`Song ${suffix}`], "Song"), undefined, suffix);
    }
  });
  it("prefers the same title over a looser match", () => {
    assert.equal(match(["Song (Mono)", "Song"], "Song"), "Song");
    assert.equal(match(["Song", "Song (Mono)"], "song (mono)"), "Song (Mono)");
  });
  it("prefers the album asked for, then one that is not a collection", () => {
    const music = parse(
      collection([
        { by: ["Various"], title: "Hits", compilation: true, tracks: [song("a", { title: "X", artists: ["Ann"], credit: "Ann" })] },
        { by: ["Ann"], title: "Own", tracks: [song("b", { title: "X" })] },
      ])
    );
    const query = { artist: "Ann", title: "X" };
    assert.equal(music.matchTrack(query)?.id, "b");
    assert.equal(music.matchTrack({ ...query, album: "hits" })?.id, "a");
    assert.equal(music.matchTrack({ ...query, album: "Unknown" })?.id, "b");
  });
  it("finds tracks of both artists of one name", () => {
    const music = parse();
    for (const { name, albums } of [music.artists["ANATHEMA"], music.artists["ANATHEMA~2"]].map(some)) {
      const track = some(albums[0]?.tracks[0]);
      assert.equal(music.matchTrack({ artist: name, title: track.title }), track);
    }
  });
  it("finds nothing for unknown or empty names", () => {
    assert.equal(parse().matchTrack({ artist: "Opeth", title: "Nothing" }), undefined);
    assert.equal(parse().matchTrack({ artist: "", title: "" }), undefined);
  });
});

describe("findTrackById", () => {
  it("finds nothing for what is not an id", async () => {
    const music = parse();
    for (const id of ["", "0000000000000000", undefined, null, 5]) {
      assert.equal(await music.findTrackById(id), undefined);
    }
  });
  it("finds a list in its order, without unknown ids", async () => {
    const ids = ["765a79be72e510ab", "nope", "QW5hdGhlbWFKdWRnZW1lbnQxMURlZXBfbXAz", "739f1b2b82b635d2"];
    const tracks = await parse().findTracksByIds(ids);
    assert.deepEqual(tracks.map(({ title }) => title), ["Bleak", "Deep", "Loose Track"]);
  });
});

describe("a new collection", () => {
  it("is not searched through the index of the old one", () => {
    const music = parse();
    assert.equal(music.searchTrack("Windowpane").length, 1);
    assert.ok(music.getTrackByArtistAndName("Opeth", "Bleak"));
    assert.ok(music.matchTrack({ artist: "Opeth", title: "Bleak" }));
    music.parseSourceJson(collection([{ by: ["Ann"], tracks: [song("New song")] }]));
    assert.deepEqual(music.searchTrack("Windowpane"), []);
    assert.equal(music.searchTrack("New song").length, 1);
    assert.equal(music.getTrackByArtistAndName("Opeth", "Bleak"), undefined);
    assert.equal(music.matchTrack({ artist: "Opeth", title: "Bleak" }), undefined);
  });
});
