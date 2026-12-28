import "server-only";

import type { NextRequest } from "next/server";
import {
  DEFAULT_MAX_OUTPUT_BYTES,
  resolveImagePreset,
  type ImagePresetKey,
  type ImagePresetOverrides,
} from "@/lib/images/presets";
import {
  detectImageSignature,
  isMatchingMimeAndExtension,
  isSafeImageFilename,
  SUPPORTED_IMAGE_MIME_TYPES,
} from "@/lib/images/validation";
import { ApiFault } from "@/server/security/api";
import { processServerImage } from "./processor";
import type { NormalizedServerImage } from "./types";

export type { NormalizedServerImage } from "./types";

export const STORAGE_CACHE_CONTROL_PUBLIC_IMMUTABLE = "31536000";
export const STORAGE_CACHE_CONTROL_PRIVATE = "no-store";

export function getStorageCacheControl(
  visibility: "public" | "private" = "public",
): string {
  return visibility === "public"
    ? STORAGE_CACHE_CONTROL_PUBLIC_IMMUTABLE
    : STORAGE_CACHE_CONTROL_PRIVATE;
}

/**
 * Reads a single multipart `file` upload while enforcing a strict streaming byte cap
 * BEFORE calling FormData() so oversized chunked/streamed bodies abort immediately.
 */
export async function readMultipartImageFile(
  request: NextRequest,
  options: { maxBytes?: number; fieldName?: string } = {},
): Promise<File> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_OUTPUT_BYTES;
  const fieldName = options.fieldName ?? "file";
  const maximumPayloadBytes = maxBytes + 64 * 1024;

  if (
    !/^multipart\/form-data;/i.test(request.headers.get("content-type") ?? "")
  ) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const chunks: Uint8Array[] = [];
  let length = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maximumPayloadBytes) {
        await reader.cancel();
        throw new ApiFault("FILE_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const form = await new Request(request.url, {
    method: "POST",
    headers: { "content-type": request.headers.get("content-type")! },
    body: Buffer.concat(chunks),
  })
    .formData()
    .catch(() => {
      throw new ApiFault("VALIDATION_ERROR");
    });

  if ([...form.keys()].length !== 1) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  const file = form.get(fieldName);
  if (!(file instanceof File)) {
    throw new ApiFault("VALIDATION_ERROR");
  }

  return file;
}

/**
 * Validates filename safety, byte bounds, MIME + magic-byte signature, full pixel
 * decode integrity, and decompression-bomb limits. Avoids unnecessary backend
 * re-compression when the uploaded WebP already satisfies preset bounds & hygiene.
 */
export async function validateAndNormalizeServerImage(
  file: File,
  presetKey: ImagePresetKey = "default",
  overrides?: ImagePresetOverrides,
): Promise<NormalizedServerImage> {
  const preset = resolveImagePreset(presetKey, overrides);

  if (!isSafeImageFilename(file.name)) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  if (file.size <= 0 || file.size > preset.maxOutputBytes) {
    throw new ApiFault("FILE_TOO_LARGE");
  }

  const mimeLower = file.type.toLowerCase();
  if (!(SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeLower)) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length === 0 || bytes.length > preset.maxOutputBytes) {
    throw new ApiFault("FILE_TOO_LARGE");
  }

  const signature = detectImageSignature(bytes);
  if (
    signature.isAnimated ||
    (signature.kind !== "jpeg" &&
      signature.kind !== "png" &&
      signature.kind !== "webp")
  ) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  if (!isMatchingMimeAndExtension(mimeLower, file.name, signature.kind)) {
    throw new ApiFault("UNSUPPORTED_MEDIA_TYPE");
  }

  return processServerImage(bytes, signature, preset);
}
