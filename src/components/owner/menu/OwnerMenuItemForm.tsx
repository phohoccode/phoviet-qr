"use client";

import React from "react";
import {
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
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
      {/* Header khu vực soạn thảo */}
      <div className="px-5 py-3.5 border-b border-[#E9ECEA] flex items-center justify-between bg-white shrink-0 z-10">
        <div>
          <h3 className="text-sm font-bold text-[#1D2522]">
            {isEditing ? `Sửa món: ${item?.name}` : "Thêm món mới vào thực đơn"}
          </h3>
          <p className="text-[11px] text-[#727B77]">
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
            className="w-8 h-8 rounded-lg hover:bg-[#F7F8F7] active:scale-95 text-[#727B77] flex items-center justify-center transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Đóng bảng chỉnh sửa"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Nội dung Form cuộn được độc lập */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 overscroll-contain scrollbar-thin">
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

        {/* 1. Tên món ăn */}
        <div className="space-y-1">
          <label
            htmlFor="item-name"
            className="text-xs font-semibold text-[#1D2522]"
          >
            Tên món ăn <span className="text-[#B42318]">*</span>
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
            className={`w-full h-9 px-3 rounded-lg border text-sm text-[#1D2522] placeholder-[#727B77] bg-[#F7F8F7] focus:bg-white focus:outline-none transition-colors ${
              errors.name
                ? "border-[#FDA29B] focus:ring-2 focus:ring-[#FDA29B]"
                : "border-[#E9ECEA] focus:ring-2 focus:ring-[#35977D]"
            }`}
          />
          {errors.name && (
            <p className="text-[11px] text-[#B42318]">{errors.name}</p>
          )}
        </div>

        {/* 2. Danh mục món ăn */}
        <div className="space-y-1">
          <label
            htmlFor="item-category"
            className="text-xs font-semibold text-[#1D2522]"
          >
            Danh mục <span className="text-[#B42318]">*</span>
          </label>
          <select
            id="item-category"
            disabled={isSubmitting}
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              if (errors.categoryId)
                setErrors((prev) => ({ ...prev, categoryId: "" }));
            }}
            className="w-full h-9 px-3 rounded-lg border border-[#E9ECEA] text-sm text-[#1D2522] bg-[#F7F8F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#35977D] transition-colors"
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name} {!cat.active ? "(Đã ẩn)" : ""}
              </option>
            ))}
          </select>
          {errors.categoryId && (
            <p className="text-[11px] text-[#B42318]">{errors.categoryId}</p>
          )}
        </div>

        {/* 3. VÙNG CÁCH TÍNH GIÁ (Section B) */}
        <MenuItemPricingFields form={form} />

        {/* 4. Mô tả món */}
        <div className="space-y-1">
          <label
            htmlFor="item-desc"
            className="text-xs font-semibold text-[#1D2522]"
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
            className="w-full p-3 rounded-xl border border-[#E9ECEA] text-xs text-[#1D2522] placeholder-[#727B77] bg-[#F7F8F7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#35977D] transition-colors resize-none"
          />
        </div>

        {/* 5. Hình ảnh món ăn: Khung tải ảnh trực tiếp từ thiết bị (HF01) */}
        <MenuItemImageFields form={form} />

        {/* 6. Công tắc Còn hàng & Hiển thị trên thực đơn */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E9ECEA]">
          {/* Tình trạng còn hàng (available) */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7F8F7] border border-[#E9ECEA]">
            <div>
              <span className="text-xs font-semibold text-[#1D2522] block">
                Tình trạng món
              </span>
              <span className="text-[11px] text-[#727B77]">
                {isAvailable ? "Còn phục vụ" : "Tạm hết món"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isAvailable}
              disabled={isSubmitting}
              onClick={() => setIsAvailable(!isAvailable)}
              className={`w-11 h-6 rounded-full transition-colors relative focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
                isAvailable ? "bg-[#1D725E]" : "bg-[#E9ECEA]"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-white shadow-xs transform transition-transform ${
                  isAvailable ? "translate-x-6" : "translate-x-1"
                } top-1 absolute`}
              />
            </button>
          </div>

          {/* Hiển thị trên thực đơn (active) */}
          <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7F8F7] border border-[#E9ECEA]">
            <div>
              <span className="text-xs font-semibold text-[#1D2522] block">
                Hiển thị trong thực đơn
              </span>
              <span className="text-[11px] text-[#727B77]">
                {isActive
                  ? "Đang hiển thị cho khách quét QR"
                  : "Đã ẩn (khách không nhìn thấy)"}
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
        </div>

        {/* 7. Danh sách Tùy chọn món (Options Editor - Toppings / Phụ phí) */}
        <MenuItemOptionsFields form={form} />
      </div>

      {/* Footer Form: Nút Lưu & Hủy - Luôn cố định ở chân dialog */}
      <div className="p-4 bg-white border-t border-[#E9ECEA] flex items-center justify-end gap-2 shrink-0 z-10">
        {onClose && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="h-9 px-3.5 rounded-lg border border-[#E9ECEA] text-xs font-semibold text-[#55605C] hover:bg-[#F7F8F7] active:scale-95 transition-all"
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
          className="h-9 px-4 rounded-lg bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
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
            className="w-full max-w-sm bg-white rounded-2xl border border-[#E9ECEA] shadow-xl p-5 space-y-3 animate-dialog-card-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-[#B54708]">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h4 id="mode-switch-title" className="text-sm font-bold text-[#1D2522]">
                Chuyển sang một giá cố định?
              </h4>
            </div>
            <p className="text-xs text-[#55605C] leading-relaxed">
              Bạn đang chuyển từ <strong>Nhiều cỡ</strong> sang{" "}
              <strong>Một giá cố định</strong>. Các thông tin cỡ đã nhập sẽ
              không xuất hiện trên thực đơn. Thay đổi chỉ được lưu khi bạn bấm
              &quot;Lưu&quot;.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModeSwitchConfirm(false)}
                className="h-9 px-3 rounded-xl border border-[#E9ECEA] text-xs font-semibold text-[#55605C] hover:bg-[#F7F8F7]"
              >
                Giữ nhiều cỡ
              </button>
              <button
                type="button"
                onClick={handleConfirmSwitchToSingle}
                className="h-9 px-3 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] text-white text-xs font-bold"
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
        className={`h-full bg-white rounded-2xl border border-[#E9ECEA] shadow-xs overflow-hidden flex flex-col ${className}`}
      >
        {formContent}
      </div>
    );
  }

  // Nếu là Dialog/Modal nổi (trên mobile/tablet/desktop)
  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto ${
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
        className={`w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] my-auto bg-white rounded-2xl border border-[#E9ECEA] shadow-2xl overflow-hidden flex flex-col ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        } ${className}`}
      >
        {formContent}
      </div>
    </div>
  );
};
