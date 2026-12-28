import "server-only";

import { env } from "cloudflare:workers";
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

export type CloudflareImageInfo =
  | { format: "image/svg+xml" }
  | { format: string; fileSize: number; width: number; height: number };

export interface CloudflareImageTransformer {
  transform(options: {
    width?: number;
    height?: number;
    fit?: "scale-down" | "contain" | "pad" | "squeeze" | "cover" | "crop";
  }): CloudflareImageTransformer;
  output(options: {
    format: "image/webp" | "image/jpeg" | "image/png" | "image/avif" | "image/gif";
    quality?: number;
    anim?: boolean;
  }): Promise<{ response(): Response }>;
}

export interface CloudflareImagesBinding {
  info(stream: ReadableStream<Uint8Array>): Promise<CloudflareImageInfo>;
  input(stream: ReadableStream<Uint8Array>): CloudflareImageTransformer;
}

function bytesToStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

function mapCloudflareFormat(format: string): SupportedImageFormat | undefined {
  switch (format.toLowerCase()) {
    case "image/jpeg":
    case "jpeg":
    case "jpg":
      return "jpeg";
    case "image/png":
    case "png":
      return "png";
    case "image/webp":
    case "webp":
      return "webp";
    default:
      return undefined;
  }
}

export async function processServerImageWithBinding(
  images: CloudflareImagesBinding,
  bytes: Buffer,
  signature: ImageSignatureInspection,
  preset: ImageOptimizationPreset,
): Promise<NormalizedServerImage> {
  let info: CloudflareImageInfo;
  try {
    info = await images.info(bytesToStream(bytes));
  } catch {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  if (!("width" in info) || !("height" in info)) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  const format = mapCloudflareFormat(info.format);
  const width = info.width ?? 0;
  const height = info.height ?? 0;

  if (
    !format ||
    format !== signature.kind ||
    width <= 0 ||
    height <= 0 ||
    width > MAX_IMAGE_DIMENSION_HARD_CAP ||
    height > MAX_IMAGE_DIMENSION_HARD_CAP ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  const longestEdge = Math.max(width, height);

  // Preserve frontend-optimized WebP bytes directly without redundant backend re-compression.
  if (
    format === "webp" &&
    longestEdge <= preset.maxDimension &&
    !signature.hasExifChunk &&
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
    const transformed = await images
      .input(bytesToStream(bytes))
      .transform({
        width: preset.maxDimension,
        height: preset.maxDimension,
        fit: "scale-down",
      })
      .output({
        format: "image/webp",
        quality,
        anim: false,
      });

    const outBytes = Buffer.from(await transformed.response().arrayBuffer());
    if (outBytes.length === 0 || outBytes.length > preset.maxOutputBytes) {
      throw new Error("Normalized image exceeds max output bounds");
    }

    const outInfo = await images.info(bytesToStream(outBytes)).catch(() => null);
    const outWidth = outInfo && "width" in outInfo ? outInfo.width : width;
    const outHeight = outInfo && "height" in outInfo ? outInfo.height : height;

    return {
      bytes: outBytes,
      contentType: "image/webp",
      extension: "webp",
      width: outWidth,
      height: outHeight,
      recompressed: true,
    };
  } catch {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }
}

export async function processServerImage(
  bytes: Buffer,
  signature: ImageSignatureInspection,
  preset: ImageOptimizationPreset,
): Promise<NormalizedServerImage> {
  const images = env.IMAGES as CloudflareImagesBinding | undefined;
  if (!images || typeof images.info !== "function" || typeof images.input !== "function") {
    throw new ApiFault("UPLOAD_FAILED");
  }
  return processServerImageWithBinding(images, bytes, signature, preset);
}
