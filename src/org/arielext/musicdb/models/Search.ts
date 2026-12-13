import type { Expression, FuseOptionKey } from "fuse.js";

export interface SearchOptions<T> {
  query: string | Expression;
  keys: FuseOptionKey<T>[];
  list: readonly T[];
  fuziness?: number;
}

export default class Search {
  /** Fuse.js loads on the first search, so the collection does not wait for it. */
  public doSearch = async <T>({
    query,
    keys,
    list,
    fuziness = 0.25,
  }: SearchOptions<T>): Promise<T[]> => {
    const { default: Fuse } = await import("fuse.js");
    const fuse = new Fuse(list, {
      keys,
      threshold: fuziness,
      shouldSort: true,
    });
    return fuse.search(query).map(({ item }) => item);
  };
}
