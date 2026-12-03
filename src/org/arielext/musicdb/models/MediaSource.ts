import type { SourceJson } from "./SourceJson.ts";

export default class MediaSource {
  public url: string;

  constructor(json: SourceJson) {
    this.url = json.file || json.url || json.path || json.id || "";
  }
}
