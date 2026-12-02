"use client";

import React, { useId } from "react";
import { useOwnerCategoryForm } from "./use-owner-category-form";
import {
  X,
  FolderPlus,
  FolderCog,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type { OwnerMenuCategory } from "@contracts";
import type { KitchenStationConfig } from "@/types/contracts/store-profile";
import type { CategoryItem } from "./owner-menu-view-model";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { Input } from "@/components/ui";

export interface OwnerCategoryDialogProps {
  isOpen: boolean;
  onClose: () => void;
  categoryToEdit?: CategoryItem | null;
  onCategoryCreated?: (category: OwnerMenuCategory) => void;
  onCategoryUpdated?: (category: OwnerMenuCategory) => void;
  existingCategoriesCount?: number;
  stations?: KitchenStationConfig[];
  defaultStationKey?: string;
}

/**
 * OwnerCategoryDialog — Dialog thêm hoặc chỉnh sửa danh mục thực đơn cho chủ quán.
 * Nối trực tiếp với createCategory (POST) và updateCategory (PATCH /api/owner/menu/categories/[id]).
 */
export const OwnerCategoryDialog: React.FC<OwnerCategoryDialogProps> = ({
  isOpen,
  onClose,
  categoryToEdit = null,
  onCategoryCreated,
  onCategoryUpdated,
  existingCategoriesCount = 0,
  stations,
  defaultStationKey,
}) => {
  useScrollLock(isOpen);

  const titleId = useId();
  const {
    isEditMode,
    name,
    setName,
    sortOrder,
    setSortOrder,
    station,
    setStation,
    isActive,
    setIsActive,
    isSubmitting,
    fieldError,
    setFieldError,
    serverError,
    isClosing,
    handleAnimatedClose,
    handleSubmit,
  } = useOwnerCategoryForm({
    isOpen,
    onClose,
    categoryToEdit,
    onCategoryCreated,
    onCategoryUpdated,
    existingCategoriesCount,
    stations,
    defaultStationKey,
  });

  if (!isOpen) return null;

  const hasLegacyStationOption =
    Boolean(station) && !(stations ?? []).some((s) => s.key === station);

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
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0">
              {isEditMode ? (
                <FolderCog className="w-4 h-4" aria-hidden="true" />
              ) : (
                <FolderPlus className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3 id={titleId} className="text-base font-semibold text-slate-900">
                {isEditMode ? "Chỉnh sửa danh mục" : "Thêm danh mục mới"}
              </h3>
              <p className="text-xs font-normal text-slate-500">
                {isEditMode
                  ? "Cập nhật tên, quầy KDS và thứ tự hiển thị"
                  : "Phân loại món ăn trong thực đơn"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="w-10 h-10 shrink-0 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors focus:outline-none"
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

          {/* Tên danh mục */}
          <div>
            <label
              htmlFor="cat-name-input"
              className="text-xs font-semibold text-slate-700 block mb-1.5"
            >
              Tên danh mục <span className="text-rose-500">*</span>
            </label>
            <Input
              id="cat-name-input"
              type="text"
              disabled={isSubmitting}
              hasError={Boolean(fieldError)}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              placeholder="Ví dụ: Cà phê, Trà sữa, Bánh mì..."
            />
            {fieldError && (
              <p className="text-[11px] text-rose-600 mt-1">{fieldError}</p>
            )}
          </div>

          {stations && stations.length > 0 && (
            <div>
              <label
                htmlFor="cat-station-select"
                className="text-xs font-semibold text-slate-700 block mb-1.5"
              >
                Quầy / Khu vực chế biến
              </label>
              <select
                id="cat-station-select"
                disabled={isSubmitting}
                value={station}
                onChange={(e) => setStation(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#35977D]/20 focus:border-[#35977D]"
              >
                <option value="">Tự động (theo từ khóa món)</option>
                {stations.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label} ({s.key})
                  </option>
                ))}
                {hasLegacyStationOption && (
                  <option value={station}>Quầy hiện tại ({station})</option>
                )}
              </select>
              <p className="text-xs font-normal text-slate-500 mt-1">
                Phiếu bếp sẽ gom món thuộc danh mục này vào quầy đã chọn.
              </p>
            </div>
          )}

          {/* Thứ tự hiển thị */}
          <div>
            <label
              htmlFor="cat-sort-input"
              className="text-xs font-semibold text-slate-700 block mb-1.5"
            >
              Thứ tự hiển thị
            </label>
            <Input
              id="cat-sort-input"
              type="number"
              min={1}
              max={99}
              disabled={isSubmitting}
              value={sortOrder}
              onChange={(e) => setSortOrder(parseInt(e.target.value, 10) || 1)}
              className="tabular-nums"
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
              className="min-w-11 min-h-9 shrink-0 cursor-pointer inline-flex items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
            >
              <span
                className={`inline-flex h-5 w-9 items-center rounded-full border-2 border-transparent transition-colors ${
                  isActive ? "bg-[#35977D]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-xs ring-0 transition-transform ${
                    isActive ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </span>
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
              className="h-11 px-5 rounded-xl bg-[#35977D] hover:bg-[#2B836B] text-white text-sm font-semibold shadow-none flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {isSubmitting && (
                <Loader2
                  className="w-4 h-4 animate-spin"
                  aria-hidden="true"
                />
              )}
              <span>
                {isSubmitting
                  ? "Đang lưu..."
                  : isEditMode
                    ? "Lưu thay đổi"
                    : "Lưu danh mục"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
