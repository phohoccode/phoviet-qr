"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  X,
  Clock,
  MapPin,
  ShoppingBag,
  Bell,
  PackageCheck,
  AlertCircle,
} from "lucide-react";
import type { OrderDetail } from "../../../docs/contracts/types";
import { OwnerStatusBadge } from "./OwnerStatusBadge";
import { useScrollLock } from "@/hooks/use-scroll-lock";

interface OrderDetailSheetProps {
  order: OrderDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onMarkReady?: (orderId: string) => void;
  onComplete?: (orderId: string) => void;
}

/**
 * OrderDetailSheet — Sheet/Dialog hiển thị chi tiết đơn hàng cho màn hình Mobile & Tablet (< lg).
 * Cho phép chủ quán xem toàn bộ món ăn, ghi chú, tổng tiền và thao tác trạng thái
 * mà không cần cuộn dọc dài ở đáy trang hoặc bị tràn ngang tại 375px.
 */
export const OrderDetailSheet: React.FC<OrderDetailSheetProps> = ({
  order,
  isOpen,
  onClose,
  onMarkReady,
  onComplete,
}) => {
  // Khóa cuộn trang khi mở OrderDetailSheet (Mobile Sheet / Drawer)
  useScrollLock(isOpen && Boolean(order));

  const [isClosing, setIsClosing] = useState(false);

  const handleAnimatedClose = useCallback(() => {
    setIsClosing((prev) => {
      if (prev) return prev;
      setTimeout(() => {
        onClose();
        setIsClosing(false);
      }, 180);
      return true;
    });
  }, [onClose]);

  // Lắng nghe phím Escape để đóng Sheet
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleAnimatedClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleAnimatedClose]);

  if (!isOpen || !order) return null;

  const isDineIn = order.type === "dine_in";
  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs lg:hidden ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-order-title"
      onClick={handleAnimatedClose}
    >
      {/* Container của Sheet */}
      <div
        className={`w-full sm:max-w-lg bg-white rounded-t-[24px] sm:rounded-2xl border border-slate-200/80 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-dialog-card-out"
            : "animate-sheet-slide-up sm:animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Sheet */}
        <div className="p-4 border-b border-slate-200/80 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3
              id="sheet-order-title"
              className="text-lg font-bold text-slate-900"
            >
              {order.ticketNo
                ? `#${String(order.ticketNo).padStart(3, "0")}`
                : "Đơn mới"}
            </h3>
            {isDineIn ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 border-0">
                <MapPin className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>{order.table?.label || "Tại bàn"}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-600 border-0">
                <ShoppingBag className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Mang đi</span>
              </span>
            )}
            <OwnerStatusBadge status={order.status} />
          </div>

          {/* Nút đóng */}
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56]"
            aria-label="Đóng bảng chi tiết đơn"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Thanh thông tin phụ: Giờ tạo & Trạng thái thanh toán */}
        <div className="px-4 py-2 bg-slate-100/60 border-b border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tạo lúc: {order.createdAt.substring(11, 16)}</span>
          </span>
          <OwnerStatusBadge status={order.payment.status} />
        </div>

        {/* Thân danh sách món ăn trong đơn */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Món cần chuẩn bị ({order.itemCount} phần)
          </h4>

          <div className="divide-y divide-slate-200">
            {order.lines.map((line) => {
              const formattedLineTotal =
                new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd) + " đ";

              return (
                <div key={line.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <span className="w-6 h-6 rounded bg-slate-100 text-slate-900 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                        {line.quantity}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-slate-900 leading-tight">
                          {line.name}
                        </p>
                        {line.options && line.options.length > 0 && (
                          <p className="text-xs text-slate-500 mt-0.5">
                            {line.options.map((o) => o.name).join(", ")}
                          </p>
                        )}
                        {line.note && (
                          <p className="text-xs text-[#8A4D00] bg-[#FEF6EE] px-2 py-0.5 rounded mt-1 inline-block">
                            Ghi chú: {line.note}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#1B6B56] shrink-0">
                      {formattedLineTotal}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ghi chú chung của khách */}
          {order.note && (
            <div className="mt-3 p-3 bg-[#FEF6EE] border border-[#F9DBAF] rounded-xl text-xs text-[#8A4D00]">
              <p className="font-semibold flex items-center gap-1 mb-0.5">
                <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ghi chú từ khách:</span>
              </p>
              <p>{order.note}</p>
            </div>
          )}
        </div>

        {/* Footer: Tổng tiền & Thao tác */}
        <div className="p-4 border-t border-slate-200/80 bg-slate-50 space-y-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500">Tổng cộng:</span>
            <span className="text-base font-extrabold text-slate-900">
              {formattedTotal}
            </span>
          </div>

          {/* Badge cảnh báo bản xem trước */}
          <div className="p-2.5 rounded-xl bg-slate-100 border-0 text-[11px] text-slate-600 text-center font-medium">
            Đơn đang được xử lý theo đúng thứ tự tiếp nhận
          </div>

          {/* Nút hành động theo trạng thái */}
          {order.status === "preparing" && (
            <button
              type="button"
              onClick={() => {
                onMarkReady?.(order.id);
                onClose();
              }}
              className="w-full h-11 bg-[#1B6B56] hover:bg-[#145343] text-white rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56]"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              <span>Đánh dấu sẵn sàng</span>
            </button>
          )}

          {order.status === "ready" && (
            <button
              type="button"
              onClick={() => {
                onComplete?.(order.id);
                onClose();
              }}
              className="w-full h-11 bg-[#1B6B56] hover:bg-[#145343] text-white rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56]"
            >
              <PackageCheck className="w-4 h-4" aria-hidden="true" />
              <span>
                {isDineIn
                  ? "Xác nhận đã phục vụ ra bàn"
                  : "Xác minh & Đã giao món"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
