import Fuse, { type Expression, type FuseOptionKey } from "fuse.js";

export interface SearchOptions<T> {
  query: string | Expression;
  keys: FuseOptionKey<T>[];
  list: readonly T[];
  fuziness?: number;
}

export default class Search {
  public doSearch = <T>({
    query,
    keys,
    list,
    fuziness = 0.25,
  }: SearchOptions<T>): T[] => {
    const fuse = new Fuse(list, {
      keys,
      threshold: fuziness,
      shouldSort: true,
    });
    return fuse.search(query).map(({ item }) => item);
  };
}
