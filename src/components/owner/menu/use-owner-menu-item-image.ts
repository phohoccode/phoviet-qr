import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { OwnerMenuItem } from "../../../../docs/contracts/types";
import { uploadMenuItemImage, MenuApiError } from "../../../features/owner/api-client";

type UploadStatus = "idle" | "validating" | "uploading" | "uploaded" | "failed";

/** Device-image preview/upload state. Storage authority stays in the API adapter. */
export function useOwnerMenuItemImage(
  item: OwnerMenuItem | null,
  onUploadImage?: (file: File) => Promise<{ url: string }>,
) {
  const [imageUrl, setImageUrl] = useState(() => item?.imageUrl || "");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(() => item?.imageUrl || null);
  const [isObjectUrl, setIsObjectUrl] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const uploadSequence = useRef(0);

  // A late upload belongs to the item/file that started it, even if the API
  // cannot abort an already accepted storage write.
  useEffect(() => () => { uploadSequence.current += 1; }, [item]);
  const cleanupPreview = useCallback(() => {
    if (isObjectUrl && previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
  }, [isObjectUrl, previewUrl]);

  useEffect(() => () => cleanupPreview(), [cleanupPreview]);

  const [prevItem, setPrevItem] = useState(item);
  if (item !== prevItem) {
    setPrevItem(item);
    cleanupPreview();
    setSelectedFile(null);
    setUploadStatus("idle");
    setUploadError(null);
    setIsObjectUrl(false);
    setImageUrl(item?.imageUrl || "");
    setPreviewUrl(item?.imageUrl || null);
  }

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleProcessFile = async (file: File) => {
    const sequence = ++uploadSequence.current;
    setUploadError(null);
    setUploadStatus("validating");
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      setUploadStatus("failed");
      setUploadError("Định dạng không được hỗ trợ. Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.");
      return;
    }
    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      setUploadStatus("failed");
      setUploadError("Dung lượng ảnh vượt quá 5 MB (5 MiB). Vui lòng chọn ảnh nhỏ hơn.");
      return;
    }
    cleanupPreview();
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setIsObjectUrl(true);
    setSelectedFile(file);
    setUploadStatus("uploading");
    const uploader = onUploadImage || uploadMenuItemImage;
    try {
      const result = await uploader(file);
      if (sequence !== uploadSequence.current) return;
      setImageUrl(result.url);
      setUploadStatus("uploaded");
    } catch (error: unknown) {
      if (sequence !== uploadSequence.current) return;
      setUploadStatus("failed");
      if (error instanceof MenuApiError) {
        setUploadError(error.error.message || "Không thể tải ảnh lên máy chủ. Vui lòng thử lại.");
      } else {
        setUploadError("Lỗi kết nối khi tải ảnh. Vui lòng kiểm tra mạng và thử lại.");
      }
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void handleProcessFile(file);
  };

  const handleRemoveImage = () => {
    uploadSequence.current += 1;
    cleanupPreview();
    setSelectedFile(null);
    setImageUrl("");
    setPreviewUrl(null);
    setUploadStatus("idle");
    setUploadError(null);
    setIsObjectUrl(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRetryUpload = () => {
    if (selectedFile) void handleProcessFile(selectedFile);
    else fileInputRef.current?.click();
  };

  const handleDragOver = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleProcessFile(file);
  };

  return {
    imageUrl, fileInputRef, selectedFile, previewUrl, uploadStatus,
    uploadError, isDragging, cleanupPreview, formatFileSize,
    handleFileChange, handleRemoveImage, handleRetryUpload,
    handleDragOver, handleDragLeave, handleDrop,
  };
}
