export interface NormalizedServerImage {
  bytes: Buffer;
  contentType: "image/webp";
  extension: "webp";
  width: number;
  height: number;
  recompressed: boolean;
}
