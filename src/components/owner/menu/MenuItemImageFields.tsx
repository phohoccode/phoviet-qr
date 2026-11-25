import { AlertCircle, CheckCircle2, Loader2, RotateCcw, Upload } from "lucide-react";
import Image from "next/image";
import type { useOwnerMenuItemForm } from "./use-owner-menu-item-form";
import { Badge } from "@/components/ui";

type Props = Pick<ReturnType<typeof useOwnerMenuItemForm>,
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
    name,
    formatFileSize,
    handleRemoveImage,
    handleRetryUpload,
    uploadError,
  } = form;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor="item-image-file-input"
        className="text-xs font-semibold text-slate-900 block"
      >
        Hình ảnh món ăn
      </label>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={isSubmitting || uploadStatus === "uploading"}
        onChange={handleFileChange}
        className="hidden"
        id="item-image-file-input"
        aria-label="Tải ảnh món ăn từ thiết bị"
      />

      {!previewUrl ? (
        /* Khung upload ban đầu: icon + CTA + mô tả */
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => {
            if (!isSubmitting && uploadStatus !== "uploading") {
              fileInputRef.current?.click();
            }
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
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
            Kéo thả hoặc bấm để duyệt file
          </span>
          <span className="text-[10px] text-slate-400 mt-1.5 font-medium">
            JPG, PNG, WebP · Tối đa 5 MB
          </span>
        </div>
      ) : (
        /* Khung xem trước ảnh & Trạng thái tải lên */
        <div className="p-3 rounded-2xl border border-slate-200 bg-white space-y-2">
          <div className="flex items-center gap-3">
            {/* Ảnh preview 1:1 tỉ lệ vuông bo góc */}
            <div className="w-16 h-16 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 relative">
              <Image
                src={previewUrl}
                alt={
                  selectedFile ? selectedFile.name : name || "Ảnh món ăn"
                }
                fill
                className="object-cover"
                unoptimized
              />
              {uploadStatus === "uploading" && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                </div>
              )}
            </div>

            {/* Thông tin ảnh & Các nút hành động */}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {selectedFile ? selectedFile.name : "Ảnh món hiện tại"}
              </p>
              <p className="text-[11px] text-slate-500">
                {selectedFile
                  ? formatFileSize(selectedFile.size)
                  : "Đã lưu trên hệ thống"}
              </p>

              <div className="flex items-center gap-3 mt-1.5">
                <button
                  type="button"
                  disabled={isSubmitting || uploadStatus === "uploading"}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-[#35977D] hover:text-[#2B836B] disabled:opacity-50 transition-colors"
                >
                  Thay ảnh
                </button>
                <span className="text-slate-300 text-xs">·</span>
                <button
                  type="button"
                  disabled={isSubmitting || uploadStatus === "uploading"}
                  onClick={handleRemoveImage}
                  className="text-xs font-semibold text-rose-600 hover:text-rose-700 disabled:opacity-50 transition-colors"
                >
                  Bỏ ảnh
                </button>
              </div>
            </div>

            {/* Status badge */}
            <div className="shrink-0">
              {uploadStatus === "uploading" && (
                <Badge
                  variant="brand"
                  size="md"
                  icon={<Loader2 className="w-3 h-3 animate-spin" />}
                  className="gap-1.5"
                >
                  Đang tải...
                </Badge>
              )}
              {uploadStatus === "uploaded" && (
                <Badge
                  variant="brand"
                  size="md"
                  icon={<CheckCircle2 className="w-3 h-3" />}
                  className="gap-1.5"
                >
                  Đã tải lên
                </Badge>
              )}
              {uploadStatus === "failed" && (
                <button
                  type="button"
                  onClick={handleRetryUpload}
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
          <AlertCircle
            className="w-3.5 h-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{uploadError}</span>
        </p>
      )}
    </div>
  );
}
