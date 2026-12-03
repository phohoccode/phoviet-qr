"use client";

import {
  MAX_IMAGE_DIMENSION_HARD_CAP,
  MAX_IMAGE_PIXELS,
  resolveImagePreset,
  type ImageOptimizationPreset,
  type ImagePresetKey,
  type ImagePresetOverrides,
} from "@/lib/images/presets";
import {
  detectImageSignature,
  IMAGE_UI_MESSAGES,
  isMatchingMimeAndExtension,
  isSafeImageFilename,
  SUPPORTED_IMAGE_MIME_TYPES,
  toWebpFilename,
} from "@/lib/images/validation";

export type ImageOptimizationErrorCode =
  | "ABORTED"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "PROCESSING_FAILED";

export class ImageOptimizationError extends Error {
  constructor(
    public readonly code: ImageOptimizationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ImageOptimizationError";
  }
}

export interface OptimizeImageOptions {
  preset?: ImagePresetKey;
  overrides?: ImagePresetOverrides;
  useWebWorker?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
}

export interface OptimizedImageResult {
  file: File;
  preset: ImageOptimizationPreset;
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  wasRecompressed: boolean;
  outputFormat: "webp";
}

function assertNotAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new ImageOptimizationError("ABORTED", "Đã hủy xử lý ảnh.");
  }
}

