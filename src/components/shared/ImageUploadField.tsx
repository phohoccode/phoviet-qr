"use client";

import Image from "next/image";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Upload,
} from "lucide-react";
import type { ChangeEvent, DragEvent, RefObject } from "react";
import { Badge } from "@/components/ui";
import type { ImageUploadStatus } from "@/hooks/use-image-upload";
import { IMAGE_UI_MESSAGES } from "@/lib/images/validation";

export interface ImageUploadFieldProps {
  inputId: string;
  label: string;
  ariaLabel: string;
  altText: string;
  previewUrl: string | null;
  selectedFile: File | null;
  optimizedSizeBytes?: number | null;
  uploadStatus: ImageUploadStatus | "validating";
  uploadError: string | null;
  isDragging: boolean;
  disabled?: boolean;
  fileInputRef: RefObject<HTMLInputElement | null>;
  formatFileSize: (bytes: number) => string;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: () => void;
  onRetryUpload: () => void;
  onDragOver: (event: DragEvent) => void;
  onDragLeave: (event: DragEvent) => void;
  onDrop: (event: DragEvent) => void;
  currentImageTitle?: string;
  savedHint?: string;
}

export function ImageUploadField({
  inputId,
  label,
  ariaLabel,
  altText,
  previewUrl,
  selectedFile,
  optimizedSizeBytes,
  uploadStatus,
  uploadError,
  isDragging,
  disabled = false,
  fileInputRef,
  formatFileSize,
  onFileChange,
  onRemoveImage,
  onRetryUpload,
  onDragOver,
  onDragLeave,
  onDrop,
  currentImageTitle = "Ảnh món hiện tại",
  savedHint = "Ảnh đã lưu",
}: ImageUploadFieldProps) {
  const isBusy =
    uploadStatus === "processing" ||
    uploadStatus === "validating" ||
    uploadStatus === "uploading";

  const sizeLabel = selectedFile
    ? formatFileSize(optimizedSizeBytes ?? selectedFile.size)
    : savedHint;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="text-xs font-semibold text-slate-900 block"
      >
        {label}
      </label>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || isBusy}
        onChange={onFileChange}
        className="hidden"
        id={inputId}
        aria-label={ariaLabel}
      />

      {!previewUrl ? (
        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => {
            if (!disabled && !isBusy) {
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (!disabled && !isBusy) {
                fileInputRef.current?.click();
              }
            }
          }}
          className={`w-full p-5 rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center cursor-pointer transition-colors ${
            isDragging
              ? "border-[#35977D] bg-[#E8F4F0]"
              : "border-slate-300 bg-slate-50 hover:border-[#35977D] hover:bg-emerald-50/40"
          }`}
        >
          <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center mb-2 shadow-2xs">
            <Upload className="w-5 h-5 text-[#35977D]" aria-hidden="true" />
          </div>
          <span className="text-xs font-bold text-slate-900">
            Chọn ảnh từ thiết bị
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5">
            Kéo thả hoặc bấm để chọn ảnh
          </span>
          <span className="text-[10px] text-slate-400 mt-1.5 font-medium">
            JPG, PNG, WebP · Tối đa 5 MB
          </span>
        </div>
      ) : (
        <div className="p-3 rounded-2xl border border-slate-200 bg-white space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 relative">
              <Image
                src={previewUrl}
                alt={selectedFile ? selectedFile.name : altText}
                fill
                className="object-cover"
                unoptimized
              />
              {isBusy && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {selectedFile ? selectedFile.name : currentImageTitle}
              </p>
              <p className="text-[11px] text-slate-500">{sizeLabel}</p>

              <div className="flex items-center gap-3 mt-1.5">
                <button
                  type="button"
                  disabled={disabled || isBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-[#35977D] hover:text-[#2B836B] disabled:opacity-50 transition-colors"
                >
                  Thay ảnh
                </button>
                <span className="text-slate-300 text-xs">·</span>
                <button
                  type="button"
                  disabled={disabled || isBusy}
                  onClick={onRemoveImage}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50 transition-colors"
                >
                  Bỏ ảnh
                </button>
              </div>
            </div>

            <div className="shrink-0">
              {(uploadStatus === "processing" || uploadStatus === "validating") && (
                <Badge
                  variant="brand"
                  size="md"
                  icon={<Loader2 className="w-3 h-3 animate-spin" />}
                  className="gap-1.5"
                >
                  {IMAGE_UI_MESSAGES.PROCESSING}
                </Badge>
              )}
              {uploadStatus === "uploading" && (
                <Badge
                  variant="brand"
                  size="md"
                  icon={<Loader2 className="w-3 h-3 animate-spin" />}
                  className="gap-1.5"
                >
                  {IMAGE_UI_MESSAGES.UPLOADING}
                </Badge>
              )}
              {uploadStatus === "uploaded" && (
                <Badge
                  variant="brand"
                  size="md"
                  icon={<CheckCircle2 className="w-3 h-3" />}
                  className="gap-1.5"
                >
                  {IMAGE_UI_MESSAGES.SUCCESS}
                </Badge>
              )}
              {uploadStatus === "failed" && (
                <button
                  type="button"
                  onClick={onRetryUpload}
                  className="text-[11px] text-rose-600 font-medium flex items-center gap-1 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200 hover:bg-rose-100 transition-colors"
                  title="Bấm để thử lại"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Thử lại</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {uploadError && (
        <p
          className="text-[11px] text-[#B42318] flex items-center gap-1 mt-1.5"
          role="alert"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{uploadError}</span>
        </p>
      )}
    </div>
  );
}
