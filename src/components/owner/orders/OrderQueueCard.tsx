"use client";

import React, { useMemo } from "react";
import {
  Clock,
  MapPin,
  ShoppingBag,
  AlertTriangle,
  Loader2,
  PackageCheck,
} from "lucide-react";
import type {
  KitchenStation,
  OrderSummary,
  OrderDetail,
} from "../../../../docs/contracts/types";
import { OwnerStatusBadge } from "../OwnerStatusBadge";
import { Badge } from "@/components/ui";
import { isPaymentReviewRequired } from "@/lib/validations/orders";
import { formatVndPrice } from "@/lib/format/currency";
import { formatReceivedAt } from "./order-time";
import { resolveOrderCancellationEligibility } from "./order-cancellation-types";

export interface OrderQueueCardProps {
  order: OrderSummary | OrderDetail;
  isSelected: boolean;
  isLoading?: boolean;
  isActionPending?: boolean;
  pendingActionOrderId?: string | null;
  onSelect?: () => void;
  onSelectOrder?: (orderId: string) => void;
  onCompleteOrder?: (order: OrderSummary | OrderDetail) => void | Promise<void>;
  onServeItems?: (
    order: OrderSummary | OrderDetail,
    target: { itemIds?: string[]; station?: KitchenStation },
  ) => void | Promise<void>;
  onCancelOrder?: (order: OrderSummary | OrderDetail) => void | Promise<void>;
  showFullReceivedAt?: boolean;
  className?: string;
}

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
 * OrderQueueCard — Thẻ đơn hàng trực quan trên điện thoại nhân viên & POS:
 * - Hiển thị trực tiếp danh sách tên món + số lượng + ghi chú ngay trên thẻ (không ẩn trong modal).
 * - Tách nhóm "Đồ ăn" vs "Đồ uống (Dì 2)" để bưng nước ra trước mà không phải đợi phở, kèm đánh dấu từng món.
 * - Nút 1 chạm "Đã lên món" + nút "Hủy đơn" ngay trên thẻ cho đơn tại bàn đang xử lý.
 */
const OrderQueueCardComponent: React.FC<OrderQueueCardProps> = ({
  order,
  isSelected,
  isLoading = false,
  isActionPending = false,
  pendingActionOrderId = null,
  onSelect,
  onSelectOrder,
  onCompleteOrder,
  onCancelOrder,
  showFullReceivedAt = false,
  className = "",
}) => {
  const handleSelect = () => {
    if (onSelectOrder) {
      onSelectOrder(order.id);
    } else {
      onSelect?.();
    }
  };

  const isDineIn = order.type === "dine_in";
  const isHeld = isPaymentReviewRequired(order);
  const formattedTotal = formatVndPrice(order.totalVnd);
  const isActiveDineIn =
    isDineIn &&
    (order.status === "preparing" ||
      order.status === "accepted" ||
      order.status === "ready");
  const isThisOrderPending =
    isActionPending && pendingActionOrderId === order.id;

  const canCancelDineIn = useMemo(
    () => isDineIn && resolveOrderCancellationEligibility(order).canCancel,
    [isDineIn, order],
  );

  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const receivedAt = order.acceptedAt || order.createdAt;
  const timeLabel = showFullReceivedAt
    ? formatReceivedAt(receivedAt)
    : formatTimeAgo(receivedAt);

  const selectedCls = isSelected
    ? "border-[#35977D] bg-[#E8F4F0]/35"
    : "border-slate-200/80 bg-white hover:border-slate-300";

  return (
    <article
      onClick={handleSelect}
      className={`cursor-pointer rounded-xl border p-3 md:p-3.5 shadow-none transition-all flex flex-col justify-between gap-2.5 select-none min-w-0 max-w-full overflow-hidden ${selectedCls} ${
        isLoading ? "animate-pulse" : ""
      } ${className}`}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleSelect();
        }
      }}
      aria-label={`Đơn hàng ${ticketDisplay}, ${
        isDineIn ? order.table?.label || "Bàn phục vụ" : "Mang đi"
      }, trạng thái ${order.statusLabel}`}
      aria-pressed={isSelected}
    >
      {/* Hàng 1: Số bàn / Mã đơn + Trạng thái */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          {isDineIn ? (
            <Badge
              variant="brand"
              size="md"
              icon={<MapPin className="w-3.5 h-3.5" aria-hidden="true" />}
              className="max-w-full font-bold"
            >
              <span className="truncate">
                {order.table?.label || "Tại bàn"}
              </span>
            </Badge>
          ) : (
            <Badge
              variant="neutral"
              size="sm"
              icon={
                <ShoppingBag
                  className="w-3 h-3 text-slate-500"
                  aria-hidden="true"
                />
              }
            >
              Mang đi
            </Badge>
          )}

          <span className="text-xs md:text-sm font-semibold text-slate-500 leading-snug tabular-nums tracking-tight">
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

          {"cashPaymentRequested" in order && order.cashPaymentRequested && (
            <Badge variant="neutral" size="sm">
              Tiền mặt
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isHeld &&
            order.status !== "payment_exception" &&
            (order.status as string) !== "exception" && (
              <Badge
                variant="error"
                size="sm"
                icon={
                  <AlertTriangle
                    className="w-3 h-3 shrink-0"
                    aria-hidden="true"
                  />
                }
              >
                Cần đối soát
              </Badge>
            )}
          <OwnerStatusBadge status={order.status} orderType={order.type} />
        </div>
      </div>

      {/* Hàng 3: Thời gian & Tổng tiền + Nút 1 chạm "Đã lên món" & "Hủy đơn" */}
      <div className="pt-2 border-t border-slate-100 space-y-2">
        <div className="flex items-center justify-between text-xs">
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
      </div>
    </article>
  );
};

export const OrderQueueCard = React.memo(OrderQueueCardComponent);
