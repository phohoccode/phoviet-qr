"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { MenuApiError, uploadStoreLogoImage } from "@/features/owner/api-client";

export type LogoUploadStatus =
  | "idle"
  | "validating"
  | "uploading"
  | "uploaded"
  | "failed";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export function useStoreLogoUpload(
  initialLogoUrl: string,
  onUploadLogo?: (file: File) => Promise<{ url: string }>,
) {
  const [logoUrl, setLogoUrl] = useState(initialLogoUrl);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    initialLogoUrl || null,
  );
  const [isObjectUrl, setIsObjectUrl] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<LogoUploadStatus>("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSequence = useRef(0);

  const cleanupPreview = useCallback(() => {
    if (isObjectUrl && previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
  }, [isObjectUrl, previewUrl]);

  useEffect(() => () => {
    uploadSequence.current += 1;
  }, []);

  useEffect(() => () => cleanupPreview(), [cleanupPreview]);

  const [prevInitial, setPrevInitial] = useState(initialLogoUrl);
  if (initialLogoUrl !== prevInitial) {
    setPrevInitial(initialLogoUrl);
    cleanupPreview();
    setSelectedFile(null);
    setUploadStatus("idle");
    setUploadError(null);
    setIsObjectUrl(false);
    setLogoUrl(initialLogoUrl);
    setPreviewUrl(initialLogoUrl || null);
  }

  const handleProcessFile = async (file: File) => {
    const sequence = ++uploadSequence.current;
    setUploadError(null);
    setUploadStatus("validating");

    if (!ALLOWED_TYPES.includes(file.type)) {
      setUploadStatus("failed");
      setUploadError(
        "Định dạng không được hỗ trợ. Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.",
      );
      return;
    }

    if (file.size > MAX_LOGO_BYTES) {
      setUploadStatus("failed");
      setUploadError(
        "Dung lượng ảnh vượt quá 5 MB (5 MiB). Vui lòng chọn ảnh nhỏ hơn.",
      );
      return;
    }

    cleanupPreview();
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setIsObjectUrl(true);
    setSelectedFile(file);
    setUploadStatus("uploading");

    const uploader = onUploadLogo || uploadStoreLogoImage;
    try {
      const result = await uploader(file);
      if (sequence !== uploadSequence.current) return;
      setLogoUrl(result.url);
      setUploadStatus("uploaded");
    } catch (error: unknown) {
      if (sequence !== uploadSequence.current) return;
      setUploadStatus("failed");
      if (error instanceof MenuApiError) {
        setUploadError(
          error.error.message || "Không thể tải logo lên. Vui lòng thử lại.",
        );
      } else {
        setUploadError(
          "Lỗi kết nối khi tải logo. Vui lòng kiểm tra mạng và thử lại.",
        );
      }
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) void handleProcessFile(file);
  };

  const handleRemoveLogo = () => {
    uploadSequence.current += 1;
    cleanupPreview();
    setSelectedFile(null);
    setLogoUrl("");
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

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  return {
    logoUrl,
    previewUrl,
    uploadStatus,
    uploadError,
    isDragging,
    fileInputRef,
    openFilePicker,
    handleFileChange,
    handleRemoveLogo,
    handleRetryUpload,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  };
}
