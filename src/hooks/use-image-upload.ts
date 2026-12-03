"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { MenuApiError } from "@/features/customer/api-client";
import { ImageOptimizationError } from "@/features/images/optimize-image";
import {
  uploadMultipleOptimizedImages,
  uploadOptimizedImage,
  type UploadedImagePayload,
} from "@/features/images/upload-service";
import { resolveImagePreset, type ImagePresetKey } from "@/lib/images/presets";
import {
  formatFileSizeLabel,
  IMAGE_UI_MESSAGES,
  isSafeImageFilename,
  SUPPORTED_IMAGE_MIME_TYPES,
} from "@/lib/images/validation";

export type ImageUploadStatus =
  | "idle"
  | "processing"
  | "uploading"
  | "uploaded"
  | "failed";

export interface UseImageUploadOptions {
  initialUrl?: string;
  endpoint: string;
  preset: ImagePresetKey;
  resetKey?: unknown;
  customUploader?: (file: File) => Promise<{ url: string }>;
  onUploaded?: (result: UploadedImagePayload) => void;
  onMultiUploaded?: (results: UploadedImagePayload[]) => void;
  maxBatchCount?: number;
}

export function useImageUpload({
  initialUrl = "",
  endpoint,
  preset,
  resetKey,
  customUploader,
  onUploaded,
  onMultiUploaded,
  maxBatchCount = 10,
}: UseImageUploadOptions) {
  const [imageUrl, setImageUrl] = useState(initialUrl);
  const [previewUrl, setPreviewUrl] = useState<string | null>(initialUrl || null);
  const [isObjectUrl, setIsObjectUrl] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [optimizedSizeBytes, setOptimizedSizeBytes] = useState<number | null>(null);
  const [uploadStatus, setUploadStatus] = useState<ImageUploadStatus>("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadSequenceRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const cleanupPreview = useCallback(() => {
    if (isObjectUrl && previewUrl && previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(previewUrl);
    }
  }, [isObjectUrl, previewUrl]);

  const abortInFlight = useCallback(() => {
    uploadSequenceRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      abortInFlight();
    };
  }, [abortInFlight, resetKey]);

  useEffect(() => {
    return () => {
      cleanupPreview();
    };
  }, [cleanupPreview]);

  const [prevReset, setPrevReset] = useState<{ key: unknown; url: string }>({
    key: resetKey,
    url: initialUrl,
  });
  if (resetKey !== prevReset.key || initialUrl !== prevReset.url) {
    setPrevReset({ key: resetKey, url: initialUrl });
    setSelectedFile(null);
    setOptimizedSizeBytes(null);
    setUploadStatus("idle");
    setUploadError(null);
    setIsObjectUrl(false);
    setImageUrl(initialUrl);
    setPreviewUrl(initialUrl || null);
  }

  const processSingleFile = useCallback(
    async (file: File) => {
      if (uploadStatus === "processing" || uploadStatus === "uploading") {
        abortInFlight();
      } else {
        uploadSequenceRef.current += 1;
      }

      const sequence = uploadSequenceRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setUploadError(null);
      setOptimizedSizeBytes(null);

      const presetConfig = resolveImagePreset(preset);
      if (
        !isSafeImageFilename(file.name) ||
        !(SUPPORTED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type.toLowerCase())
      ) {
        setUploadStatus("failed");
        setUploadError(IMAGE_UI_MESSAGES.UNSUPPORTED_FORMAT);
        return;
      }

      if (file.size <= 0 || file.size > presetConfig.maxInputBytes) {
        setUploadStatus("failed");
        setUploadError(IMAGE_UI_MESSAGES.FILE_TOO_LARGE);
        return;
      }

      cleanupPreview();
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrl(objectUrl);
      setIsObjectUrl(true);
      setSelectedFile(file);

      if (customUploader) {
        setUploadStatus("uploading");
        try {
          const result = await customUploader(file);
          if (sequence !== uploadSequenceRef.current) return;
          setImageUrl(result.url);
          setUploadStatus("uploaded");
          onUploaded?.({
            url: result.url,
            originalBytes: file.size,
            optimizedBytes: file.size,
            width: 0,
            height: 0,
          });
        } catch (error: unknown) {
          if (sequence !== uploadSequenceRef.current) return;
          setUploadStatus("failed");
          if (error instanceof MenuApiError) {
            setUploadError(error.message || IMAGE_UI_MESSAGES.UPLOAD_FAILED);
          } else {
            setUploadError(IMAGE_UI_MESSAGES.UPLOAD_FAILED);
          }
        } finally {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
        }
        return;
      }

      setUploadStatus("processing");
      try {
        const result = await uploadOptimizedImage({
          file,
          endpoint,
          preset,
          signal: controller.signal,
          onPhaseChange: (phase) => {
            if (sequence === uploadSequenceRef.current) {
              setUploadStatus(phase);
            }
          },
        });

        if (sequence !== uploadSequenceRef.current) return;
        setImageUrl(result.url);
        setOptimizedSizeBytes(result.optimizedBytes);
        setUploadStatus("uploaded");
        onUploaded?.(result);
      } catch (error: unknown) {
        if (sequence !== uploadSequenceRef.current) return;
        if (
          (error instanceof ImageOptimizationError && error.code === "ABORTED") ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        setUploadStatus("failed");
        if (error instanceof MenuApiError || error instanceof ImageOptimizationError) {
          setUploadError(error.message || IMAGE_UI_MESSAGES.UPLOAD_FAILED);
        } else {
          setUploadError(IMAGE_UI_MESSAGES.UPLOAD_FAILED);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      abortInFlight,
      cleanupPreview,
      customUploader,
      endpoint,
      onUploaded,
      preset,
      uploadStatus,
    ],
  );

  const processBatchFiles = useCallback(
    async (files: readonly File[]) => {
      if (files.length === 0) return;
      if (files.length === 1) {
        await processSingleFile(files[0]!);
        return;
      }

      const bounded = files.slice(0, maxBatchCount);
      abortInFlight();
      const sequence = uploadSequenceRef.current;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setUploadError(null);
      setUploadStatus("processing");

      try {
        const results = await uploadMultipleOptimizedImages({
          files: bounded,
          endpoint,
          preset,
          concurrency: 2,
          signal: controller.signal,
          onItemComplete: () => {
            if (sequence === uploadSequenceRef.current) {
              setUploadStatus("uploading");
            }
          },
        });
        if (sequence !== uploadSequenceRef.current) return;
        const last = results[results.length - 1];
        if (last) {
          setImageUrl(last.url);
          setOptimizedSizeBytes(last.optimizedBytes);
        }
        setUploadStatus("uploaded");
        onMultiUploaded?.(results);
      } catch (error: unknown) {
        if (sequence !== uploadSequenceRef.current) return;
        if (
          (error instanceof ImageOptimizationError && error.code === "ABORTED") ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        setUploadStatus("failed");
        if (error instanceof MenuApiError || error instanceof ImageOptimizationError) {
          setUploadError(error.message || IMAGE_UI_MESSAGES.UPLOAD_FAILED);
        } else {
          setUploadError(IMAGE_UI_MESSAGES.UPLOAD_FAILED);
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [abortInFlight, endpoint, maxBatchCount, onMultiUploaded, preset, processSingleFile],
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;
    if (fileList.length > 1 && onMultiUploaded) {
      void processBatchFiles(Array.from(fileList));
    } else {
      void processSingleFile(fileList[0]!);
    }
  };

  const handleRemoveImage = () => {
    abortInFlight();
    cleanupPreview();
    setSelectedFile(null);
    setOptimizedSizeBytes(null);
    setImageUrl("");
    setPreviewUrl(null);
    setIsObjectUrl(false);
    setUploadStatus("idle");
    setUploadError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRetryUpload = () => {
    if (uploadStatus === "processing" || uploadStatus === "uploading") return;
    if (selectedFile) {
      void processSingleFile(selectedFile);
    } else {
      fileInputRef.current?.click();
    }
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
    const fileList = event.dataTransfer.files;
    if (!fileList || fileList.length === 0) return;
    if (fileList.length > 1 && onMultiUploaded) {
      void processBatchFiles(Array.from(fileList));
    } else {
      void processSingleFile(fileList[0]!);
    }
  };

  const openFilePicker = () => {
    if (uploadStatus === "processing" || uploadStatus === "uploading") return;
    fileInputRef.current?.click();
  };

  return {
    imageUrl,
    previewUrl,
    selectedFile,
    optimizedSizeBytes,
    uploadStatus,
    uploadError,
    isDragging,
    isBusy: uploadStatus === "processing" || uploadStatus === "uploading",
    fileInputRef,
    cleanupPreview,
    formatFileSize: formatFileSizeLabel,
    openFilePicker,
    handleFileChange,
    handleRemoveImage,
    handleRetryUpload,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    processSingleFile,
    processBatchFiles,
  };
}
