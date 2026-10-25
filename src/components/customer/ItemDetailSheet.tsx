"use client";

import React, { useState, useEffect, useId, useCallback } from "react";
import Image from "next/image";
import {
  X,
  Plus,
  Minus,
  Check,
  Coffee,
  Info,
  AlertCircle,
  ShoppingBag,
  Layers,
} from "lucide-react";
import type {
  MenuItem,
  MenuOption,
  MenuVariant,
} from "../../../docs/contracts/types";
import { getMenuItemPriceDisplay } from "../../types/contracts/menu-variants";

export interface SelectedItemPayload {
  menuItemId: string;
  variantId?: string | null;
  variantName?: string | null;
  quantity: number;
  optionIds: string[];
  note?: string;
  previewTotalVnd: number;
}

interface ItemDetailSheetProps {
  item: MenuItem | null;
  isOpen: boolean;
  onClose: () => void;
  canAddToCart?: boolean;
  isTableVerified?: boolean;
  isTakeaway?: boolean;
  onSelectItem?: (selection: SelectedItemPayload) => void;
  className?: string;
}

/**
 * ItemDetailSheet — Khung trượt (Sheet / Dialog) hiển thị chi tiết món ăn và chọn size / tùy chọn.
 * Tuân thủ yêu cầu MENU VARIANTS I01:
 * - Nếu món có nhiều size (priceMode === 'variants'): bắt buộc chọn đúng 1 size trước khi thêm giỏ.
 *   Tự động pre-select size mặc định (isDefault). Giá preview hiển thị theo giá tuyệt đối của size
 *   cộng với phụ thu options: Vừa 25k + topping 5k * 2 = 60k (tuyệt đối không cộng thêm giá gốc).
 * - Nếu món là một giá cố định (priceMode === 'single'): giữ nguyên giao diện đơn giản không render bộ chọn size.
 */
