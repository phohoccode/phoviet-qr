"use client";

import type { ApiResponse } from "@contracts";
import { MenuApiError } from "@/features/customer/api-client";
import type { ImagePresetKey, ImagePresetOverrides } from "@/lib/images/presets";
import { IMAGE_UI_MESSAGES } from "@/lib/images/validation";
import {
  ImageOptimizationError,
  optimizeImage,
  type OptimizedImageResult,
} from "./optimize-image";

export interface UploadedImagePayload {
  url: string;
  storagePath?: string;
  expiresAt?: string;
  logoUrl?: string;
  imageUrl?: string;
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
}

export interface UploadSingleImageOptions {
  file: File;
  endpoint: string;
  preset: ImagePresetKey;
  presetOverrides?: ImagePresetOverrides;
  fieldName?: string;
  signal?: AbortSignal;
  onPhaseChange?: (phase: "processing" | "uploading") => void;
  onProgress?: (progress: number) => void;
  customUploader?: (optimizedFile: File) => Promise<{ url: string }>;
}

function toMenuApiError(error: unknown, fallbackMessage: string): MenuApiError {
  if (error instanceof MenuApiError) return error;
  if (error instanceof ImageOptimizationError) {
    const status =
      error.code === "FILE_TOO_LARGE"
        ? 413
        : error.code === "UNSUPPORTED_MEDIA_TYPE"
          ? 415
          : 422;
    return new MenuApiError(status, {
      code:
        error.code === "FILE_TOO_LARGE"
          ? "FILE_TOO_LARGE"
          : error.code === "UNSUPPORTED_MEDIA_TYPE"
            ? "UNSUPPORTED_MEDIA_TYPE"
            : "VALIDATION_ERROR",
      message: error.message,
    });
  }
  return new MenuApiError(500, {
    code: "UPLOAD_FAILED",
    message: fallbackMessage,
  });
}

/**
 * Optimizes an image to WebP in the browser, then sends only the compressed WebP
 * file to the authenticated server endpoint. Never falls back to uploading the
 * uncompressed original if optimization fails.
 */
export async function uploadOptimizedImage({
  file,
  endpoint,
  preset,
  presetOverrides,
  fieldName = "file",
  signal,
  onPhaseChange,
  onProgress,
  customUploader,
}: UploadSingleImageOptions): Promise<UploadedImagePayload> {
  onPhaseChange?.("processing");
  let optimized: OptimizedImageResult;
  try {
    optimized = await optimizeImage(file, {
      preset,
      overrides: presetOverrides,
      signal,
      onProgress,
    });
  } catch (error) {
    if (error instanceof ImageOptimizationError && error.code === "ABORTED") {
      throw error;
    }
    throw toMenuApiError(error, IMAGE_UI_MESSAGES.PROCESSING_FAILED);
  }

  onPhaseChange?.("uploading");

  if (customUploader) {
    const result = await customUploader(optimized.file);
    return {
      url: result.url,
      originalBytes: optimized.originalBytes,
      optimizedBytes: optimized.optimizedBytes,
      width: optimized.width,
      height: optimized.height,
    };
  }

  const formData = new FormData();
  formData.append(fieldName, optimized.file);

  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
    credentials: "include",
    cache: "no-store",
    signal,
  });

  const payload = (await response.json().catch(() => null)) as ApiResponse<{
    url: string;
    storagePath?: string;
    expiresAt?: string;
    logoUrl?: string;
    imageUrl?: string;
  }> | null;

  if (!response.ok || !payload || payload.error !== null || !payload.data?.url) {
    throw new MenuApiError(
      response.status,
      payload?.error ?? {
        code: "UPLOAD_FAILED",
        message: IMAGE_UI_MESSAGES.UPLOAD_FAILED,
      },
    );
  }

  return {
    ...payload.data,
    originalBytes: optimized.originalBytes,
    optimizedBytes: optimized.optimizedBytes,
    width: optimized.width,
    height: optimized.height,
  };
}

export interface UploadMultipleImagesOptions {
  files: readonly File[];
  endpoint: string;
  preset: ImagePresetKey;
  presetOverrides?: ImagePresetOverrides;
  fieldName?: string;
  concurrency?: number;
  signal?: AbortSignal;
  onItemComplete?: (index: number, result: UploadedImagePayload) => void;
}

/**
 * Processes and uploads multiple images with bounded concurrency so mobile devices
 * never hold multiple decoded full-resolution bitmaps simultaneously.
 */
export async function uploadMultipleOptimizedImages({
  files,
  endpoint,
  preset,
  presetOverrides,
  fieldName = "file",
  concurrency = 2,
  signal,
  onItemComplete,
}: UploadMultipleImagesOptions): Promise<UploadedImagePayload[]> {
  if (files.length === 0) return [];
  const limit = Math.max(1, Math.min(3, concurrency));
  const results = new Array<UploadedImagePayload>(files.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < files.length) {
      if (signal?.aborted) {
        throw new ImageOptimizationError("ABORTED", "Đã hủy tải ảnh lên.");
      }
      const index = cursor++;
      const target = files[index];
      if (!target) continue;
      const uploaded = await uploadOptimizedImage({
        file: target,
        endpoint,
        preset,
        presetOverrides,
        fieldName,
        signal,
      });
      results[index] = uploaded;
      onItemComplete?.(index, uploaded);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, files.length) }, () => runWorker()),
  );
  return results;
}
