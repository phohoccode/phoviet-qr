"use client";

/**
 * CART LINE ITEM COMPONENT — QR Ordering Minimal MVP
 * Mã công việc: P2-G03
 *
 * Hiển thị chi tiết 1 dòng món trong giỏ hàng:
 * - Ảnh thumbnail 64x64px hoặc placeholder sắc nét
 * - Tên món, đơn giá cơ bản và tổng tiền dòng (tạm tính VND)
 * - Danh sách tùy chọn đi kèm (+X.000 đ) và ghi chú đặc biệt
 * - Bộ điều khiển số lượng (- / số lượng / +) đạt touch target >= 44px
 * - Nút chỉnh sửa tùy chọn & nút xóa món trực quan
 * - Cảnh báo trạng thái: Hết hàng, Giá thay đổi, Tùy chọn không hợp lệ
 */

import React from "react";
import Image from "next/image";
import {
  Plus,
  Minus,
  Trash2,
  Edit2,
  Coffee,
  AlertCircle,
  AlertTriangle,
} from "lucide-react";
import {
  CustomerCartItem,
  calculateLineTotalVnd,
  calculateUnitPriceVnd,
} from "./types";
import { Badge } from "@/components/ui";
import { formatVndNumber, formatVndPrice } from "@/lib/format/currency";
import { isOptimizableImageUrl } from "@/lib/format/image-url";

interface CartLineItemProps {
  item: CustomerCartItem;
  onUpdateQuantity: (lineId: string, delta: number) => void;
  onRemove?: (lineId: string) => void;
  onEdit?: (item: CustomerCartItem) => void;
  disabled?: boolean;
  className?: string;
}

