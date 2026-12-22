"""Writes a small tagged library for the MusicDBCore format 2 tests.

Usage: python3 make_library.py <scanner package dir> <target dir>
"""
import struct
import sys
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from mutagen.flac import FLAC  # noqa: E402
from mutagen.id3 import ID3, TALB, TDRC, TIT2, TPE1, TPE2, TPOS, TRCK, TXXX  # noqa: E402

root = Path(sys.argv[2])
FRAME = bytes([0xFF, 0xFB, 0x90, 0x64]) + bytes(413)


def flac(path, seconds, tags):
    path = root / path
    path.parent.mkdir(parents=True, exist_ok=True)
    rate = 44100
    info = struct.pack(">HH", 4096, 4096) + b"\x00\x00\x00" * 2
    info += ((rate << 44) | (1 << 41) | (15 << 36) | rate * seconds).to_bytes(8, "big") + b"\x00" * 16
    path.write_bytes(b"fLaC" + bytes([0x80, 0, 0, len(info)]) + info)
    song = FLAC(path)
    for key, value in tags.items():
        song[key] = value
    song.save()


def mp3(path, artist, album, title, number, disc=1, year="2012", albumartist=None, extra=None):
    path = root / path
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(FRAME * 200)
    tags = ID3()
    tags.add(TPE1(encoding=3, text=[artist]))
    if albumartist:
        tags.add(TPE2(encoding=3, text=[albumartist]))
    tags.add(TALB(encoding=3, text=[album]))
    tags.add(TIT2(encoding=3, text=[title]))
    tags.add(TRCK(encoding=3, text=[str(number)]))
    tags.add(TPOS(encoding=3, text=[str(disc)]))
    tags.add(TDRC(encoding=3, text=[year]))
    for desc, value in (extra or {}).items():
        tags.add(TXXX(encoding=3, desc=desc, text=[value]))
    tags.save(path)


# a collab album: two album artists with their IDs
for n, title in enumerate(["Feel Alive", "My Electricity"], 1):
    flac(f"Anneke/In Parallel/0{n} - {title}.flac", 200, {
        "artist": "Anneke van Giersbergen & Danny Cavanagh",
        "albumartist": "Anneke van Giersbergen & Danny Cavanagh",
        "artists": ["Anneke van Giersbergen", "Danny Cavanagh"],
        "albumartists": ["Anneke van Giersbergen", "Danny Cavanagh"],
        "musicbrainz_albumartistid": ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"],
        "musicbrainz_artistid": ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"],
        "album": "In Parallel", "title": title, "tracknumber": str(n), "discnumber": "1", "date": "2009",
        "musicbrainz_albumid": "33333333-3333-3333-3333-333333333333",
    })

# an album of one of them on her own
flac("Anneke/Drive/01 - Treat Me Like a Lady.flac", 180, {
    "artist": "Anneke van Giersbergen", "albumartist": "Anneke van Giersbergen",
    "musicbrainz_albumartistid": "11111111-1111-1111-1111-111111111111",
    "musicbrainz_artistid": "11111111-1111-1111-1111-111111111111",
    "album": "Drive", "title": "Treat Me Like a Lady", "tracknumber": "1", "discnumber": "1", "date": "2013",
})

# a various artists album without album artist tag
mp3("Compilations/Prog Hits/01.mp3", "Opeth", "Prog Hits", "Windowpane", 1, year="2003")
mp3("Compilations/Prog Hits/02.mp3", "Ayreon", "Prog Hits", "Day Eleven: Love", 2, year="2003")

# two discs in disc folders, by an artist with an accented name
mp3("Björk/Vespertine/CD1/01 - Hidden Place.mp3", "Björk", "Vespertine", "Hidden Place", 1, disc=1, year="2001")
mp3("Björk/Vespertine/CD2/01 - Pagan Poetry.mp3", "Björk", "Vespertine", "Pagan Poetry", 1, disc=2, year="2001")

# an album at the top of the library
mp3("Loose Track.mp3", "Mötley Crüe", "Singles", "Loose Track", 1, year="1989")

# a cue sheet splitting one FLAC file
flac("Opeth/Blackwater Park/Opeth - Blackwater Park.flac", 1500, {
    "artist": "Opeth", "album": "Blackwater Park", "date": "2001",
})
(root / "Opeth/Blackwater Park/Opeth - Blackwater Park.cue").write_text("\r\n".join([
    'PERFORMER "Opeth"',
    'TITLE "Blackwater Park"',
    "REM DATE 2001",
    'FILE "Opeth - Blackwater Park.flac" WAVE',
    "  TRACK 01 AUDIO",
    '    TITLE "The Leper Affinity"',
    "    INDEX 01 00:00:00",
    "  TRACK 02 AUDIO",
    '    TITLE "Bleak"',
    "    INDEX 01 10:23:00",
    "",
]), encoding="utf-8")

# two artists of one name, told apart by their MusicBrainz IDs
mp3("Anathema (UK)/Judgement/01 - Deep.mp3", "Anathema", "Judgement", "Deep", 1, year="1999",
    extra={"MusicBrainz Artist Id": "44444444-4444-4444-4444-444444444444",
           "MusicBrainz Album Artist Id": "44444444-4444-4444-4444-444444444444"})
mp3("Anathema (US)/Demo/01 - Other Song.mp3", "Anathema", "Demo", "Other Song", 1, year="1990",
    extra={"MusicBrainz Artist Id": "55555555-5555-5555-5555-555555555555",
           "MusicBrainz Album Artist Id": "55555555-5555-5555-5555-555555555555"})

# an album with FLAC and MP3 tracks
flac("Mixed/Both/01 - Lossless.flac", 100, {
    "artist": "Mixed Band", "album": "Both", "title": "Lossless", "tracknumber": "1", "discnumber": "1", "date": "2020",
})
mp3("Mixed/Both/02 - Lossy.mp3", "Mixed Band", "Both", "Lossy", 2, year="2020")
