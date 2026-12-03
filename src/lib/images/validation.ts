export type SupportedImageFormat = "jpeg" | "png" | "webp";
export type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";

export const SUPPORTED_IMAGE_MIME_TYPES: readonly SupportedImageMime[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export const IMAGE_UI_MESSAGES = Object.freeze({
  PROCESSING: "Đang xử lý ảnh...",
  UPLOADING: "Đang tải ảnh lên...",
  SUCCESS: "Tải ảnh thành công.",
  UPLOAD_FAILED: "Không thể tải ảnh lên. Vui lòng thử lại.",
  UNSUPPORTED_FORMAT: "Định dạng ảnh không được hỗ trợ.",
  ANIMATED_NOT_SUPPORTED: "Chưa hỗ trợ ảnh động. Vui lòng chọn ảnh tĩnh JPG, PNG hoặc WebP.",
  FILE_TOO_LARGE: "Ảnh vượt quá dung lượng cho phép.",
  PROCESSING_FAILED: "Không thể xử lý ảnh. Vui lòng chọn ảnh khác.",
});

export interface ImageSignatureInspection {
  kind: SupportedImageFormat | "gif" | "svg" | "unknown";
  isAnimated: boolean;
  hasExifChunk: boolean;
}

function asciiAt(bytes: Uint8Array, start: number, end: number): string {
  if (bytes.length < end) return "";
  let out = "";
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
      0)
  );
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
      0)
  );
}

function inspectWebpChunks(bytes: Uint8Array): { isAnimated: boolean; hasExifChunk: boolean } {
  let isAnimated = false;
  let hasExifChunk = false;
  let offset = 12;
  let chunkCount = 0;

  while (offset + 8 <= bytes.length && chunkCount < 256) {
    chunkCount += 1;
    const tag = asciiAt(bytes, offset, offset + 4);
    const payloadSize = readUint32LE(bytes, offset + 4);
    const payloadStart = offset + 8;

    if (tag === "VP8X" && payloadSize >= 1 && payloadStart < bytes.length) {
      const flags = bytes[payloadStart]!;
      // WebP VP8X flags: bit 1 (0x02) = Animation, bit 3 (0x08) = EXIF metadata.
      if ((flags & 0x02) !== 0) isAnimated = true;
      if ((flags & 0x08) !== 0) hasExifChunk = true;
    } else if (tag === "ANIM" || tag === "ANMF") {
      isAnimated = true;
    } else if (tag === "EXIF") {
      hasExifChunk = true;
    }

    // RIFF chunks are padded to an even byte boundary.
    const paddedSize = payloadSize + (payloadSize % 2);
    const nextOffset = payloadStart + paddedSize;
    if (nextOffset <= offset || nextOffset > bytes.length) break;
    offset = nextOffset;
  }

  return { isAnimated, hasExifChunk };
}

function inspectPngChunks(bytes: Uint8Array): { isAnimated: boolean; hasExifChunk: boolean } {
  let isAnimated = false;
  let hasExifChunk = false;
  let offset = 8;
  let chunkCount = 0;

  while (offset + 12 <= bytes.length && chunkCount < 512) {
    chunkCount += 1;
    const length = readUint32BE(bytes, offset);
    const tag = asciiAt(bytes, offset + 4, offset + 8);
    if (tag === "acTL") {
      isAnimated = true;
    } else if (tag === "eXIf") {
      hasExifChunk = true;
    } else if (tag === "IEND" || tag === "IDAT") {
      // acTL always precedes IDAT per APNG specification; stop early on IDAT to avoid scanning megabytes.
      if (tag === "IEND") break;
    }
    const nextOffset = offset + 12 + length;
    if (nextOffset <= offset || nextOffset > bytes.length) break;
    offset = nextOffset;
  }

  return { isAnimated, hasExifChunk };
}

function inspectJpegExif(bytes: Uint8Array): boolean {
  // Scan JPEG APP1 markers for Exif header before SOS (FF DA).
  let offset = 2;
  let segmentCount = 0;
  while (offset + 4 <= bytes.length && segmentCount < 128) {
    segmentCount += 1;
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1]!;
    if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }
    const segmentLength = ((bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0;
    if (segmentLength < 2) break;
    if (marker === 0xe1 && offset + 10 <= bytes.length) {
      const header = asciiAt(bytes, offset + 4, offset + 8);
      if (header === "Exif") return true;
    }
    const next = offset + 2 + segmentLength;
    if (next <= offset || next > bytes.length) break;
    offset = next;
  }
  return false;
}

/**
 * Inspects raw file bytes via magic numbers and container chunks without trusting
 * client-supplied file.type or file extensions.
 */
export function detectImageSignature(bytes: Uint8Array): ImageSignatureInspection {
  if (bytes.length < 12) {
    return { kind: "unknown", isAnimated: false, hasExifChunk: false };
  }

  // GIF87a / GIF89a
  const head6 = asciiAt(bytes, 0, 6);
  if (head6 === "GIF87a" || head6 === "GIF89a") {
    return { kind: "gif", isAnimated: true, hasExifChunk: false };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return {
      kind: "jpeg",
      isAnimated: false,
      hasExifChunk: inspectJpegExif(bytes),
    };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (pngMagic.every((b, idx) => bytes[idx] === b)) {
    const pngInfo = inspectPngChunks(bytes);
    return { kind: "png", ...pngInfo };
  }

  // WebP: "RIFF" <4 bytes> "WEBP"
  if (asciiAt(bytes, 0, 4) === "RIFF" && asciiAt(bytes, 8, 12) === "WEBP") {
    const webpInfo = inspectWebpChunks(bytes);
    return { kind: "webp", ...webpInfo };
  }

  // Reject disguised text/SVG scripts explicitly.
  const textHead = asciiAt(bytes, 0, Math.min(256, bytes.length)).trimStart().toLowerCase();
  if (textHead.startsWith("<svg") || textHead.startsWith("<?xml")) {
    return { kind: "svg", isAnimated: false, hasExifChunk: false };
  }

  return { kind: "unknown", isAnimated: false, hasExifChunk: false };
}

export function isSafeImageFilename(filename: string): boolean {
  if (!filename || filename.length > 255) return false;
  if (filename === "." || filename === ".." || filename.includes("..")) return false;
  if (/[\\/\x00-\x1f\x7f]/.test(filename)) return false;
  return true;
}

export function isMatchingMimeAndExtension(
  mimeType: string,
  filename: string,
  detectedFormat: SupportedImageFormat,
): boolean {
  const normalizedMime = mimeType.toLowerCase();
  const expectedMime: SupportedImageMime =
    detectedFormat === "jpeg"
      ? "image/jpeg"
      : detectedFormat === "png"
        ? "image/png"
        : "image/webp";

  if (normalizedMime !== expectedMime) return false;

  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx <= 0) return false;
  const ext = filename.slice(dotIdx + 1).toLowerCase();
  const allowedExts =
    detectedFormat === "jpeg" ? ["jpg", "jpeg"] : [detectedFormat];
  return allowedExts.includes(ext);
}

export function toWebpFilename(originalName: string, fallback = "image"): string {
  const clean = isSafeImageFilename(originalName) ? originalName : fallback;
  const stem = clean.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return `${stem || fallback}.webp`;
}

export function formatFileSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
