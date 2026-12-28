import "server-only";

import sharp, { type Metadata } from "sharp";
import {
  MAX_IMAGE_DIMENSION_HARD_CAP,
  MAX_IMAGE_PIXELS,
  type ImageOptimizationPreset,
} from "@/lib/images/presets";
import type {
  ImageSignatureInspection,
  SupportedImageFormat,
} from "@/lib/images/validation";
import { ApiFault } from "@/server/security/api";
import type { NormalizedServerImage } from "./types";

export async function processServerImage(
  bytes: Buffer,
  signature: ImageSignatureInspection,
  preset: ImageOptimizationPreset,
): Promise<NormalizedServerImage> {
  let metadata: Metadata;
  try {
    metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_IMAGE_PIXELS,
    }).metadata();
  } catch {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  const format = metadata.format as SupportedImageFormat | undefined;
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  if (
    !format ||
    format !== signature.kind ||
    (metadata.pages !== undefined && metadata.pages > 1) ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_IMAGE_DIMENSION_HARD_CAP ||
    height > MAX_IMAGE_DIMENSION_HARD_CAP ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  // Decode pixel data completely to reject truncated/corrupted images with valid headers.
  try {
    await sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_IMAGE_PIXELS,
    }).stats();
  } catch {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  const longestEdge = Math.max(width, height);
  const hasMetadataToStrip =
    Boolean(metadata.exif) || signature.hasExifChunk;

  // Preserve frontend-optimized WebP bytes directly without redundant backend re-compression.
  if (
    format === "webp" &&
    longestEdge <= preset.maxDimension &&
    !hasMetadataToStrip &&
    bytes.length <= preset.maxOutputBytes
  ) {
    return {
      bytes,
      contentType: "image/webp",
      extension: "webp",
      width,
      height,
      recompressed: false,
    };
  }

  try {
    const quality = Math.max(
      50,
      Math.min(95, Math.round(preset.initialQuality * 100)),
    );
    const { data, info } = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: MAX_IMAGE_PIXELS,
    })
      .rotate()
      .resize({
        width: preset.maxDimension,
        height: preset.maxDimension,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });

    if (data.length === 0 || data.length > preset.maxOutputBytes) {
      throw new Error("Normalized image exceeds max output bounds");
    }

    return {
      bytes: data,
      contentType: "image/webp",
      extension: "webp",
      width: info.width,
      height: info.height,
      recompressed: true,
    };
  } catch {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }
}
