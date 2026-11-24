"use client";

import React from "react";
import {
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  ChevronDown,
} from "lucide-react";
import type {
  OwnerMenuItem,
  MenuCategory,
} from "../../../../docs/contracts/types";
import { useOwnerMenuItemForm } from "./use-owner-menu-item-form";
import { MenuItemPricingFields } from "./MenuItemPricingFields";
import { MenuItemImageFields } from "./MenuItemImageFields";
import { MenuItemOptionsFields } from "./MenuItemOptionsFields";
import { useScrollLock } from "@/hooks/use-scroll-lock";

interface OwnerMenuItemFormProps {
  item: OwnerMenuItem | null;
  categories: (MenuCategory & { active: boolean; updatedAt?: string })[];
  isOpen?: boolean;
  onClose?: () => void;
  onSaved?: (savedItem: OwnerMenuItem) => void;
  onUploadImage?: (file: File) => Promise<{ url: string }>;
  isSidePanel?: boolean;
  className?: string;
}

/**
 * OwnerMenuItemForm — Biểu mẫu thêm / chỉnh sửa món ăn cho chủ quán.
 * Hỗ trợ hai chế độ tính giá: Một giá cố định & Nhiều size / biến thể có giá riêng.
 * Bảo toàn upload hình ảnh từ thiết bị lên Supabase Storage, xóa món, xóa danh mục và tùy chọn kèm theo.
 */