async function readImageDimensions(
  file: File,
  signal?: AbortSignal,
): Promise<{ width: number; height: number }> {
  assertNotAborted(signal);

  if (typeof createImageBitmap === "function") {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      return { width: bitmap.width, height: bitmap.height };
    } catch {
      // Fallback to HTMLImageElement below if createImageBitmap rejects container quirk.
    } finally {
      bitmap?.close();
    }
  }

  if (typeof Image === "undefined" || typeof URL === "undefined") {
    throw new ImageOptimizationError(
      "PROCESSING_FAILED",
      IMAGE_UI_MESSAGES.PROCESSING_FAILED,
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<{ width: number; height: number }>((resolve, reject) => {
      const img = new Image();
      const onAbort = () => {
        img.src = "";
        reject(new ImageOptimizationError("ABORTED", "Đã hủy xử lý ảnh."));
      };
      if (signal) {
        signal.addEventListener("abort", onAbort, { once: true });
      }
      img.onload = () => {
        signal?.removeEventListener("abort", onAbort);
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => {
        signal?.removeEventListener("abort", onAbort);
        reject(
          new ImageOptimizationError(
            "UNSUPPORTED_MEDIA_TYPE",
            IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT,
          ),
        );
      };
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

let compressorLoaderPromise: Promise<
  (typeof import("browser-image-compression"))["default"]
> | null = null;

function loadImageCompressor() {
  if (!compressorLoaderPromise) {
    compressorLoaderPromise = import("browser-image-compression").then(
      (mod) => mod.default,
    );
  }
  return compressorLoaderPromise;
}

function getWorkerLibUrl(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return `${window.location.origin}/vendor/browser-image-compression.js`;
}

/**
 * Validates, resizes, strips EXIF/GPS metadata, and converts static JPG/PNG/WebP
 * images directly to WebP on the client before any upload request is sent.
 */
export async function optimizeImage(
  file: File,
  options: OptimizeImageOptions = {},
): Promise<OptimizedImageResult> {
  assertNotAborted(options.signal);
  const preset = resolveImagePreset(options.preset, options.overrides);

  if (!isSafeImageFilename(file.name)) {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT,
    );
  }

  if (file.size <= 0 || file.size > preset.maxInputBytes) {
    throw new ImageOptimizationError(
      "FILE_TOO_LARGE",
      IMAGE_UI_MESSAGES.FILE_TOO_LARGE,
    );
  }

  const mimeLower = file.type.toLowerCase();
  if (!(SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeLower)) {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT,
    );
  }

  // Read only the leading header slice to inspect magic bytes, APNG/WebP animation, and EXIF chunks.
  const headerSliceSize = Math.min(file.size, 65_536);
  const headerBytes = new Uint8Array(await file.slice(0, headerSliceSize).arrayBuffer());
  assertNotAborted(options.signal);

  const signature = detectImageSignature(headerBytes);
  if (signature.isAnimated || signature.kind === "gif") {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.ANIMATED_NOT_SUPPORTED,
    );
  }

  if (
    signature.kind !== "jpeg" &&
    signature.kind !== "png" &&
    signature.kind !== "webp"
  ) {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT,
    );
  }

  if (!isMatchingMimeAndExtension(mimeLower, file.name, signature.kind)) {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT,
    );
  }

  const { width, height } = await readImageDimensions(file, options.signal);
  assertNotAborted(options.signal);

  if (
    width <= 0 ||
    height <= 0 ||
    width > MAX_IMAGE_DIMENSION_HARD_CAP ||
    height > MAX_IMAGE_DIMENSION_HARD_CAP ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT,
    );
  }

  const longestEdge = Math.max(width, height);

  // Skip unnecessary re-compression when an image is already compliant static WebP without EXIF metadata.
  if (
    signature.kind === "webp" &&
    !signature.hasExifChunk &&
    longestEdge <= preset.maxDimension &&
    file.size <= preset.targetSizeBytes
  ) {
    options.onProgress?.(100);
    const normalizedWebp =
      file.name.toLowerCase().endsWith(".webp") && file.type === "image/webp"
        ? file
        : new File([file], toWebpFilename(file.name), {
            type: "image/webp",
            lastModified: file.lastModified,
          });
    return {
      file: normalizedWebp,
      preset,
      originalBytes: file.size,
      optimizedBytes: normalizedWebp.size,
      width,
      height,
      wasRecompressed: false,
      outputFormat: "webp",
    };
  }

  // Lazy-load browser-image-compression only when optimization is actually required.
  const imageCompression = await loadImageCompressor();
  assertNotAborted(options.signal);

  const boundedMaxDimension = Math.min(preset.maxDimension, longestEdge);
  const canUseWorker =
    options.useWebWorker !== false && typeof Worker !== "undefined";

  let compressedBlob: Blob;
  try {
    compressedBlob = await imageCompression(file, {
      maxSizeMB: preset.targetSizeBytes / (1024 * 1024),
      maxWidthOrHeight: boundedMaxDimension,
      initialQuality: preset.initialQuality,
      fileType: "image/webp",
      preserveExif: false,
      useWebWorker: canUseWorker,
      libURL: canUseWorker ? getWorkerLibUrl() : undefined,
      maxIteration: 10,
      signal: options.signal,
      onProgress: options.onProgress,
    });
  } catch (error) {
    assertNotAborted(options.signal);
    if (error instanceof Error && error.name === "AbortError") {
      throw new ImageOptimizationError("ABORTED", "Đã hủy xử lý ảnh.");
    }
    throw new ImageOptimizationError(
      "PROCESSING_FAILED",
      IMAGE_UI_MESSAGES.PROCESSING_FAILED,
    );
  }

  assertNotAborted(options.signal);

  if (!compressedBlob || compressedBlob.size <= 0) {
    throw new ImageOptimizationError(
      "PROCESSING_FAILED",
      IMAGE_UI_MESSAGES.PROCESSING_FAILED,
    );
  }

  // Ensure the browser actually encoded WebP bytes rather than falling back to PNG/original format.
  if (compressedBlob.type !== "image/webp") {
    throw new ImageOptimizationError(
      "UNSUPPORTED_MEDIA_TYPE",
      IMAGE_UI_MESSAGES.PROCESSING_FAILED,
    );
  }

  const outHeader = new Uint8Array(
    await compressedBlob.slice(0, Math.min(compressedBlob.size, 64)).arrayBuffer(),
  );
  const outSignature = detectImageSignature(outHeader);
  if (outSignature.kind !== "webp" || outSignature.isAnimated) {
    throw new ImageOptimizationError(
      "PROCESSING_FAILED",
      IMAGE_UI_MESSAGES.PROCESSING_FAILED,
    );
  }

  if (compressedBlob.size > preset.maxOutputBytes) {
    throw new ImageOptimizationError(
      "FILE_TOO_LARGE",
      IMAGE_UI_MESSAGES.FILE_TOO_LARGE,
    );
  }

  const outputFile = new File([compressedBlob], toWebpFilename(file.name), {
    type: "image/webp",
    lastModified: Date.now(),
  });

  const outputDimensions = await readImageDimensions(outputFile, options.signal).catch(
    () => ({ width, height }),
  );

  return {
    file: outputFile,
    preset,
    originalBytes: file.size,
    optimizedBytes: outputFile.size,
    width: outputDimensions.width,
    height: outputDimensions.height,
    wasRecompressed: true,
    outputFormat: "webp",
  };
}

export interface OptimizeImagesBatchOptions extends OptimizeImageOptions {
  /** Caps concurrent image decoding/canvas jobs to protect mobile RAM. */
  concurrency?: number;
}

export async function optimizeImages(
  files: readonly File[],
  options: OptimizeImagesBatchOptions = {},
): Promise<OptimizedImageResult[]> {
  if (files.length === 0) return [];
  const concurrency = Math.max(1, Math.min(3, options.concurrency ?? 2));
  const results = new Array<OptimizedImageResult>(files.length);
  let cursor = 0;

  async function worker() {
    while (cursor < files.length) {
      assertNotAborted(options.signal);
      const index = cursor++;
      const target = files[index];
      if (!target) continue;
      results[index] = await optimizeImage(target, options);
    }
  }

  const workerCount = Math.min(concurrency, files.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
