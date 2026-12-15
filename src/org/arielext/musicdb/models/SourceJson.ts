/**
 * One row of a source collection: a track with its album and artist data.
 * Models read the fields they need from it; all fields are optional because
 * collections come from different scanners.
 */
export interface SourceJson {
  id?: string;
  title?: string;
  album?: string;
  artist?: string;
  albumartist?: string;
  albumArtist?: string;
  name?: string;
  sortName?: string;
  letter?: string;
  year?: string | number;
  disc?: number;
  number?: number;
  seconds?: number;
  duration?: number;
  type?: string;
  file?: string;
  url?: string;
  path?: string;
  modified?: number;
  trackgain?: number;
  albumgain?: number;
  samplerate?: number;
  bitrate?: number;
  channels?: number;
  bits_per_sample?: number;
  albummbid?: string;
  /**
   * The part of the file at `path` that is the track, in seconds, as a cue
   * sheet describes it. Without them the track is the whole file.
   */
  start?: number;
  end?: number;
  artistmbid?: string;
  bio?: string;
  /** Marks an artist created only to look up a stored artist. */
  dummy?: boolean;
}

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
