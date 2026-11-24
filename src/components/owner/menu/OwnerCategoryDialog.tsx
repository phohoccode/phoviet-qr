"use client";

import React, { useId } from "react";
import { useOwnerCategoryForm } from "./use-owner-category-form";
import {
  X,
  FolderPlus,
  Loader2,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import type { OwnerMenuCategory } from "../../../../docs/contracts/types";
import { useScrollLock } from "@/hooks/use-scroll-lock";

export interface OwnerCategoryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onCategoryCreated?: (category: OwnerMenuCategory) => void;
  existingCategoriesCount?: number;
}

/**
 * OwnerCategoryDialog — Dialog thêm danh mục thực đơn cho chủ quán.
 * Nối trực tiếp với API createCategory (POST /api/owner/menu/categories).
 */
export const OwnerCategoryDialog: React.FC<OwnerCategoryDialogProps> = ({
  isOpen,
  onClose,
  onCategoryCreated,
  existingCategoriesCount = 0,
}) => {
  useScrollLock(isOpen);

  const titleId = useId();
  const {
    name,
    setName,
    sortOrder,
    setSortOrder,
    isActive,
    setIsActive,
    isSubmitting,
    fieldError,
    setFieldError,
    serverError,
    successMessage,
    isClosing,
    handleAnimatedClose,
    handleSubmit,
  } = useOwnerCategoryForm({
    isOpen,
    onClose,
    onCategoryCreated,
    existingCategoriesCount,
  });

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[1.5px] p-0 sm:p-4 overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="fixed inset-0 -z-10"
        onClick={() => !isSubmitting && handleAnimatedClose()}
        aria-hidden="true"
      />

      <div
        className={`w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border-t border-slate-200 sm:border sm:border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] sm:max-h-[calc(100dvh-1.5rem)] ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-dialog-card-out"
            : "animate-sheet-slide-up sm:animate-dialog-card-in"
        }`}
      >
        {/* Grab handle kéo trượt trên mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0 bg-white">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Header Dialog */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-[#1B6B56] flex items-center justify-center shrink-0">
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id={titleId} className="text-base font-semibold text-slate-900">
                Thêm danh mục mới
              </h3>
              <p className="text-xs font-normal text-slate-500">
                Phân loại món ăn trong thực đơn
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors focus:outline-none"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 md:p-5 space-y-3.5 flex-1 min-h-0 overflow-y-auto overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-5">
          {serverError && (
            <div
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2"
              role="alert"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{serverError}</span>
            </div>
          )}

          {successMessage && (
            <div
              className="p-3 rounded-xl bg-emerald-500/10 text-[#1B6B56] border-0 text-xs flex items-center gap-2"
              role="status"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Tên danh mục */}
          <div>
            <label
              htmlFor="cat-name-input"
              className="text-xs font-semibold text-slate-700 block mb-1.5"
            >
              Tên danh mục <span className="text-rose-500">*</span>
            </label>
            <input
              id="cat-name-input"
              type="text"
              disabled={isSubmitting}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              placeholder="Ví dụ: Cà phê, Trà sữa, Bánh mì..."
              className={`w-full h-10 px-3.5 rounded-xl border text-base md:text-sm text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none transition-colors ${
                fieldError
                  ? "border-rose-300 focus:border-rose-500"
                  : "border-slate-200 focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15"
              }`}
            />
            {fieldError && (
              <p className="text-[11px] text-rose-600 mt-1">{fieldError}</p>
            )}
          </div>

          {/* Thứ tự hiển thị */}
          <div>
            <label
              htmlFor="cat-sort-input"
              className="text-xs font-semibold text-slate-700 block mb-1.5"
            >
              Thứ tự hiển thị
            </label>
            <input
              id="cat-sort-input"
              type="number"
              min={1}
              max={99}
              disabled={isSubmitting}
              value={sortOrder}
              onChange={(e) => setSortOrder(parseInt(e.target.value, 10) || 1)}
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-base md:text-sm tabular-nums text-slate-900 bg-white focus:outline-none focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15 transition-colors"
            />
            <p className="text-xs font-normal text-slate-500 mt-1">
              Số nhỏ hơn sẽ hiển thị trước trên thực đơn khách.
            </p>
          </div>

          {/* Trạng thái hoạt động */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
            <div>
              <span className="text-sm font-medium text-slate-900 block">
                Trạng thái danh mục
              </span>
              <span className="text-xs font-normal text-slate-500">
                {isActive ? "Đang kích hoạt và hiển thị" : "Đang tạm ẩn"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              disabled={isSubmitting}
              onClick={() => setIsActive(!isActive)}
              className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                isActive ? "bg-[#1B6B56]" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-xs ring-0 transition-transform ${
                  isActive ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Footer nút hành động */}
          <div className="pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-0 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleAnimatedClose}
              className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 px-5 rounded-xl bg-[#1B6B56] hover:bg-[#145343] text-white text-sm font-semibold shadow-none flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSubmitting && (
                <Loader2
                  className="w-4 h-4 animate-spin"
                  aria-hidden="true"
                />
              )}
              <span>{isSubmitting ? "Đang lưu..." : "Lưu danh mục"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