export const ItemDetailSheet: React.FC<ItemDetailSheetProps> = ({
  item,
  isOpen,
  onClose,
  canAddToCart = true,
  isTableVerified = false,
  isTakeaway = false,
  onSelectItem,
  className = "",
}) => {
  const titleId = useId();
  const descId = useId();

  const isVariantsMode = item?.priceMode === "variants";
  const variants: MenuVariant[] = item?.variants || [];
  const activeVariants = variants.filter((v) => v.isActive !== false);

  // Tìm size mặc định ban đầu: ưu tiên isDefault & active, nếu không lấy active đầu tiên
  const initialVariant =
    variants.find((v) => v.isDefault && v.isActive !== false) ||
    activeVariants[0] ||
    null;

  // State cục bộ cho sheet
  const [prevItemId, setPrevItemId] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    () => initialVariant?.id || null,
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [selectedOptionIds, setSelectedOptionIds] = useState<Set<string>>(
    new Set(),
  );
  const [note, setNote] = useState<string>("");
  const [isAddedFeedback, setIsAddedFeedback] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState<boolean>(false);

  const handleAnimatedClose = useCallback(() => {
    setIsClosing((prev) => {
      if (prev) return prev;
      setTimeout(() => {
        onClose();
        setIsClosing(false);
      }, 200);
      return true;
    });
  }, [onClose]);

  // Reset state khi đổi món theo mẫu chuẩn React mà không dùng setState trong effect
  if (item && item.id !== prevItemId) {
    setPrevItemId(item.id);
    const defaultVar =
      item.variants?.find((v) => v.isDefault && v.isActive !== false) ||
      item.variants?.filter((v) => v.isActive !== false)[0] ||
      null;
    setSelectedVariantId(defaultVar?.id || null);
    setQuantity(1);
    setSelectedOptionIds(new Set());
    setNote("");
    setIsAddedFeedback(false);
    setActionError(null);
  }

  // Đóng khi nhấn ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleAnimatedClose]);

  if (!isOpen || !item) {
    return null;
  }

  const priceInfo = getMenuItemPriceDisplay(item);

  // Biến thể đang được chọn
  const selectedVariant = isVariantsMode
    ? variants.find((v) => v.id === selectedVariantId) || null
    : null;

  // Tùy chọn chỉ lấy từ contract
  const availableOptions: MenuOption[] = (item.options || []).map((opt) => ({
    ...opt,
    available: opt.available !== false,
  }));

  // Toggle chọn / bỏ chọn một option
  const handleToggleOption = (option: MenuOption) => {
    if (option.available === false) return;
    setSelectedOptionIds((prev) => {
      const next = new Set(prev);
      if (next.has(option.id)) {
        next.delete(option.id);
      } else {
        next.add(option.id);
      }
      return next;
    });
  };

  // Tính tổng phụ thu từ các options đã chọn
  const optionDeltasTotal = availableOptions
    .filter((opt) => selectedOptionIds.has(opt.id))
    .reduce((sum, opt) => sum + opt.priceDeltaVnd, 0);

  // Đơn giá 1 phần (unit price):
  // Nếu là variants -> lấy trực tiếp giá tuyệt đối của size đã chọn
  // Nếu là single -> lấy item.priceVnd
  const baseUnitPriceVnd = isVariantsMode
    ? selectedVariant
      ? selectedVariant.priceVnd
      : 0
    : (item.priceVnd ?? 0);

  const unitPriceVnd = baseUnitPriceVnd + optionDeltasTotal;
  const previewTotalVnd = unitPriceVnd * quantity;

  // Điều kiện để được thêm vào giỏ:
  // 1. Món khả dụng (item.available !== false)
  // 2. Nếu là variants mode: PHẢI chọn một size hợp lệ đang bán
  const isVariantSelectionValid =
    !isVariantsMode ||
    (selectedVariant !== null && selectedVariant.isActive !== false);
  const isAvailableOverall =
    item.available && (!isVariantsMode || activeVariants.length > 0);

  // Xử lý xác nhận chọn món
  const handleConfirmSelect = () => {
    if (!isAvailableOverall || !canAddToCart || !isVariantSelectionValid)
      return;

    if (onSelectItem) {
      const res = onSelectItem({
        menuItemId: item.id,
        variantId: isVariantsMode ? (selectedVariant?.id ?? null) : null,
        variantName: isVariantsMode ? (selectedVariant?.name ?? null) : null,
        quantity,
        optionIds: Array.from(selectedOptionIds),
        note: note.trim() || undefined,
        previewTotalVnd,
      }) as unknown as
        | { ok?: boolean; issue?: { message?: string } }
        | undefined;

      if (res && res.ok === false) {
        setActionError(
          res.issue?.message || "Không thể thêm món vào giỏ hàng.",
        );
        return;
      }
    }

    setActionError(null);
    setIsAddedFeedback(true);
    setTimeout(() => {
      setIsAddedFeedback(false);
      handleAnimatedClose();
    }, 350);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={item.description ? descId : undefined}
    >
      {/* Backdrop click to close */}
      <div
        className="fixed inset-0 -z-10"
        onClick={handleAnimatedClose}
        aria-hidden="true"
      />

      {/* Sheet Container: Bottom sheet trên mobile, Dialog giữa màn hình trên tablet/desktop */}
      <div
        className={`w-full sm:max-w-md max-h-[90vh] bg-white rounded-t-[28px] sm:rounded-3xl border-t sm:border border-[#E9ECEA] shadow-2xl flex flex-col overflow-hidden ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-dialog-card-out"
            : "animate-sheet-slide-up sm:animate-dialog-card-in"
        } ${className}`}
      >
        {/* Thanh cầm kéo nhẹ trên mobile (Drag handle indicator) */}
        <div className="w-12 h-1.5 bg-[#E9ECEA] rounded-full mx-auto mt-2.5 sm:hidden" />

        {/* Header với nút đóng */}
        <div className="px-5 pt-3 pb-2 flex items-center justify-between border-b border-[#E9ECEA]/60">
          <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider">
            Chi tiết món ăn
          </span>
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="w-8 h-8 rounded-full bg-[#F7F8F7] hover:bg-[#E9ECEA] flex items-center justify-center text-[#727B77] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Đóng chi tiết món"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Vùng nội dung cuộn được */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 scrollbar-thin">
          {/* Ảnh món ăn lớn hoặc Placeholder */}
          <div className="relative w-full aspect-video rounded-2xl bg-[#F7F8F7] border border-[#E9ECEA] overflow-hidden flex items-center justify-center">
            {item.imageUrl ? (
              <Image
                src={item.imageUrl}
                alt={item.name}
                fill
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-[#727B77]">
                <div className="w-14 h-14 rounded-2xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shadow-xs">
                  <Coffee className="w-8 h-8" aria-hidden="true" />
                </div>
                <span className="text-xs font-medium text-[#727B77] mt-2">
                  Phở Việt QR · Món ngon
                </span>
              </div>
            )}

            {/* Badge hết hàng nếu có */}
            {!isAvailableOverall && (
              <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#B42318] text-white uppercase tracking-wider shadow-sm">
                  {isVariantsMode && activeVariants.length === 0
                    ? "Tạm hết các size hôm nay"
                    : "Tạm hết món hôm nay"}
                </span>
              </div>
            )}
          </div>

          {/* Tiêu đề, giá và mô tả */}
          <div>
            <div className="flex items-start justify-between gap-3">
              <h2
                id={titleId}
                className="text-lg sm:text-xl font-bold text-[#1D2522] leading-snug"
              >
                {item.name}
              </h2>
              <span className="text-base sm:text-lg font-bold text-[#1D725E] flex-shrink-0">
                {isVariantsMode && selectedVariant
                  ? `${new Intl.NumberFormat("vi-VN").format(selectedVariant.priceVnd)} đ`
                  : priceInfo.displayPrice}
              </span>
            </div>

            {item.description && (
              <p
                id={descId}
                className="text-xs sm:text-sm text-[#727B77] mt-1.5 leading-relaxed"
              >
                {item.description}
              </p>
            )}
          </div>

          {/* ===================================================================
              VÙNG CHỌN SIZE BẮT BUỘC (Chỉ render khi món ở chế độ variants)
             =================================================================== */}
          {isVariantsMode && (
            <div className="space-y-2.5 pt-2 border-t border-[#E9ECEA]">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#1D725E]" />
                  <h3 className="text-xs font-bold text-[#1D2522] uppercase tracking-wider">
                    Chọn size <span className="text-[#B42318]">*</span>
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-[#1D725E] bg-[#E8F4F0] px-2 py-0.5 rounded-md">
                  Bắt buộc chọn 1 size
                </span>
              </div>

              {activeVariants.length === 0 ? (
                <div className="p-3.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318] text-center">
                  Món này hiện chưa có size nào đang mở bán.
                </div>
              ) : (
                <div
                  className="space-y-2"
                  role="radiogroup"
                  aria-label={`Chọn size cho món ${item.name}`}
                >
                  {variants.map((v) => {
                    const isSelected = selectedVariantId === v.id;
                    const isVarActive = v.isActive !== false;
                    const formattedVariantPrice =
                      new Intl.NumberFormat("vi-VN").format(v.priceVnd) + " đ";

                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={!isVarActive}
                        onClick={() => {
                          if (isVarActive) {
                            setSelectedVariantId(v.id);
                            setActionError(null);
                          }
                        }}
                        aria-label={`${v.name}, giá ${formattedVariantPrice}${!isVarActive ? ", hết size" : ""}`}
                        className={`w-full p-3.5 rounded-xl border flex items-center justify-between text-left transition-all ${
                          !isVarActive
                            ? "bg-[#F7F8F7] border-[#E9ECEA] opacity-50 cursor-not-allowed"
                            : isSelected
                              ? "bg-[#E8F4F0]/70 border-[#1D725E] text-[#1D2522] ring-1 ring-[#1D725E] shadow-2xs"
                              : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] hover:bg-[#FAFBFB] text-[#1D2522]"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Radio indicator */}
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors ${
                              isSelected
                                ? "border-[#1D725E] bg-[#1D725E]"
                                : "border-[#CBD5E1] bg-white"
                            }`}
                          >
                            {isSelected && (
                              <div className="w-2 h-2 rounded-full bg-white" />
                            )}
                          </div>

                          <div className="min-w-0 inline-flex gap-1 items-center">
                            <span className="text-sm font-semibold inline-block truncate">
                              {v.name}
                            </span>
                            {v.isDefault && (
                              <span className="text-[10px] text-[#727B77]">
                                (Mặc định)
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          <span className="text-sm font-bold text-[#1D725E]">
                            {formattedVariantPrice}
                          </span>
                          {!isVarActive && (
                            <span className="text-[10px] text-[#B42318] bg-[#FEF3F2] px-1.5 py-0.5 rounded font-medium">
                              Hết size
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Danh sách Tùy chọn món (Options - Toppings / Phụ phí) */}
          {availableOptions.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#E9ECEA]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-[#1D2522] uppercase tracking-wider">
                  Tùy chọn thêm
                </h3>
                <span className="text-[11px] text-[#727B77]">Tùy chọn</span>
              </div>

              <div
                className="space-y-2"
                role="group"
                aria-label="Danh sách tùy chọn kèm theo"
              >
                {availableOptions.map((option) => {
                  const isChecked = selectedOptionIds.has(option.id);
                  const isOptAvailable = option.available;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={!isOptAvailable}
                      onClick={() => handleToggleOption(option)}
                      role="checkbox"
                      aria-checked={isChecked}
                      className={`w-full p-3 rounded-xl border flex items-center justify-between text-left transition-all ${
                        !isOptAvailable
                          ? "bg-[#F7F8F7] border-[#E9ECEA] opacity-50 cursor-not-allowed"
                          : isChecked
                            ? "bg-[#E8F4F0]/60 border-[#35977D] text-[#1D2522]"
                            : "bg-white border-[#E9ECEA] hover:border-[#C6E7DC] text-[#1D2522]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Checkbox vuông bo tròn */}
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 transition-colors ${
                            isChecked
                              ? "bg-[#1D725E] text-white"
                              : "border border-[#CBD5E1] bg-white"
                          }`}
                        >
                          {isChecked && (
                            <Check
                              className="w-3.5 h-3.5 stroke-[3]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="text-xs sm:text-sm font-medium truncate">
                          {option.name}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                        <span className="text-xs font-semibold text-[#1D725E]">
                          {option.priceDeltaVnd > 0
                            ? `+${new Intl.NumberFormat("vi-VN").format(option.priceDeltaVnd)} đ`
                            : "Miễn phí"}
                        </span>
                        {!isOptAvailable && (
                          <span className="text-[10px] text-[#B42318] bg-[#FEF3F2] px-1.5 py-0.5 rounded">
                            Hết
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Ô nhập ghi chú món ăn */}
          <div className="space-y-1.5 pt-2 border-t border-[#E9ECEA]">
            <div className="flex items-center justify-between">
              <label
                htmlFor="item-note-input"
                className="text-xs font-bold text-[#1D2522] uppercase tracking-wider"
              >
                Ghi chú cho món ăn
              </label>
              <span className="text-[11px] text-[#727B77]">
                {note.length}/500
              </span>
            </div>
            <textarea
              id="item-note-input"
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 500))}
              placeholder="Ví dụ: ít đường, 70% đá, không hành..."
              rows={2}
              className="w-full p-3 bg-[#F7F8F7] border border-[#E9ECEA] rounded-xl text-xs text-[#1D2522] placeholder-[#727B77] focus:outline-none focus:ring-2 focus:ring-[#35977D] focus:bg-white transition-all resize-none"
            />
          </div>

          {/* Bộ điều khiển số lượng (Quantity Selector) */}
          <div className="flex items-center justify-between pt-2 border-t border-[#E9ECEA]">
            <div>
              <span className="text-xs font-bold text-[#1D2522] block uppercase tracking-wider">
                Số lượng
              </span>
              <span className="text-[11px] text-[#727B77]">
                Tối đa 99 phần mỗi lượt
              </span>
            </div>

            <div className="flex items-center gap-3 bg-[#F7F8F7] border border-[#E9ECEA] rounded-xl p-1">
              <button
                type="button"
                disabled={quantity <= 1 || !isAvailableOverall}
                onClick={() => setQuantity((prev) => Math.max(1, prev - 1))}
                className="w-8 h-8 rounded-lg bg-white border border-[#E9ECEA] flex items-center justify-center text-[#1D2522] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F7F8F7] transition-colors focus:outline-none"
                aria-label="Giảm 1 phần"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <span className="w-7 text-center text-sm font-bold text-[#1D2522]">
                {quantity}
              </span>

              <button
                type="button"
                disabled={quantity >= 99 || !isAvailableOverall}
                onClick={() => setQuantity((prev) => Math.min(99, prev + 1))}
                className="w-8 h-8 rounded-lg bg-white border border-[#E9ECEA] flex items-center justify-center text-[#1D2522] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F7F8F7] transition-colors focus:outline-none"
                aria-label="Tăng 1 phần"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Chú thích giá tạm tính minh bạch */}
          <div className="p-3 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-start gap-2 text-[11px] text-[#727B77]">
            <Info
              className="w-3.5 h-3.5 text-[#35977D] flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              Giá hiển thị là giá tạm tính tại thời điểm xem menu. Giá chính xác
              sẽ được máy chủ xác thực khi gửi đơn hàng.
            </span>
          </div>

          {/* Cảnh báo bàn chưa xác nhận nếu có */}
          {!isTableVerified && !isTakeaway && (
            <div className="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] flex items-start gap-2 text-xs text-[#8A4D00]">
              <AlertCircle
                className="w-4 h-4 text-[#8A4D00] flex-shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Món sẽ được thêm vào giỏ hàng. Bạn cần xác thực mã phiên bàn
                trước khi gửi đơn đặt món.
              </span>
            </div>
          )}
        </div>

        {/* Footer: Tổng tiền tạm tính & Nút hành động */}
        <div className="p-4 bg-white border-t border-[#E9ECEA] space-y-2">
          {actionError && (
            <div className="p-2.5 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] flex items-center gap-2 text-xs text-[#B42318]">
              <AlertCircle
                className="w-4 h-4 text-[#B42318] flex-shrink-0"
                aria-hidden="true"
              />
              <span>{actionError}</span>
            </div>
          )}

          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-[#727B77]">Tổng tạm tính:</span>
            <span className="text-base font-bold text-[#1D2522]">
              {new Intl.NumberFormat("vi-VN").format(previewTotalVnd)} đ
            </span>
          </div>

          <button
            type="button"
            disabled={
              !isAvailableOverall ||
              !canAddToCart ||
              isAddedFeedback ||
              !isVariantSelectionValid
            }
            onClick={handleConfirmSelect}
            className={`w-full h-12 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
              isAddedFeedback
                ? "bg-[#1D725E] text-white"
                : !isAvailableOverall
                  ? "bg-[#F1F3F2] text-[#A0A8A5] cursor-not-allowed"
                  : !isVariantSelectionValid
                    ? "bg-[#FEF6EE] border border-[#F9DBAF] text-[#B54708] cursor-not-allowed"
                    : !canAddToCart
                      ? "bg-[#FAFBFB] border border-[#E9ECEA] text-[#727B77] cursor-not-allowed"
                      : "bg-[#1D725E] hover:bg-[#165B4B] active:scale-95 text-white"
            }`}
          >
            {isAddedFeedback ? (
              <>
                <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                <span>Đã thêm vào giỏ hàng!</span>
              </>
            ) : !isAvailableOverall ? (
              <span>
                {isVariantsMode && activeVariants.length === 0
                  ? "Món chưa có size đang bán"
                  : "Món ăn hiện đã hết hàng"}
              </span>
            ) : !isVariantSelectionValid ? (
              <span>Vui lòng chọn size trước khi thêm</span>
            ) : !canAddToCart ? (
              <span>Cần xác nhận bàn để chọn món</span>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>
                  Thêm vào giỏ ·{" "}
                  {new Intl.NumberFormat("vi-VN").format(previewTotalVnd)} đ
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
