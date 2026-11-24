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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto ${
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
        className={`w-full max-w-md bg-white rounded-2xl border border-[#E9ECEA] shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] my-auto ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
      >
        {/* Header Dialog */}
        <div className="px-5 py-4 border-b border-[#E9ECEA] flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center">
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3 id={titleId} className="text-sm font-bold text-[#1D2522]">
                Thêm danh mục mới
              </h3>
              <p className="text-[11px] text-[#727B77]">
                Phân loại món ăn trong thực đơn
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="w-8 h-8 rounded-lg hover:bg-[#F7F8F7] text-[#727B77] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {serverError && (
            <div
              className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#912018] flex items-start gap-2"
              role="alert"
            >
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{serverError}</span>
            </div>
          )}

          {successMessage && (
            <div
              className="p-3 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-xs text-[#1D725E] flex items-center gap-2"
              role="status"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Tên danh mục */}
          <div className="space-y-1">
            <label
              htmlFor="cat-name-input"
              className="text-xs font-semibold text-[#1D2522]"
            >
              Tên danh mục <span className="text-[#B42318]">*</span>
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
              className={`w-full h-9 px-3 rounded-lg border text-sm text-[#1D2522] placeholder-[#727B77] bg-[#F7F8F7] focus:bg-white focus:outline-none transition-colors ${
                fieldError
                  ? "border-[#FDA29B] focus:ring-2 focus:ring-[#FDA29B]"
                  : "border-[#E9ECEA] focus:ring-2 focus:ring-[#35977D]"
              }`}
            />
            {fieldError && (
              <p className="text-[11px] text-[#B42318]">{fieldError}</p>
            )}
          </div>

          {/* Thứ tự hiển thị */}
          <div className="space-y-1">
            <label
              htmlFor="cat-sort-input"
              className="text-xs font-semibold text-[#1D2522]"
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
              className="w-full h-9 px-3 rounded-lg border border-[#E9ECEA] text-sm text-[#1D2522] bg-[#F7F8F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#35977D] transition-colors"
            />
            <p className="text-[10px] text-[#727B77]">
              Số nhỏ hơn sẽ hiển thị trước trên thực đơn khách.
            </p>
          </div>

          {/* Trạng thái hoạt động */}
          <div className="flex items-center justify-between pt-2 border-t border-[#E9ECEA]">
            <div>
              <span className="text-xs font-semibold text-[#1D2522] block">
                Trạng thái danh mục
              </span>
              <span className="text-[11px] text-[#727B77]">
                {isActive ? "Đang kích hoạt và hiển thị" : "Đang tạm ẩn"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              disabled={isSubmitting}
              onClick={() => setIsActive(!isActive)}
              className={`w-11 h-6 rounded-full transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
                isActive ? "bg-[#1D725E]" : "bg-[#E9ECEA]"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                  isActive ? "translate-x-6" : "translate-x-1"
                } top-1 absolute`}
              />
            </button>
          </div>

          {/* Footer nút hành động */}
          <div className="pt-3 border-t border-[#E9ECEA] flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border border-[#E9ECEA] text-xs font-semibold text-[#55605C] hover:bg-[#F7F8F7] transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-4 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {isSubmitting && (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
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
