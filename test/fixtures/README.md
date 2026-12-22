# Test fixtures

`node-music.v2.json` is what scanner.py 3.0.1 wrote for the library that
`make_library.py` makes, with `generated` and each album's `modified` set to
fixed times. The library has tags only, no audio:

| Folder | Covers |
| --- | --- |
| `Anneke/In Parallel` | A collab album: two album artists with MusicBrainz IDs |
| `Anneke/Drive` | An album of one of them |
| `Compilations/Prog Hits` | Various artists, without album artist tag |
| `Björk/Vespertine/CD1`, `CD2` | Two discs in disc folders, an accented name |
| (top) `Loose Track.mp3` | An album at the top of the library (`folder` is `""`) |
| `Opeth/Blackwater Park` | A cue sheet splitting one FLAC file |
| `Anathema (UK)`, `Anathema (US)` | Two artists of one name with different IDs |
| `Mixed/Both` | An album with FLAC and MP3 tracks |

The format 1 IDs in `core.test.ts` are what scanner.py 2.5.2 wrote for the
same library.

To make it again (both scanners are on npm as `scanner.py`):

```sh
npm pack scanner.py@3.0.1 && tar xzf scanner.py-3.0.1.tgz
python3 make_library.py "$PWD/package" lib
mkdir out && cd out && python3 ../package/scanner.py ../lib --destpath . --no-lookup
```

The track and album keys do not depend on the time of the scan, so the tests
keep working with a new scan; only `generated` and `modified` change.
