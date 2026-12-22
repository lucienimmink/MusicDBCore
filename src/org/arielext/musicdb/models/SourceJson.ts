/**
 * The collection file in format 2, as scanner.py 3 writes it
 * (`node-music.v2.json`). Fields without a value are left out, except an
 * album's `folder`, which is `""` for an album at the top of the library.
 */
export interface SourceCollection {
  version: 2;
  /** When the scan ran, in ms. */
  generated?: number;
  /** The artists, by key. Albums and tracks point to them by that key. */
  artists: Record<string, SourceArtist>;
  /** The albums, by key. */
  albums: Record<string, SourceAlbum>;
}

export interface SourceArtist {
  name: string;
  /** MusicBrainz artist ID. */
  mbid?: string;
}

export interface SourceAlbum {
  /** Left out for tracks without an album tag: one album per folder. */
  title?: string;
  year?: string;
  /** The album artist as displayed, such as "A & B". */
  credit?: string;
  /** Keys of the album artists, in `SourceCollection.artists`. */
  artists?: string[];
  compilation?: boolean;
  /** MusicBrainz release ID. */
  mbid?: string;
  albumgain?: number;
  /** The folder all its files share, with `/`; `""` at the top of the library. */
  folder: string;
  /** When the scanner first saw its newest folder, in ms. */
  modified?: number;
  /** Sorted by disc and number. */
  tracks: SourceTrack[];
}

export interface SourceTrack {
  id: string;
  disc?: number;
  number?: number;
  title?: string;
  /** The track artist as displayed; left out when it is the album's. */
  credit?: string;
  /** Keys of the track artists; left out when they are the album's. */
  artists?: string[];
  /** Path from the album's `folder`. */
  file: string;
  /** The part of the file the track is, in seconds: a cue sheet track. */
  start?: number;
  end?: number;
  /** Length in ms. */
  duration?: number;
  trackgain?: number;
  type?: string;
  samplerate?: number;
  bits_per_sample?: number;
  channels?: number;
  bitrate?: number;
  /** MusicBrainz release track ID. */
  mbid?: string;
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
