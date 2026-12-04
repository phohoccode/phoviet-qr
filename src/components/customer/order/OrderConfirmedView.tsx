"use client";

/**
 * ORDER CONFIRMED VIEW — QR Ordering Minimal MVP (P3-G01)
 *
 * Màn hình xác nhận đặt món thành công sau khi API trả 201 Created:
 * - Hiển thị số thứ tự phiếu lớn (#028), tên bàn, trạng thái "Chờ làm / Đã nhận đơn".
 * - Hiển thị tổng tiền chốt từ máy chủ (totalVnd) và thời gian quán nhận đơn.
 * - Nhắc nhở thanh toán tại bàn khi xong bữa; tuyệt đối không yêu cầu trả trước hay hiện QR thanh toán.
 * - Hai nút hành động chính: "Theo dõi tiến độ đơn" và "Gọi thêm món" (quay lại menu với giỏ mới).
 */

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  UtensilsCrossed,
  ArrowRight,
  PlusCircle,
  Info,
  ShoppingBag,
} from "lucide-react";
import type { OrderDetail } from "@contracts";
import { ORDER_STATUS_LABELS } from "@contracts";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { Badge } from "@/components/ui";
import {
  saveActiveOrderSummary,
  type ActiveOrderSummary,
} from "./active-order-storage";

export interface OrderConfirmedViewProps {
  order: OrderDetail;
  qrCode: string;
  tableLabel?: string;
  onTrackOrder?: (orderId: string) => void;
  onOrderMore?: () => void;
  className?: string;
}

