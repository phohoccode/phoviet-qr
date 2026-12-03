import { MenuApiError } from "@/features/customer/api-client";
import {
  ImageOptimizationError,
  optimizeImage,
} from "@/features/images/optimize-image";
import type { ImagePresetKey } from "@/lib/images/presets";

/**
 * Optimizes an image on the client (WebP conversion, resizing, EXIF/GPS stripping)
 * using the central Image Optimization Service before upload.
 */
export async function prepareMenuImage(
  file: File,
  preset: ImagePresetKey = "product",
): Promise<File> {
  try {
    const result = await optimizeImage(file, { preset });
    return result.file;
  } catch (error: unknown) {
    if (error instanceof MenuApiError) throw error;
    if (error instanceof ImageOptimizationError) {
      const status =
        error.code === "FILE_TOO_LARGE"
          ? 413
          : error.code === "UNSUPPORTED_MEDIA_TYPE"
            ? 415
            : 422;
      throw new MenuApiError(status, {
        code:
          error.code === "FILE_TOO_LARGE"
            ? "FILE_TOO_LARGE"
            : error.code === "UNSUPPORTED_MEDIA_TYPE"
              ? "UNSUPPORTED_MEDIA_TYPE"
              : "VALIDATION_ERROR",
        message: error.message,
      });
    }
    throw new MenuApiError(422, {
      code: "VALIDATION_ERROR",
      message: "Không thể xử lý ảnh. Vui lòng chọn ảnh khác.",
    });
  }
}