export const OwnerMenuItemForm: React.FC<OwnerMenuItemFormProps> = ({
  item,
  categories,
  isOpen = true,
  onClose,
  onSaved,
  onUploadImage,
  isSidePanel = false,
  className = "",
}) => {
  useScrollLock(!isSidePanel && Boolean(isOpen));

  const form = useOwnerMenuItemForm({
    item,
    categories,
    isOpen,
    onClose,
    onSaved,
    onUploadImage,
    isSidePanel,
  });
  const {
    isEditing,
    name,
    setName,
    categoryId,
    setCategoryId,
    showModeSwitchConfirm,
    setShowModeSwitchConfirm,
    description,
    setDescription,
    isAvailable,
    setIsAvailable,
    isActive,
    setIsActive,
    errors,
    setErrors,
    uploadStatus,
    isSubmitting,
    serverError,
    successMessage,
    isClosing,
    handleAnimatedClose,
    handleConfirmSwitchToSingle,
    handleSubmit,
  } = form;

  if (!isOpen && !isSidePanel) return null;

  const formContent = (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      {/* Grab handle trên mobile */}
      <div className="lg:hidden pt-2.5 pb-1 flex justify-center shrink-0 bg-white">
        <div className="w-10 h-1 rounded-full bg-slate-300" />
      </div>

      {/* Header khu vực soạn thảo */}
      <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 flex items-center justify-between bg-white shrink-0 z-10">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {isEditing ? `Sửa món: ${item?.name}` : "Thêm món mới vào thực đơn"}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isEditing
              ? "Cập nhật thông tin, giá và tình trạng"
              : "Điền chi tiết để tạo món mới"}
          </p>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={handleAnimatedClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all focus:outline-none"
            aria-label="Đóng bảng chỉnh sửa"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Nội dung Form cuộn được độc lập */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-5 space-y-3.5 overscroll-contain scrollbar-thin">
        {serverError && (
          <div
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2"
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
            className="p-3 rounded-xl bg-emerald-500/10 text-[#1B6B56] border-0 text-xs flex items-center gap-2"
            role="status"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* 1. Tên món ăn */}
        <div>
          <label
            htmlFor="item-name"
            className="text-xs font-semibold text-slate-900 block mb-1.5"
          >
            Tên món ăn <span className="text-rose-600">*</span>
          </label>
          <input
            id="item-name"
            type="text"
            disabled={isSubmitting}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: "" }));
            }}
            placeholder="Ví dụ: Phở bò tái lăn, Cà phê muối..."
            className={`w-full h-10 px-3.5 rounded-xl border text-base md:text-sm font-normal text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none transition-colors ${
              errors.name
                ? "border-rose-300 focus:ring-2 focus:ring-rose-200"
                : "border-slate-200 focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15"
            }`}
          />
          {errors.name && (
            <p className="text-[11px] text-rose-600 mt-1">{errors.name}</p>
          )}
        </div>

        {/* 2. Danh mục món ăn */}
        <div>
          <label
            htmlFor="item-category"
            className="text-xs font-semibold text-slate-900 block mb-1.5"
          >
            Danh mục <span className="text-rose-600">*</span>
          </label>
          <div className="relative w-full">
            <select
              id="item-category"
              disabled={isSubmitting}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                if (errors.categoryId)
                  setErrors((prev) => ({ ...prev, categoryId: "" }));
              }}
              className="w-full h-10 pl-3.5 pr-9 appearance-none rounded-xl border border-slate-200 text-base md:text-sm font-normal text-slate-900 bg-white focus:outline-none focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15 transition-colors cursor-pointer"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} {!cat.active ? "(Đã ẩn)" : ""}
                </option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none flex items-center justify-center shrink-0">
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
          {errors.categoryId && (
            <p className="text-[11px] text-rose-600 mt-1">{errors.categoryId}</p>
          )}
        </div>

        {/* 3. VÙNG CÁCH TÍNH GIÁ (Section B) */}
        <MenuItemPricingFields form={form} />

        {/* 4. Mô tả món */}
        <div>
          <label
            htmlFor="item-desc"
            className="text-xs font-semibold text-slate-900 block mb-1.5"
          >
            Mô tả món ăn
          </label>
          <textarea
            id="item-desc"
            rows={2}
            disabled={isSubmitting}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả nguyên liệu, hương vị đặc trưng..."
            className="w-full p-3 rounded-xl border border-slate-200 text-base md:text-sm font-normal text-slate-900 placeholder:text-slate-400 bg-white focus:outline-none focus:border-[#1B6B56] focus:ring-2 focus:ring-[#1B6B56]/15 transition-colors resize-none"
          />
        </div>

        {/* 5. Hình ảnh món ăn: Khung tải ảnh trực tiếp từ thiết bị (HF01) */}
        <MenuItemImageFields form={form} />

        {/* 6. Công tắc Còn hàng & Hiển thị trên thực đơn (Gọn gàng dạng Grouped List) */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 divide-y divide-slate-200/60 overflow-hidden">
          {/* Tình trạng còn hàng (available) */}
          <div className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50 transition-colors">
            <div className="min-w-0 pr-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Tình trạng món
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-medium border-0 ${
                    isAvailable
                      ? "bg-emerald-500/10 text-[#1B6B56]"
                      : "bg-amber-500/10 text-amber-700"
                  }`}
                >
                  {isAvailable ? "Còn phục vụ" : "Tạm hết món"}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Gạt tắt khi quán tạm hết nguyên liệu chế biến
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAvailable}
              disabled={isSubmitting}
              onClick={() => setIsAvailable(!isAvailable)}
              className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] ${
                isAvailable ? "bg-[#1B6B56]" : "bg-slate-300"
              }`}
            >
              <span
                className={`pointer-events-none block h-4 w-4 rounded-full bg-white shadow-xs ring-0 transition-transform ${
                  isAvailable ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Hiển thị trên thực đơn (active) */}
          <div className="flex items-center justify-between px-3.5 py-2.5 hover:bg-slate-50 transition-colors">
            <div className="min-w-0 pr-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-800">
                  Hiển thị trong thực đơn
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-medium border-0 ${
                    isActive
                      ? "bg-emerald-500/10 text-[#1B6B56]"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {isActive ? "Đang hiển thị" : "Đã ẩn"}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Hiển thị món ăn cho khách khi quét mã QR
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              disabled={isSubmitting}
              onClick={() => setIsActive(!isActive)}
              className={`inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] ${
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
        </div>

        {/* 7. Danh sách Tùy chọn món (Options Editor - Toppings / Phụ phí) */}
        <MenuItemOptionsFields form={form} />
      </div>

      {/* Footer Form: Nút Lưu & Hủy - Luôn cố định ở chân dialog */}
      <div className="px-4 py-3.5 md:px-5 md:py-4 bg-white border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0 z-10 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:pb-4">
        {onClose && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 active:scale-95 transition-all"
          >
            Hủy
          </button>
        )}
        <button
          type="submit"
          disabled={
            isSubmitting ||
            uploadStatus === "uploading" ||
            uploadStatus === "validating"
          }
          className="h-11 px-5 rounded-xl bg-[#1B6B56] hover:bg-[#145343] text-white text-sm font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-none"
        >
          {isSubmitting ? (
            <>
              <Loader2
                className="w-3.5 h-3.5 animate-spin"
                aria-hidden="true"
              />
              <span>Đang lưu...</span>
            </>
          ) : uploadStatus === "uploading" ? (
            <>
              <Loader2
                className="w-3.5 h-3.5 animate-spin"
                aria-hidden="true"
              />
              <span>Đang tải ảnh...</span>
            </>
          ) : (
            <>
              <span>{isEditing ? "Lưu thay đổi" : "Thêm vào thực đơn"}</span>
            </>
          )}
        </button>
      </div>

      {/* Hộp thoại xác nhận khi chuyển từ Nhiều size sang Một giá cố định (Dirty state protection) */}
      {showModeSwitchConfirm && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-dialog-backdrop-in"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="mode-switch-title"
          onClick={() => setShowModeSwitchConfirm(false)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-3 animate-dialog-card-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-amber-600">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h4 id="mode-switch-title" className="text-sm font-bold text-slate-900">
                Chuyển sang một giá cố định?
              </h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn đang chuyển từ <strong>Nhiều cỡ</strong> sang{" "}
              <strong>Một giá cố định</strong>. Các thông tin cỡ đã nhập sẽ
              không xuất hiện trên thực đơn. Thay đổi chỉ được lưu khi bạn bấm
              &quot;Lưu&quot;.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModeSwitchConfirm(false)}
                className="h-9 px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Giữ nhiều cỡ
              </button>
              <button
                type="button"
                onClick={handleConfirmSwitchToSingle}
                className="h-9 px-3 rounded-xl bg-[#1B6B56] hover:bg-[#145343] text-white text-xs font-bold shadow-xs"
              >
                Chuyển sang Một giá
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );

  // Nếu là Side panel (trên desktop lg+)
  if (isSidePanel) {
    return (
      <div
        className={`h-full bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col ${className}`}
      >
        {formContent}
      </div>
    );
  }

  // Nếu là Dialog/Drawer nổi (Slide-over drawer từ phải qua trên Desktop, Bottom sheet từ dưới lên trên Mobile)
  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col justify-end lg:justify-start lg:items-end bg-slate-900/40 backdrop-blur-[1.5px] ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="fixed inset-0 -z-10"
        onClick={handleAnimatedClose}
        aria-hidden="true"
      />

      <div
        className={`w-full max-h-[88dvh] rounded-t-[28px] border-t border-slate-200 lg:rounded-none lg:border-t-0 lg:border-l lg:border-slate-200 lg:max-w-[490px] lg:h-full lg:max-h-full bg-white shadow-2xl overflow-hidden flex flex-col ${
          isClosing
            ? "animate-responsive-drawer-out animate-sheet-slide-down lg:animate-drawer-out"
            : "animate-responsive-drawer-in animate-sheet-slide-up lg:animate-drawer-in"
        } ${className}`}
      >
        {formContent}
      </div>
    </div>
  );
};
