"use client";

import { useImageUpload, type ImageUploadStatus } from "@/hooks/use-image-upload";

export type LogoUploadStatus = ImageUploadStatus;

/**
 * Store branding logo upload state backed by the shared `useImageUpload` hook
 * with the `avatar` WebP preset (256px, 0.80, 30 KB target).
 */
export function useStoreLogoUpload(
  initialLogoUrl: string,
  onUploadLogo?: (file: File) => Promise<{ url: string }>,
) {
  const {
    imageUrl,
    previewUrl,
    selectedFile,
    optimizedSizeBytes,
    uploadStatus,
    uploadError,
    isDragging,
    isBusy,
    fileInputRef,
    cleanupPreview,
    formatFileSize,
    openFilePicker,
    handleFileChange,
    handleRemoveImage,
    handleRetryUpload,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useImageUpload({
    initialUrl: initialLogoUrl,
    endpoint: "/api/owner/settings/store-profile/logo",
    preset: "avatar",
    resetKey: initialLogoUrl,
    customUploader: onUploadLogo,
  });

  return {
    logoUrl: imageUrl,
    previewUrl,
    selectedFile,
    optimizedSizeBytes,
    uploadStatus,
    uploadError,
    isDragging,
    isBusy,
    fileInputRef,
    cleanupPreview,
    formatFileSize,
    openFilePicker,
    handleFileChange,
    handleRemoveLogo: handleRemoveImage,
    handleRetryUpload,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  };
}