export const CartLineItem: React.FC<CartLineItemProps> = ({
  item,
  onUpdateQuantity,
  onEdit,
  disabled = false,
  className = "",
}) => {
  const unitPriceVnd = calculateUnitPriceVnd(
    item.basePriceVnd,
    item.selectedOptions,
  );
  const lineTotalVnd = calculateLineTotalVnd(
    item.basePriceVnd,
    item.selectedOptions,
    item.quantity,
  );

  const formattedUnitPrice = formatVndPrice(unitPriceVnd);
  const formattedLineTotal = formatVndPrice(lineTotalVnd);

  const isUnavailable = !item.available;
  const hasActualPriceChange =
    Boolean(item.priceChanged) &&
    item.proposedUnitPriceVnd !== null &&
    item.proposedUnitPriceVnd !== undefined &&
    item.proposedUnitPriceVnd !== unitPriceVnd;
  const hasInvalidOptions = (item.invalidOptionIds?.length || 0) > 0;

  return (
    <div
      className={`px-4 py-3.5 transition-colors ${
        isUnavailable
          ? "bg-[#FEF3F2]/40"
          : hasActualPriceChange
            ? "bg-[#FFFAEB]/30"
            : "bg-white"
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        {/* Ảnh thumbnail món hoặc placeholder */}
        <div className="relative w-16 h-16 rounded-xl bg-[#F7F8F7] overflow-hidden flex items-center justify-center shrink-0">
          {item.imageUrl ? (
            <Image
              src={item.imageUrl}
              alt={item.name}
              width={64}
              height={64}
              sizes="64px"
              loading="lazy"
              className={`object-cover w-full h-full ${isUnavailable ? "grayscale opacity-60" : ""}`}
              unoptimized={!isOptimizableImageUrl(item.imageUrl)}
            />
          ) : (
            <Coffee
              className={`w-6 h-6 ${isUnavailable ? "text-[#A0A8A5]" : "text-[#35977D]"}`}
              aria-hidden="true"
            />
          )}

          {/* Badge hết hàng chèn trên ảnh */}
          {isUnavailable && (
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-0.5">
              <Badge variant="error" size="xs" className="px-1 py-0.5 text-[9px]">
                Hết hàng
              </Badge>
            </div>
          )}
        </div>

        {/* Nội dung thông tin món */}
        <div className="flex-1 min-w-0">
          <h4
            className={`text-sm font-bold leading-tight ${
              isUnavailable ? "text-[#727B77] line-through" : "text-[#1D2522]"
            }`}
          >
            <span>{item.name}</span>
            {item.variantName && (
              <Badge variant="brand" size="xs" className="ml-1.5 align-middle">
                {item.variantName}
              </Badge>
            )}
          </h4>

          {/* Đơn vị giá 1 phần */}
          <p className="text-xs font-semibold text-[#1D725E] mt-0.5">
            {formattedUnitPrice}
          </p>

          {/* Danh sách tùy chọn đã chọn */}
          {item.selectedOptions.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {item.selectedOptions.map((opt) => (
                <Badge key={opt.id} variant="neutral" size="xs">
                  <span>{opt.name}</span>
                  {opt.priceDeltaVnd > 0 && (
                    <span className="text-[#1D725E] font-medium ml-1">
                      +{formatVndNumber(opt.priceDeltaVnd)} đ
                    </span>
                  )}
                </Badge>
              ))}
            </div>
          )}

          {/* Ghi chú món ăn nếu có */}
          {item.note && (
            <p className="text-xs text-[#55605C] italic mt-1.5 pl-2 border-l-2 border-[#35977D] line-clamp-2">
              &ldquo;{item.note}&rdquo;
            </p>
          )}

          {/* Cảnh báo lỗi trạng thái */}
          {isUnavailable && (
            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[#B42318]">
              <AlertCircle
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Món ăn hiện đã hết hàng. Vui lòng xóa món để tiếp tục.
              </span>
            </div>
          )}

          {hasActualPriceChange && item.proposedUnitPriceVnd != null && (
            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-[#B54708]">
              <AlertTriangle
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Giá mới: {formatVndPrice(item.proposedUnitPriceVnd)}
              </span>
            </div>
          )}

          {hasInvalidOptions && (
            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[#B54708]">
              <AlertTriangle
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>Một số tùy chọn đã ngừng phục vụ.</span>
            </div>
          )}
        </div>
      </div>

      {/* Dải dưới: Bộ điều khiển số lượng, nút sửa tùy chọn và tổng tiền dòng */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
        {/* Nút sửa tùy chọn / ghi chú */}
        {onEdit && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onEdit(item)}
            className="h-11 px-3 rounded-xl text-xs font-semibold text-[#1D725E] bg-[#E8F4F0] border border-[#C6E7DC] hover:bg-[#D5ECE4] flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label={`Chỉnh sửa tùy chọn và ghi chú cho ${item.name}`}
          >
            <Edit2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sửa</span>
          </button>
        )}

        {/* Bộ điều khiển số lượng cao bằng nút Sửa (44px) đạt chuẩn touch target */}
        <div className="h-11 flex items-center gap-0.5 bg-[#F1F4F2] border border-[#DDE3E0] rounded-xl p-0.5 shrink-0">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onUpdateQuantity(item.lineId, -1)}
            className={`w-9 min-[360px]:w-10 h-full rounded-[9px] bg-white border flex items-center justify-center active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
              item.quantity === 1
                ? "border-[#FECDCA] text-[#B42318] hover:bg-[#FEF3F2]"
                : "border-[#DDE3E0] text-[#1D2522] hover:bg-[#E8F4F0] hover:border-[#C6E7DC]"
            }`}
            title={item.quantity === 1 ? "Xóa món khỏi giỏ" : "Giảm 1 phần"}
            aria-label={`Giảm số lượng ${item.name}`}
          >
            {item.quantity === 1 ? (
              <Trash2 className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Minus className="w-4 h-4" strokeWidth={2.25} aria-hidden="true" />
            )}
          </button>

          <span
            className="w-8 text-center text-xs font-extrabold text-[#1D2522] tabular-nums select-none"
            aria-label={`Số lượng hiện tại: ${item.quantity}`}
          >
            {item.quantity}
          </span>

          <button
            type="button"
            disabled={disabled || item.quantity >= 99 || isUnavailable}
            onClick={() => onUpdateQuantity(item.lineId, 1)}
            className="w-9 min-[360px]:w-10 h-full rounded-[9px] bg-[#E8F4F0] border border-[#C6E7DC] flex items-center justify-center text-[#1D725E] hover:bg-[#D5ECE4] active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            title="Tăng 1 phần (tối đa 99 phần)"
            aria-label={`Tăng số lượng ${item.name}`}
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>

        {/* Thành tiền dòng */}
        <div className="text-right shrink-0 ml-auto">
          <span className="text-[10px] text-[#727B77] block leading-none">
            Thành tiền
          </span>
          <span className="text-sm font-bold text-[#1D2522] tracking-tight whitespace-nowrap tabular-nums">
            {formattedLineTotal}
          </span>
        </div>
      </div>
    </div>
  );
};
