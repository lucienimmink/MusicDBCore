import Album from "./Album.ts";

export default class Year {
  public year: number = 0;
  public albums: Album[] = [];

  constructor(album: Album) {
    if (album.year) {
      this.year = this.sanitize(album.year);
    }
  }
  private sanitize = (year: string | number): number => {
    let yearInt = parseInt(String(year), 10);
    if (isNaN(yearInt)) {
      yearInt = 0;
    }
    return yearInt;
  };
}