export const OrderConfirmedView: React.FC<OrderConfirmedViewProps> = ({
  order,
  qrCode,
  tableLabel = "Bàn",
  onTrackOrder,
  onOrderMore,
  className = "",
}) => {
  const router = useRouter();

  // Đồng bộ lưu trữ và broadcast ngay khi màn hình xác nhận đơn hiển thị
  useEffect(() => {
    if (order && order.payment.kind !== "owner_cash") {
      const summary: ActiveOrderSummary = {
        id: order.id,
        ticketNo: order.ticketNo ?? 0,
        status: order.status,
        itemCount: order.itemCount,
        totalVnd: order.totalVnd,
        tableLabel: order.table ? order.table.label : tableLabel,
        updatedAt: new Date().toISOString(),
      };
      saveActiveOrderSummary(summary, qrCode);
    }
  }, [order, qrCode, tableLabel]);

  const formattedTicketNo =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  const orderTime = order.acceptedAt || order.createdAt;
  const formattedTime = orderTime
    ? new Date(orderTime).toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      }) +
      ", " +
      new Date(orderTime).toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
      })
    : "";

  const statusText = ORDER_STATUS_LABELS[order.status] || "Đã nhận đơn";

  const handleTrackClick = () => {
    if (onTrackOrder) {
      onTrackOrder(order.id);
    } else {
      router.push(
        `/order/${encodeURIComponent(order.id)}?qrCode=${encodeURIComponent(qrCode)}`,
      );
    }
  };

  return (
    <div
      className={`flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-white ${className}`}
    >
      {/* Vùng cuộn nội dung (Flat UI trên nền trắng) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#E9ECEA]">
        {/* ===================================================================
            1. Header Thành Công
           =================================================================== */}
        <div className="text-center px-4 pt-5 pb-4 space-y-2">
          <div className="w-14 h-14 rounded-full bg-[#E8F4F0] text-[#1D725E] mx-auto flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>

          <h2 className="text-lg sm:text-xl font-bold text-[#1D2522] tracking-tight">
            Đặt món thành công!
          </h2>
          <p className="text-xs text-[#55605C] max-w-xs mx-auto leading-relaxed">
            Quán đã nhận đơn và chuẩn bị chế biến món cho bạn.
          </p>
        </div>

        {/* ===================================================================
            2. Số phiếu & Thông tin nhận món (Flat UI)
           =================================================================== */}
        <div className="px-4 py-3.5 space-y-3">
          {/* Hàng trên: Số phiếu & Trạng thái */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-[#55605C] uppercase tracking-wider block">
                Số phiếu
              </span>
              <span className="text-3xl font-extrabold text-[#1D725E] tracking-tight tabular-nums">
                {formattedTicketNo}
              </span>
            </div>

            <div className="text-right">
              <Badge
                variant="brand"
                size="md"
                icon={<Clock className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />}
                className="gap-1.5"
              >
                {statusText}
              </Badge>
              {formattedTime && (
                <p className="text-[11px] text-[#55605C] mt-1">
                  {formattedTime}
                </p>
              )}
            </div>
          </div>

          {/* Thông tin bàn & hình thức */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-[#F7F8F7]">
              <span className="text-[#55605C] block text-[11px]">
                {order.type === "takeaway" ? "Địa điểm nhận:" : "Bàn phục vụ:"}
              </span>
              <span className="font-bold text-[#1D2522] text-sm mt-0.5 block">
                {order.type === "takeaway"
                  ? "Quầy nhận món"
                  : order.table?.label || tableLabel}
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#F7F8F7]">
              <span className="text-[#55605C] block text-[11px]">
                Hình thức:
              </span>
              <span className="font-bold text-[#1D725E] text-sm mt-0.5 flex items-center gap-1">
                {order.type === "takeaway" ? (
                  <>
                    <ShoppingBag
                      className="w-3.5 h-3.5 text-[#026AA2]"
                      aria-hidden="true"
                    />
                    <span className="text-[#026AA2]">Mang đi</span>
                  </>
                ) : (
                  <>
                    <UtensilsCrossed
                      className="w-3.5 h-3.5"
                      aria-hidden="true"
                    />
                    <span>Tại bàn</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* ===================================================================
            3. Chi tiết các món trong đơn & Tổng tiền
           =================================================================== */}
        <div className="px-4 py-3.5 space-y-3">
          <div className="space-y-2">
            <span className="text-xs font-bold text-[#55605C] uppercase tracking-wider block">
              Món trong đơn ({order.itemCount} phần)
            </span>

            <div className="divide-y divide-[#E9ECEA]/70">
              {order.lines.map((line) => (
                <div
                  key={line.id}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="w-5 h-5 rounded-md bg-[#F7F8F7] text-[11px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
                        {line.quantity}×
                      </span>
                      <p className="text-xs font-bold text-[#1D2522] truncate">
                        {formatOrderLineVariantLabel(
                          line.name,
                          line.variantName,
                        )}
                      </p>
                    </div>

                    {line.options.length > 0 && (
                      <p className="text-[11px] text-[#55605C] mt-0.5 pl-6">
                        {line.options.map((o) => o.name).join(", ")}
                      </p>
                    )}

                    {line.note && (
                      <p className="text-[11px] text-[#55605C] italic mt-0.5 pl-6">
                        Ghi chú: {line.note}
                      </p>
                    )}
                  </div>

                  <span className="text-xs font-semibold text-[#1D2522] tabular-nums shrink-0 pt-0.5">
                    {new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd)} đ
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Tổng tiền chốt từ máy chủ */}
          <div className="pt-3 border-t border-[#E9ECEA] flex items-center justify-between">
            <span className="text-xs font-bold text-[#1D2522]">
              Tổng cộng:
            </span>
            <span className="text-base font-extrabold text-[#1D725E] tabular-nums">
              {formattedTotal}
            </span>
          </div>

          {/* Chú thích thanh toán Dine-in / Takeaway minh bạch */}
          <div className="p-3 rounded-xl bg-[#F7F8F7] flex items-start gap-2 text-[11px] text-[#55605C]">
            <Info
              className="w-4 h-4 text-[#35977D] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              {order.payment.kind === "owner_cash"
                ? "Đã xác nhận thu tiền mặt tại quầy. Bếp đang chuẩn bị món cho bạn."
                : order.type === "takeaway"
                  ? "Đơn mang đi đã thanh toán xong và chuyển đến bếp. Vui lòng theo dõi số phiếu để nhận món tại quầy."
                  : "Bạn thanh toán tại bàn hoặc quầy thu ngân khi dùng xong bữa."}
            </span>
          </div>
        </div>
      </div>

      {/* ===================================================================
          3. Khung Nút Hành Động Đáy (Footer CTAs)
         =================================================================== */}
      <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E9ECEA] space-y-2 shrink-0">
        <button
          type="button"
          onClick={handleTrackClick}
          className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          aria-label="Theo dõi tiến độ đơn hàng"
        >
          <span>Theo dõi tiến độ đơn</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>

        {onOrderMore && (
          <button
            type="button"
            onClick={onOrderMore}
            className="w-full h-11 rounded-xl text-xs sm:text-sm font-bold bg-[#FAFBFB] hover:bg-[#E8F4F0] text-[#1D725E] border border-[#E9ECEA] flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Gọi thêm món"
          >
            <PlusCircle className="w-4 h-4" aria-hidden="true" />
            <span>Gọi thêm món</span>
          </button>
        )}
      </div>
    </div>
  );
};
