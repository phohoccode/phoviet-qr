"use client";

import React, { useState } from "react";
import {
  X,
  Receipt,
  UtensilsCrossed,
  Clock,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  PlusCircle,
  Info,
  ShieldAlert,
} from "lucide-react";
import type { TableOrderingAccess } from "@contracts";
import type { TableBillView } from "./types";
import type { ConnectionViewState } from "@/components/realtime";
import { TableBillOpenOrders } from "./TableBillOpenOrders";
import { TableBillPaidReceipt } from "./TableBillPaidReceipt";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { Badge, Drawer } from "@/components/ui";

export interface TableBillSheetProps {
  isOpen: boolean;
  onClose: () => void;
  bill: TableBillView | null;
  isLoading?: boolean;
  isStale?: boolean;
  errorMessage?: string | null;
  errorCode?: string | null;
  isBlockedByApi?: boolean;
  onRefresh?: () => void;
  onOrderMore?: () => void;
  connectionState?: ConnectionViewState;
  onRetryConnection?: () => void;
  tableLabel?: string;
  storeName?: string;
  orderingAccess?: TableOrderingAccess;
  className?: string;
}

/**
 * Format thời gian thanh toán từ ISO timestamp sang định dạng tiếng Việt.
 */
export function formatSettledTime(isoString?: string | null): string {
  if (!isoString) return "";
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

/**
 * TableBillSheet — Hóa đơn theo bàn cho khách dùng tại bàn (Dine-in Session Bill).
 * Tiêu chuẩn Minimal Emerald POS (Phase 5 & Hotfix P5_HF01):
 * - Trước thanh toán: xem đầy đủ các lượt gọi món, tổng tiền tạm tính, khóa gọi thêm khi checkout_pending.
 * - Sau thanh toán (paid): chuyển sang màn hình Thanh toán thành công + Thẻ cảm ơn + Hóa đơn chi tiết.
 * - Hiển thị toast Sonner nổi đúng 1 lần khi chuyển sang trạng thái đã thanh toán.
 * - Xử lý an toàn khi mất quyền / hết hạn phiên: thông báo bảo mật riêng tư, không leak thông tin bàn khác.
 * - Không có nút bấm giả, không tự đánh dấu paid khi chưa có xác thực server.
 */
export const TableBillSheet: React.FC<TableBillSheetProps> = ({
  isOpen,
  onClose,
  bill,
  isLoading = false,
  isStale = false,
  errorMessage = null,
  errorCode = null,
  isBlockedByApi = false,
  onRefresh,
  onOrderMore,
  tableLabel,
  storeName,
  orderingAccess,
  className = "",
}) => {
  // Khóa cuộn trang khi mở TableBillSheet (Drawer)
  useScrollLock(isOpen);

  const [isClosing, setIsClosing] = useState(false);

  const [collapsedTickets, setCollapsedTickets] = useState<
    Record<string, boolean>
  >({});
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (!onRefresh || isManualRefreshing || isLoading) return;
    setIsManualRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => {
        setIsManualRefreshing(false);
      }, 600);
    }
  };

  const displayTable = bill?.table.label || tableLabel || "Bàn phục vụ";
  const sessionStatus = bill?.session.status;
  const isCheckoutPending = sessionStatus === "checkout_pending";
  const isClosed = sessionStatus === "closed";

  // Nhận diện trạng thái ĐÃ THANH TOÁN chính thức từ máy chủ
  const isPaid = Boolean(
    bill &&
    (bill.session.paymentStatus === "paid" ||
      (isClosed && Boolean(bill.settledAt))),
  );

  // Bàn đang mở (hoặc chờ xác nhận) nhưng khách chưa gọi đơn nào nên server chưa cấp bill
  const isEmptyUnclaimedBill = Boolean(
    !bill &&
      !isPaid &&
      (orderingAccess === "eligible_unclaimed" ||
        orderingAccess === "verification_required") &&
      (!errorCode || errorCode === "SESSION_REQUIRED"),
  );

  // Bàn chưa mở lượt phục vụ hoặc đã kết thúc mà không có hóa đơn/biên lai trên thiết bị
  const isUnopenedSessionBill = Boolean(
    !bill &&
      !isPaid &&
      orderingAccess === "session_closed" &&
      (!errorCode ||
        errorCode === "SESSION_REQUIRED" ||
        errorCode === "SESSION_EXPIRED"),
  );

  const isNoBillState = isEmptyUnclaimedBill || isUnopenedSessionBill;

  // Quyền truy cập bị từ chối / hết hạn mà chưa có hóa đơn thanh toán
  const isAccessDenied = Boolean(
    !isPaid &&
    !isNoBillState &&
    (errorCode === "SESSION_REQUIRED" ||
      errorCode === "SESSION_EXPIRED" ||
      errorCode === "FORBIDDEN" ||
      errorCode === "TABLE_IN_USE" ||
      errorCode === "RECEIPT_ACCESS_DENIED" ||
      errorCode === "RECEIPT_EXPIRED" ||
      errorCode === "GUEST_GRANT_EXPIRED"),
  );

  const canOrderMore = Boolean(
    (bill?.canAcceptMoreOrders || isEmptyUnclaimedBill) &&
      !isCheckoutPending &&
      !isClosed &&
      !isPaid &&
      !isUnopenedSessionBill,
  );

  const formattedTotal = bill
    ? new Intl.NumberFormat("vi-VN").format(bill.totalVnd) + " đ"
    : "0 đ";

  if (!isOpen) return null;

  const handleAnimatedClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    setTimeout(() => {
      onClose();
      setIsClosing(false);
    }, 180);
  };

  const toggleTicketCollapse = (orderId: string) => {
    setCollapsedTickets((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  return (
    <>
      {/* =====================================================================
          Sheet Backdrop & Container
         ===================================================================== */}
      <Drawer
        isClosing={isClosing}
        onClose={handleAnimatedClose}
        maxWidthClass="sm:max-w-md"
        surfaceClass="bg-white"
        borderColorClass="border-[#E9ECEA]"
        className={className}
        aria-labelledby="table-bill-title"
      >
        {/* =====================================================================
            1. Header Hóa Đơn Bàn / Thanh Toán Thành Công
           ===================================================================== */}
        <div className="p-4 bg-white border-b border-[#E9ECEA] flex items-center justify-between shrink-0 z-10 gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                isPaid
                  ? "bg-[#ECFDF3] text-[#027A48] border border-[#ABEFC6]"
                  : "bg-[#E8F4F0] text-[#1D725E]"
              }`}
            >
              {isPaid ? (
                <CheckCircle2
                  className="w-5 h-5 text-[#027A48]"
                  aria-hidden="true"
                />
              ) : (
                <Receipt className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="table-bill-title"
                  className="text-base font-bold text-[#1D2522] leading-tight"
                >
                  {isPaid ? "Hóa đơn đã thanh toán" : `Hóa đơn ${displayTable}`}
                </h2>
                {/* Badge trạng thái phiên */}
                {isPaid ? (
                  <Badge
                    variant="success"
                    size="xs"
                    icon={<CheckCircle2 className="w-3 h-3" />}
                    className="shrink-0"
                  >
                    Đã thanh toán
                  </Badge>
                ) : isCheckoutPending ? (
                  <Badge
                    variant="warning"
                    size="xs"
                    icon={<Clock className="w-3 h-3" />}
                    className="animate-pulse shrink-0"
                  >
                    Đang thanh toán
                  </Badge>
                ) : isUnopenedSessionBill ? (
                  <Badge
                    variant="neutral"
                    size="xs"
                    icon={<Clock className="w-3 h-3" />}
                    className="shrink-0"
                  >
                    Chưa mở bàn
                  </Badge>
                ) : isAccessDenied && !bill ? (
                  <Badge
                    variant="warning"
                    size="xs"
                    icon={<ShieldAlert className="w-3 h-3" />}
                    className="shrink-0"
                  >
                    Không khả dụng
                  </Badge>
                ) : isEmptyUnclaimedBill ? (
                  <Badge
                    variant="brand"
                    size="xs"
                    icon={<UtensilsCrossed className="w-3 h-3" />}
                    className="shrink-0"
                  >
                    Chưa gọi món
                  </Badge>
                ) : (
                  <Badge
                    variant="brand"
                    size="xs"
                    icon={<UtensilsCrossed className="w-3 h-3" />}
                    className="shrink-0"
                  >
                    Đang phục vụ
                  </Badge>
                )}
              </div>
              <p className="text-[11px] text-[#727B77] mt-0.5 truncate">
                {isPaid
                  ? `${displayTable}${storeName ? ` · ${storeName}` : ""}`
                  : isLoading && !bill
                    ? "Đang tải thông tin hóa đơn..."
                    : bill?.orders.length
                      ? `${bill.orders.length} lượt gọi món`
                      : "Chi tiết các lượt gọi món tại bàn"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onRefresh && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isLoading || isManualRefreshing}
                className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-[#F7F8F7] active:scale-95 text-[#727B77] hover:text-[#1D725E] flex items-center justify-center transition-all disabled:opacity-50"
                aria-label="Tải lại hóa đơn"
              >
                <RefreshCw
                  className={`w-4 h-4 ${
                    isLoading || isManualRefreshing
                      ? "animate-spin text-[#1D725E]"
                      : "transition-transform duration-300"
                  }`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={handleAnimatedClose}
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-[#F7F8F7] text-[#727B77] flex items-center justify-center transition-colors"
              aria-label="Đóng hóa đơn"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* =====================================================================
              2. Vùng Cuộn Nội Dung Hóa Đơn (Flat UI)
             ===================================================================== */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white"
          aria-busy={isLoading}
        >
          {/* -----------------------------------------------------------------
                A. Giao Diện ĐÃ THANH TOÁN (Paid Receipt & Thank-you Section)
               ----------------------------------------------------------------- */}
          {isPaid && bill ? (
            <div className="animate-dialog-card-in">
              {/* 1. Hero Thẻ Cảm Ơn (Flat tint) */}
              <div className="px-4 py-5 bg-[#ECFDF3]/60 border-b border-[#C6E7DC] text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6 text-[#027A48]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1D2522]">
                    Cảm ơn bạn đã dùng bữa!
                  </h3>
                  <p className="text-xs text-[#55605C] mt-0.5 leading-relaxed">
                    Hẹn gặp lại bạn lần sau.
                  </p>
                </div>
              </div>

              {/* 2. Cảnh báo mất kết nối mạng khi đang xem hóa đơn đã thanh toán */}
              {isStale && (
                <div className="px-4 pt-3">
                  <div className="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-xs text-[#8A4D00] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-4 h-4 text-[#B54708] shrink-0" />
                      <span className="font-semibold truncate">
                        Mất kết nối — Đang hiển thị hóa đơn đã lưu
                      </span>
                    </div>
                    {onRefresh && (
                      <button
                        type="button"
                        onClick={onRefresh}
                        className="px-2 py-0.5 rounded-lg bg-[#B54708] text-white text-[10px] font-bold shrink-0"
                      >
                        Thử lại
                      </button>
                    )}
                  </div>
                </div>
              )}

              <TableBillPaidReceipt
                bill={bill}
                displayTable={displayTable}
                formattedTotal={formattedTotal}
                settledTime={formatSettledTime(bill.settledAt) || "Vừa xong"}
              />
            </div>
          ) : isNoBillState ? (
            /* -----------------------------------------------------------------
                  B0. Bàn chưa có hóa đơn (chưa gọi món nào hoặc bàn chưa mở lượt)
                 ----------------------------------------------------------------- */
            <div className="px-6 py-12 bg-white text-center space-y-4 animate-dialog-card-in">
              <div className="w-14 h-14 rounded-2xl bg-[#F7F8F7] text-[#1D725E] mx-auto flex items-center justify-center border border-[#E9ECEA]">
                {isUnopenedSessionBill ? (
                  <Clock className="w-7 h-7 text-[#55605C]" />
                ) : (
                  <Receipt className="w-7 h-7" />
                )}
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1D2522]">
                  Chưa có hóa đơn cho bàn này
                </h3>
                <p className="text-xs text-[#55605C] mt-1.5 leading-relaxed max-w-xs mx-auto">
                  {isUnopenedSessionBill
                    ? "Bàn chưa mở lượt phục vụ hoặc chưa có món nào được gọi. Vui lòng nhờ nhân viên mở bàn để bắt đầu."
                    : "Bạn chưa gửi lượt gọi món nào. Hãy chọn món trong thực đơn để bắt đầu bữa ăn."}
                </p>
              </div>
            </div>
          ) : isAccessDenied && !bill ? (
            /* -----------------------------------------------------------------
                  B. Quyền Hóa Đơn Hết Hiệu Lực / Session Closed Không Có Receipt
                 ----------------------------------------------------------------- */
            <div className="px-6 py-12 bg-white text-center space-y-4 animate-dialog-card-in">
              <div className="w-14 h-14 rounded-2xl bg-[#FEF6EE] text-[#B54708] mx-auto flex items-center justify-center border border-[#F9DBAF]">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#1D2522]">
                  Không thể xem lại hóa đơn
                </h3>
                <p className="text-xs text-[#55605C] mt-1.5 leading-relaxed max-w-xs mx-auto">
                  Lượt phục vụ đã kết thúc hoặc hóa đơn không còn hiển thị trên
                  thiết bị này. Vui lòng liên hệ nhân viên để được hỗ trợ.
                </p>
              </div>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  className="px-4 py-2 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] text-xs font-bold text-[#1D2522] transition-colors"
                >
                  Thử tải lại
                </button>
              )}
            </div>
          ) : (
            /* -----------------------------------------------------------------
                  C. Giao Diện Phiên Bàn Bình Thường / Đang Chốt Thanh Toán (Flat UI)
                 ----------------------------------------------------------------- */
            <>
              {(isCheckoutPending || (isStale && bill) || (errorMessage && !isStale)) && (
                <div className="px-4 py-3 space-y-3 border-b border-[#E9ECEA]">
                  {/* Cảnh báo khi phiên đang chốt thanh toán (checkout_pending) */}
                  {isCheckoutPending && (
                    <div className="p-3.5 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] space-y-1.5 animate-dialog-card-in">
                      <div className="flex items-center gap-2">
                        <Clock
                          className="w-4 h-4 text-[#B54708] shrink-0 animate-spin"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs font-bold text-[#B54708]">
                          Quán đang chốt hóa đơn. Bạn tạm thời không thể gọi thêm
                          món.
                        </h3>
                      </div>
                      <p className="text-[11px] text-[#55605C] leading-relaxed pl-6">
                        Vui lòng chờ quầy xác nhận thanh toán. Danh sách món đã gọi
                        được giữ nguyên bên dưới.
                      </p>
                    </div>
                  )}

                  {/* Thông báo dữ liệu cũ chưa cập nhật khi mất kết nối mạng (chỉ cho open/checkout_pending) */}
                  {isStale && bill && (
                    <div className="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-xs text-[#8A4D00] flex items-center justify-between gap-2 animate-dialog-card-in">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-[#B54708] shrink-0" />
                        <span className="font-semibold truncate">
                          Mất kết nối — Đang hiển thị bản lưu gần nhất
                        </span>
                      </div>
                      {onRefresh && (
                        <button
                          type="button"
                          onClick={onRefresh}
                          className="px-2.5 py-1 rounded-lg bg-[#B54708] hover:bg-[#93370D] text-white text-[11px] font-bold shrink-0 transition-colors"
                        >
                          Thử lại
                        </button>
                      )}
                    </div>
                  )}

                  {/* Lỗi tải hóa đơn hoặc mạng */}
                  {errorMessage && !isStale && (
                    <div
                      className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-xs ${
                        isBlockedByApi
                          ? "bg-[#FEF6EE] border-[#F9DBAF] text-[#8A4D00]"
                          : "bg-[#FEF3F2] border-[#FECDCA] text-[#D92D20]"
                      }`}
                    >
                      <AlertCircle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isBlockedByApi ? "text-[#B54708]" : "text-[#D92D20]"
                        }`}
                      />
                      <div className="flex-1">
                        <p className="font-bold">
                          {isBlockedByApi
                            ? "Đang cập nhật hóa đơn"
                            : "Không thể tải thông tin hóa đơn"}
                        </p>
                        <p className="text-[11px] text-[#55605C] mt-0.5">
                          {errorMessage}
                        </p>
                        {onRefresh && (
                          <button
                            type="button"
                            onClick={onRefresh}
                            className="mt-2 text-xs font-bold underline hover:opacity-80"
                          >
                            Thử tải lại
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Skeleton loading Flat UI đồng bộ cấu trúc TableBillOpenOrders + Total */}
              {isLoading && !bill && (
                <div
                  className="animate-pulse motion-reduce:animate-none"
                  role="status"
                  aria-busy="true"
                  aria-label="Đang tải hóa đơn..."
                >
                  <span className="sr-only">Đang tải hóa đơn...</span>
                  <div className="px-4 py-2.5 border-b border-[#E9ECEA] bg-[#FAFBFB] flex items-center justify-between">
                    <div className="h-3.5 w-32 bg-[#E9ECEA] rounded" />
                    <div className="h-4 w-14 bg-[#E9ECEA]/70 rounded-full" />
                  </div>
                  <div className="divide-y divide-[#E9ECEA]">
                    <div className="px-4 py-3 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-[#F7F8F7] shrink-0" />
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <div className="h-3.5 w-20 bg-[#E9ECEA] rounded" />
                              <div className="h-4 w-16 bg-[#E8F4F0]/80 rounded-full" />
                            </div>
                            <div className="h-2.5 w-24 bg-[#F7F8F7] rounded" />
                          </div>
                        </div>
                        <div className="h-4 w-20 bg-[#E9ECEA] rounded" />
                      </div>
                      <div className="pl-8 space-y-2 pt-0.5">
                        <div className="flex items-center justify-between">
                          <div className="h-3 w-36 bg-[#F7F8F7] rounded" />
                          <div className="h-3 w-16 bg-[#F7F8F7] rounded" />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="h-3 w-28 bg-[#F7F8F7] rounded" />
                          <div className="h-3 w-14 bg-[#F7F8F7] rounded" />
                        </div>
                      </div>
                    </div>
                    <div className="px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-[#F7F8F7] shrink-0" />
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5">
                              <div className="h-3.5 w-20 bg-[#E9ECEA] rounded" />
                              <div className="h-4 w-16 bg-[#F7F8F7] rounded-full" />
                            </div>
                            <div className="h-2.5 w-24 bg-[#F7F8F7] rounded" />
                          </div>
                        </div>
                        <div className="h-4 w-20 bg-[#E9ECEA] rounded" />
                      </div>
                    </div>
                  </div>
                  <div className="bg-white border-t border-[#E9ECEA] px-4 py-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="space-y-1.5">
                        <div className="h-3.5 w-28 bg-[#E9ECEA] rounded" />
                        <div className="h-2.5 w-40 bg-[#F7F8F7] rounded" />
                      </div>
                      <div className="h-6 w-28 bg-[#E8F4F0] rounded-lg" />
                    </div>
                    <div className="h-11 w-full rounded-xl bg-[#F7F8F7]" />
                  </div>
                </div>
              )}

              <TableBillOpenOrders
                bill={bill}
                isLoading={isLoading}
                errorMessage={errorMessage}
                collapsedTickets={collapsedTickets}
                toggleTicketCollapse={toggleTicketCollapse}
              />

              {/* Tổng Hóa Đơn Tạm Tính (Flat UI) */}
              {bill && (
                <div className="bg-white border-t border-[#E9ECEA] px-4 py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#55605C] uppercase tracking-wider block">
                        Tổng hóa đơn bàn
                      </span>
                      <span className="text-[11px] text-[#727B77] mt-0.5 block">
                        Đã gồm tất cả các món đã gọi
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-lg sm:text-xl font-extrabold text-[#1D725E] tabular-nums block leading-tight">
                        {formattedTotal}
                      </span>
                    </div>
                  </div>

                  {/* Hướng dẫn thanh toán tại quầy */}
                  <div className="flex items-start gap-2 text-xs text-[#55605C] p-3 rounded-xl bg-[#F7F8F7]">
                    <Info
                      className="w-4 h-4 text-[#35977D] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <p className="text-[11px] text-[#55605C] leading-relaxed">
                      Khi dùng xong bữa, bạn vui lòng báo nhân viên hoặc đến
                      quầy thanh toán.
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* =====================================================================
              3. Footer Hành Động
             ===================================================================== */}
        <div className="p-4 bg-white border-t border-[#E9ECEA] space-y-2 shrink-0 z-10 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          {isPaid ? (
            <button
              type="button"
              onClick={handleAnimatedClose}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Hoàn tất</span>
            </button>
          ) : canOrderMore ? (
            <button
              type="button"
              onClick={() => {
                handleAnimatedClose();
                onOrderMore?.();
              }}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{isEmptyUnclaimedBill ? "Chọn món ngay" : "Gọi thêm món"}</span>
            </button>
          ) : isCheckoutPending ? (
            <div className="w-full h-12 rounded-xl text-xs sm:text-sm font-semibold bg-[#FEF6EE] border border-[#F9DBAF] text-[#B54708] flex items-center justify-center gap-2">
              <Clock className="w-4 h-4 animate-spin" />
              <span>Đang chờ xác nhận thanh toán…</span>
            </div>
          ) : isClosed ? (
            <div className="w-full h-12 rounded-xl text-xs sm:text-sm font-semibold bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>Lượt phục vụ đã kết thúc</span>
            </div>
          ) : null}

          {!isPaid && (
            <button
              type="button"
              onClick={handleAnimatedClose}
              className="w-full h-10 rounded-xl text-xs font-semibold text-[#55605C] hover:bg-[#F7F8F7] transition-colors"
            >
              Đóng
            </button>
          )}
        </div>
      </Drawer>
    </>
  );
};
