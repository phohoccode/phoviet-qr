"use client";

import type { OwnerMenuItem } from "@contracts";
import { useImageUpload } from "@/hooks/use-image-upload";

/**
 * Menu item image preview/optimization/upload state backed by the shared
 * `useImageUpload` hook with the `product` WebP preset (1200px, 0.85, 150 KB target).
 */
export function useOwnerMenuItemImage(
  item: OwnerMenuItem | null,
  onUploadImage?: (file: File) => Promise<{ url: string }>,
) {
  return useImageUpload({
    initialUrl: item?.imageUrl || "",
    endpoint: "/api/owner/menu/upload",
    preset: "product",
    resetKey: item,
    customUploader: onUploadImage,
  });
}
