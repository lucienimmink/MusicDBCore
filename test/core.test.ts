import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  musicdbcore,
  trackIdFromV1,
  type SourceCollection,
} from "../src/org/arielext/musicdb/core.ts";

/**
 * A collection that scanner.py 3.0.1 wrote for a small tagged library,
 * with fixed times: see test/fixtures/README.md.
 */
const fixture = (): SourceCollection =>
  JSON.parse(
    readFileSync(new URL("./fixtures/node-music.v2.json", import.meta.url), "utf8")
  );

const parse = (json = fixture(), isFlacSupported = true) => {
  const music = new musicdbcore();
  music.parseSourceJson(json, isFlacSupported);
  return music;
};

describe("parseSourceJson", () => {
  it("rejects a format 1 collection", () => {
    const music = new musicdbcore();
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
    assert.equal(Object.keys(music.artistsByKey).length, 10);
    assert.ok(music.isCoreParsed);
  });

  it("lists a collab album under both artists, with one entry in albums", () => {
    const music = parse();
    const anneke = music.getArtistByName("Anneke van Giersbergen")!;
    const danny = music.getArtistByName("Danny Cavanagh")!;
    const album = music.albumsByKey["054e5f395cd9ddd9"];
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
    const track = album.tracks[0];
    assert.equal(track.credit, album.credit);
    assert.deepEqual(track.artists, [anneke, danny]);
    assert.equal(track.artist, anneke);
  });

  it("marks a various artists album as a collection with track credits", () => {
    const music = parse();
    const album = music.albums["VARIOUS%20ARTISTS|PROG%20HITS"];
    assert.equal(album.compilation, true);
    assert.equal(album.isCollection, true);
    assert.equal(album.credit, "Various Artists");
    assert.deepEqual(album.tracks.map((t) => t.credit), ["Opeth", "Ayreon"]);
    assert.deepEqual(album.tracks.map((t) => t.artists[0].name), ["Opeth", "Ayreon"]);
    assert.equal(album.tracks[0].artist?.name, "Various Artists");
    // an artist only on others' albums has no page
    assert.equal(music.getArtistByName("Ayreon"), undefined);
    assert.equal(music.artistsByKey["1008eaebb264d6cf"].name, "Ayreon");
  });

  it("marks an album with a track of other artists as a collection", () => {
    const json = fixture();
    json.albums["056e5f395cd9ddd9"] = {
      ...json.albums["56ace40142d6fe05"],
      title: "Guest",
      tracks: [
        {
          ...json.albums["56ace40142d6fe05"].tracks[0],
          id: "0000000000000001",
          credit: "Anneke van Giersbergen feat. Danny Cavanagh",
          artists: ["b1e140da86726840", "b928676e4ed70131"],
        },
      ],
    };
    const album = parse(json).albumsByKey["056e5f395cd9ddd9"];
    assert.equal(album.compilation, false);
    assert.equal(album.isCollection, true);
  });

  it("keeps the bare file of an album at the top of the library", () => {
    const music = parse();
    const track = music.getTrackById("739f1b2b82b635d2");
    assert.equal(track.album?.folder, "");
    assert.equal(track.source?.url, "Loose Track.mp3");
  });

  it("keeps the disc folders in the paths of a two disc album", () => {
    const music = parse();
    const album = music.getAlbumByArtistAndName(music.getArtistByName("Björk")!, "Vespertine");
    assert.equal(album.folder, "Björk/Vespertine");
    assert.deepEqual(Object.keys(album.discs), ["disc-1", "disc-2"]);
    assert.deepEqual(album.tracks.map((t) => [t.disc, t.number]), [[1, 1], [2, 1]]);
    assert.deepEqual(album.tracks.map((t) => t.source?.url), [
      "Björk/Vespertine/CD1/01 - Hidden Place.mp3",
      "Björk/Vespertine/CD2/01 - Pagan Poetry.mp3",
    ]);
    assert.equal(album.artist?.letter?.letter, "B");
    assert.equal(album.url(), "/letter/B/artist/BJ%C3%96RK/album/VESPERTINE");
  });

  it("reads the segment of a cue track", () => {
    const music = parse();
    const [leper, bleak] = music.albums["OPETH|BLACKWATER%20PARK"].tracks;
    assert.deepEqual(leper.segment, { start: 0, end: 623 });
    assert.deepEqual(bleak.segment, { start: 623, end: 1500 });
    assert.equal(bleak.source?.url, leper.source?.url);
    assert.equal(bleak.source?.url, "Opeth/Blackwater Park/Opeth - Blackwater Park.flac");
    assert.equal(bleak.duration, 877000);
    assert.equal(music.getTrackById("739f1b2b82b635d2").segment, undefined);
  });

  it("gives two artists of one name a page each", () => {
    const music = parse();
    const first = music.artists["ANATHEMA"];
    const second = music.artists["ANATHEMA~2"];
    assert.ok(first && second && first !== second);
    assert.deepEqual(
      [first.mbid, second.mbid].sort(),
      ["44444444-4444-4444-4444-444444444444", "55555555-5555-5555-5555-555555555555"]
    );
    assert.equal(first.albums.length, 1);
    assert.equal(second.albums.length, 1);
    assert.equal(music.albums[`ANATHEMA~2|${second.albums[0].escapedName}`], second.albums[0]);
    assert.equal(second.url(), "/letter/A/artist/ANATHEMA~2/");
    assert.equal(music.letters["A"].artists.filter((a) => a.name === "Anathema").length, 2);
  });

  it("gives the second album of one name by one artist a suffix", () => {
    const json = fixture();
    json.albums["ffffffffffffffff"] = {
      ...json.albums["56ace40142d6fe05"],
      folder: "Anneke/Drive (live)",
      tracks: [{ ...json.albums["56ace40142d6fe05"].tracks[0], id: "0000000000000002" }],
    };
    const music = parse(json);
    assert.equal(music.albums["ANNEKE%20VAN%20GIERSBERGEN|DRIVE"].key, "56ace40142d6fe05");
    assert.equal(music.albums["ANNEKE%20VAN%20GIERSBERGEN|DRIVE~2"].key, "ffffffffffffffff");
  });

  it("names an album without title after its folder", () => {
    const json = fixture();
    delete json.albums["dd7cf0fa01f27fa5"].title;
    const album = parse(json).albumsByKey["dd7cf0fa01f27fa5"];
    assert.equal(album.name, "Judgement");
  });

  it("leaves out FLAC tracks and FLAC albums without FLAC support", () => {
    const music = parse(fixture(), false);
    assert.equal(music.albumsByKey["054e5f395cd9ddd9"], undefined);
    assert.equal(music.albumsByKey["12a4558a9aa5ea03"], undefined);
    assert.equal(music.getArtistByName("Anneke van Giersbergen"), undefined);
    assert.equal(music.getArtistByName("Opeth"), undefined);
    const mixed = music.albumsByKey["f62b2707ea727062"];
    assert.deepEqual(mixed.tracks.map((t) => t.title), ["Lossy"]);
    assert.equal(mixed.type, "mp3");
    assert.equal(music.totals.tracks, 8);
    assert.equal(parse().albumsByKey["f62b2707ea727062"].type, "mixed");
  });

  it("groups albums by year", () => {
    const music = parse();
    assert.deepEqual(
      music.years["2001"].albums.map((a) => a.name).sort(),
      ["Blackwater Park", "Vespertine"]
    );
  });

  it("returns only the id of a track as JSON", () => {
    const music = parse();
    assert.equal(JSON.stringify([music.getTrackById("765a79be72e510ab")]), '["765a79be72e510ab"]');
  });
});

describe("searchTrackByArtistAndTrack", () => {
  it("matches the track's credit", async () => {
    const found = await parse().searchTrackByArtistAndTrack("Ayreon", "Day Eleven: Love");
    assert.equal(found[0]?.id, "803927f8ef815e9b");
  });
  it("matches the album's credit", async () => {
    const found = await parse().searchTrackByArtistAndTrack("Various Artists", "Windowpane");
    assert.equal(found[0]?.id, "aefc9c61152226a1");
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
    assert.equal(music.getTrackById(id).id, "");
    assert.equal(music.getTrackById((await trackIdFromV1(id))!).title, "Deep");
  });
  it("returns undefined for a format 2 id or no id", async () => {
    assert.equal(await trackIdFromV1("765a79be72e510ab"), undefined);
    assert.equal(await trackIdFromV1(""), undefined);
    assert.equal(await trackIdFromV1("not base64!"), undefined);
  });
});
