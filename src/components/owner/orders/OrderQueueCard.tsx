"use client";

import React from "react";
import {
  Clock,
  MapPin,
  ShoppingBag,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import type {
  OrderSummary,
  OrderDetail,
} from "../../../../docs/contracts/types";
import { OwnerStatusBadge } from "../OwnerStatusBadge";
import { isPaymentReviewRequired } from "@/lib/validations/orders";
import { formatReceivedAt } from "./order-time";

export interface OrderQueueCardProps {
  order: OrderSummary | OrderDetail;
  isSelected: boolean;
  isLoading?: boolean;
  onSelect: () => void;
  showFullReceivedAt?: boolean;
  className?: string;
}

/**
 * Tính toán thời gian tương đối từ ISO timestamp (vd: "2 phút trước", "15:30")
 * Tuyệt đối không dựng timer giả hay ước tính thời gian chế biến không có từ API.
 */
function formatTimeAgo(isoString?: string | null): string {
  if (!isoString) return "Vừa nhận";
  try {
    const timestamp = new Date(isoString).getTime();
    if (Number.isNaN(timestamp)) return "Vừa nhận";

    const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (diffSec < 60) return "Vừa nhận";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} phút trước`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour} giờ trước`;

    return new Date(isoString).toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Vừa nhận";
  }
}

/**
 * OrderQueueCard — Thẻ đơn hàng trong hàng đợi POS của Chủ quán theo chuẩn thiết kế mới:
 * - Hàng trên: Mã đơn ticket lớn, huy hiệu Bàn/Mang đi, huy hiệu trạng thái chính thức.
 * - Hộp tóm tắt món ăn (nền xám nhẹ): Cho phép nhân viên quét nhanh danh sách món không cần click xem chi tiết.
 * - Hàng dưới: Thời gian tiếp nhận và tổng tiền VNĐ nổi bật.
 * - Tuyệt đối tuân thủ FIFO: Không có nút claim riêng lẻ trên thẻ.
 */
export const OrderQueueCard: React.FC<OrderQueueCardProps> = ({
  order,
  isSelected,
  isLoading = false,
  onSelect,
  showFullReceivedAt = false,
  className = "",
}) => {
  const isDineIn = order.type === "dine_in";
  const isHeld = isPaymentReviewRequired(order);
  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  // Hiển thị ticketNo nếu có, nếu null hiển thị 6 ký tự ID
  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const receivedAt = order.acceptedAt || order.createdAt;
  const timeLabel = showFullReceivedAt
    ? formatReceivedAt(receivedAt)
    : formatTimeAgo(receivedAt);

  // Nếu là OrderDetail thì có lines, OrderSummary thì chỉ có itemCount
  const lines =
    "lines" in order && Array.isArray(order.lines) ? order.lines : null;

  const itemSummary =
    lines && lines.length > 0
      ? lines.map((l) => `${l.quantity}× ${l.name}`).join(", ")
      : null;

  const selectedCls = isSelected
    ? "border-[#1B6B56] bg-[#E8F5F0]/50"
    : "border-slate-200/80 bg-white hover:border-slate-300";

  return (
    <article
      onClick={onSelect}
      className={`cursor-pointer rounded-xl border p-3 md:p-3.5 shadow-none transition-all flex flex-col justify-between gap-2.5 select-none ${selectedCls} ${
        isLoading ? "animate-pulse" : ""
      } ${className}`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      aria-label={`Đơn hàng ${ticketDisplay}, ${
        isDineIn ? order.table?.label || "Bàn phục vụ" : "Mang đi"
      }, trạng thái ${order.statusLabel}`}
      aria-pressed={isSelected}
    >
      {/* Hàng 1: Mã đơn + Vị trí + Trạng thái */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <span className="text-sm md:text-base font-semibold text-slate-900 leading-snug tabular-nums tracking-tight">
            {ticketDisplay}
          </span>

          {isLoading && (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700"
              title="Đang tải dữ liệu..."
            >
              <Loader2
                className="w-3.5 h-3.5 animate-spin"
                aria-hidden="true"
              />
            </span>
          )}

          {/* Huy hiệu loại đơn: Bàn hoặc Mang đi — Nhãn phụ trung tính xám nhẹ không viền */}
          {isDineIn ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border-0 text-[11px] font-medium leading-none">
              <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
              <span className="truncate">
                {order.table?.label || "Tại bàn"}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border-0 text-[11px] font-medium leading-none">
              <ShoppingBag className="w-3 h-3 text-slate-400" aria-hidden="true" />
              <span>Mang đi</span>
            </span>
          )}

          {"cashPaymentRequested" in order && order.cashPaymentRequested && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium leading-none bg-slate-100 text-slate-600 border-0">
              <span className="whitespace-nowrap">Tiền mặt</span>
            </span>
          )}
        </div>

        {/* Trạng thái đơn từ API hoặc cảnh báo cần đối soát */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isHeld &&
            order.status !== "payment_exception" &&
            (order.status as string) !== "exception" && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium leading-none bg-rose-50 text-rose-600 border-0">
                <AlertTriangle
                  className="w-3 h-3 shrink-0"
                  aria-hidden="true"
                />
                <span>Cần đối soát</span>
              </span>
            )}
          <OwnerStatusBadge status={order.status} />
        </div>
      </div>

      {/* Hộp tóm tắt món ăn (Nền nhẹ để nhân viên quét nhanh không cần click) */}
      <div className="text-xs text-slate-700">
        {itemSummary ? (
          <p className="line-clamp-2 leading-relaxed font-medium">
            {itemSummary}
          </p>
        ) : (
          <p className="font-semibold text-slate-800">
            Tổng số: <span className="tabular-nums">{order.itemCount}</span> phần món
          </p>
        )}
      </div>

      {/* Hàng 3: Thời gian & Tổng tiền */}
      <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
        <span className="inline-flex items-center gap-1 text-slate-400">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {showFullReceivedAt &&
              (order.acceptedAt ? "Tiếp nhận: " : "Tạo lúc: ")}
            {timeLabel}
          </span>
        </span>

        <span className="font-bold text-slate-900 text-sm md:text-base tabular-nums">
          {formattedTotal}
        </span>
      </div>
    </article>
  );
};
