import { ImageUploadField } from "@/components/shared/ImageUploadField";
import type { useOwnerMenuItemForm } from "./use-owner-menu-item-form";

type Props = Pick<
  ReturnType<typeof useOwnerMenuItemForm>,
  | "fileInputRef"
  | "isSubmitting"
  | "uploadStatus"
  | "handleFileChange"
  | "previewUrl"
  | "handleDragOver"
  | "handleDragLeave"
  | "handleDrop"
  | "isDragging"
  | "selectedFile"
  | "optimizedSizeBytes"
  | "name"
  | "formatFileSize"
  | "handleRemoveImage"
  | "handleRetryUpload"
  | "uploadError"
>;

export function MenuItemImageFields({ form }: { form: Props }) {
  const {
    fileInputRef,
    isSubmitting,
    uploadStatus,
    handleFileChange,
    previewUrl,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    isDragging,
    selectedFile,
    optimizedSizeBytes,
    name,
    formatFileSize,
    handleRemoveImage,
    handleRetryUpload,
    uploadError,
  } = form;

  return (
    <ImageUploadField
      inputId="item-image-file-input"
      label="Hình ảnh món ăn"
      ariaLabel="Tải ảnh món ăn từ thiết bị"
      altText={name || "Ảnh món ăn"}
      previewUrl={previewUrl}
      selectedFile={selectedFile}
      optimizedSizeBytes={optimizedSizeBytes}
      uploadStatus={uploadStatus}
      uploadError={uploadError}
      isDragging={isDragging}
      disabled={isSubmitting}
      fileInputRef={fileInputRef}
      formatFileSize={formatFileSize}
      onFileChange={handleFileChange}
      onRemoveImage={handleRemoveImage}
      onRetryUpload={handleRetryUpload}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      currentImageTitle="Ảnh món hiện tại"
      savedHint="Ảnh đã lưu"
    />
  );
}
