import type Artist from "./models/Artist.ts";
import type Track from "./models/Track.ts";
import { artistSortName, normalizeName, withoutExtras } from "./names.ts";

export interface TrackQuery {
  artist: string;
  title: string;
  /** Picks between several matches; it never rules one out. */
  album?: string;
}

const artistKey = (name: string) => normalizeName(artistSortName(name));
const titleKey = (title: string) => normalizeName(withoutExtras(title));
const keyOf = (artist: string, title: string) => `${artist}\n${title}`;

/** `make`, which remembers its answers: many tracks share a name. */
const remember = (make: (text: string) => string) => {
  const known = new Map<string, string>();
  return (text: string): string => {
    let made = known.get(text);
    if (made === undefined) {
      made = make(text);
      known.set(text, made);
    }
    return made;
  };
};

/** Every name a track can be asked for by: of its own and its album's artists. */
const artistNames = ({ artists, credit, album }: Track): Set<string> => {
  const names = (list: Artist[]) => list.map(({ name }) => name);
  return new Set(
    [...names(artists), credit, ...names(album.artists), album.credit].filter(
      Boolean
    )
  );
};

const pick = (tracks: Track[], album: string | undefined) => {
  const wanted = album && titleKey(album);
  return (
    (wanted && tracks.find((track) => titleKey(track.album.name) === wanted)) ||
    tracks.find((track) => !track.album.isCollection) ||
    tracks[0]
  );
};

/** Finds tracks by the names that other services and playlists give them. */
export default class TrackMatcher {
  /** Tracks by artist and title, compared as loosely as a match can be. */
  private readonly index = new Map<string, Track[]>();

  constructor(tracks: Iterable<Track>) {
    const artistKeyOf = remember(artistKey);
    const titleKeyOf = remember(titleKey);
    for (const track of tracks) {
      const title = titleKeyOf(track.title);
      const keys = new Set(Array.from(artistNames(track), artistKeyOf));
      for (const artist of keys) {
        const key = keyOf(artist, title);
        const tracksOfKey = this.index.get(key);
        if (tracksOfKey) tracksOfKey.push(track);
        else this.index.set(key, [track]);
      }
    }
  }

  /** The best match: the same names first, then without accents, then without extras. */
  public match({ artist, title, album }: TrackQuery): Track | undefined {
    const candidates =
      this.index.get(keyOf(artistKey(artist), titleKey(title))) ?? [];
    const sortName = artistSortName(artist);
    const lowerTitle = title.trim().toLowerCase();
    const normalizedTitle = normalizeName(title);
    const exact = candidates.filter(
      (track) =>
        track.title.trim().toLowerCase() === lowerTitle &&
        [...artistNames(track)].some((name) => artistSortName(name) === sortName)
    );
    if (exact.length) return pick(exact, album);
    const normalized = candidates.filter(
      (track) => normalizeName(track.title) === normalizedTitle
    );
    return pick(normalized.length ? normalized : candidates, album);
  }
}
