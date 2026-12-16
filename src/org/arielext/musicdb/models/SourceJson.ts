/**
 * One row of a source collection: a track with its album and artist data.
 * Models read the fields they need from it; all fields are optional because
 * collections come from different scanners, and a scanner writes `null` for
 * a field it has no value for. Read a row through `normalizeSource` first.
 */
export interface SourceJson {
  id?: string;
  title?: string;
  album?: string;
  artist?: string | null;
  albumartist?: string | null;
  albumArtist?: string;
  /**
   * Every artist and album artist, as newer scanner.py rows give them next
   * to `artist` and `albumartist`. Older rows only have the single fields.
   */
  artists?: string[] | null;
  albumartists?: string[] | null;
  name?: string;
  sortName?: string;
  letter?: string;
  year?: string | number | null;
  disc?: number | null;
  number?: number | null;
  seconds?: number | null;
  duration?: number | null;
  type?: string;
  file?: string;
  url?: string;
  path?: string;
  modified?: number | null;
  trackgain?: number | null;
  albumgain?: number | null;
  samplerate?: number | null;
  bitrate?: number | null;
  channels?: number | null;
  bits_per_sample?: number | null;
  albummbid?: string | null;
  /**
   * The part of the file at `path` that is the track, in seconds, as a cue
   * sheet describes it. Without them the track is the whole file.
   */
  start?: number | null;
  end?: number | null;
  artistmbid?: string | null;
  /** The MusicBrainz ids of `artists` and `albumartists`, in newer rows. */
  artistmbids?: string[] | null;
  albumartistmbids?: string[] | null;
  bio?: string;
  /** Marks an artist created only to look up a stored artist. */
  dummy?: boolean;
}

const first = (list: string[] | null | undefined) =>
  list?.find((value) => !!value);

/**
 * A row as the models read it, from either scanner.py format: the single
 * artist fields come from the lists when a row has only those, and the
 * artist's MusicBrainz id from its album artist's or its first artist's
 * when `artistmbid` is empty. A row that has the single fields keeps them.
 */
export const normalizeSource = (json: SourceJson): SourceJson => {
  const artist = json.artist || json.artists?.filter(Boolean).join(", ");
  const albumartist =
    json.albumartist || json.albumartists?.filter(Boolean).join(", ");
  const artistmbid =
    json.artistmbid ||
    first(json.albumartistmbids) ||
    first(json.artistmbids);
  return {
    ...json,
    ...(artist ? { artist } : {}),
    ...(albumartist ? { albumartist } : {}),
    ...(artistmbid ? { artistmbid } : {}),
  };
};

/** A collection nested by letter, artist and album. */
export interface SourceTree {
  [letter: string]: SourceJson & {
    artists: {
      [artist: string]: SourceJson & {
        albums: {
          [album: string]: SourceJson & {
            tracks: { [track: string]: SourceJson };
          };
        };
      };
    };
  };
}

/** Reads a (dotted) sort key from a model as a comparable string. */
export const sortValue = (
  item: object,
  sortkey: string,
  uppercase: boolean
): string => {
  const value = sortkey
    .split(".")
    .reduce<unknown>(
      (current, key) =>
        (current as Record<string, unknown> | null | undefined)?.[key],
      item
    );
  if (uppercase && !sortkey.includes(".") && typeof value === "string") {
    return value.toUpperCase();
  }
  return String(value);
};
