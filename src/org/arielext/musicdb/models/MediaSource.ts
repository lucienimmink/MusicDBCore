export default class MediaSource {
  /**
   * The track's path in the library: `folder/file`, or `file` for an album
   * at the top of the library. The server's `POST /api/media` and the player
   * expect this path.
   */
  public url: string;

  constructor(file: string = "", folder: string = "") {
    this.url = folder ? `${folder}/${file}` : file;
  }
}
