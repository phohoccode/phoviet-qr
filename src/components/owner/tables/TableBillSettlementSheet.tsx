"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import {
  X,
  Receipt,
  KeyRound,
  UtensilsCrossed,
  Clock,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Loader2,
  Banknote,
  Building2,
  ArrowRight,
} from "lucide-react";
import type { OwnerTableBillSettlementProps } from "./billing-types";
import type { TableBillView } from "../../customer/bill/types";
import { CloseEmptySessionDialog } from "./CloseEmptySessionDialog";
import { selectOwnerBill } from "./owner-bill-selector";
import { useTableCheckoutActions } from "./use-table-checkout-actions";
import { useTablePinActions } from "./use-table-pin-actions";
import { useTableSessionCloseActions } from "./use-table-session-close-actions";
import { TableBillOrderBreakdown } from "./TableBillOrderBreakdown";
import { TableBillPinPanel } from "./TableBillPinPanel";
import { TablePinRotationDialog, TableReleaseDialog, TableSettlementDialog } from "./TableBillDialogs";
import { useScrollLock } from "@/hooks/use-scroll-lock";

/**
 * TableBillSettlementSheet — Hộp thoại Hóa đơn & Chốt tiền Bàn cho Chủ quán (Phase 5).
 * Tích hợp trực tiếp trong Tab Bàn (không thêm tab thứ 5, không tạo trang thu ngân riêng):
 * 1. Hóa đơn chi tiết: xem các lượt gọi món (tickets), món, qty, snapshot price, options, line total.
 * 2. Tổng hóa đơn: hiển thị số tiền VND lớn từ API bill thật (totalVnd), không tự tính từ menu.
 * 3. Chặn chốt tiền khi còn đơn chưa hoàn tất (outstandingOrders > 0 hoặc canSettle=false).
 * 4. Luồng chốt tiền an toàn:
 *    - Chốt hóa đơn -> chuyển sang checkout_pending (khách bị khóa gọi thêm).
 *    - Hủy chốt -> quay lại open (khách được gọi thêm).
 *    - Chọn phương thức: Tiền mặt hoặc Chuyển khoản (chủ quán tự xác nhận).
 *    - Dialog xác nhận thu tiền với ghi chú: "Chỉ xác nhận khi đã nhận đủ tiền".
 *    - Đóng phiên: hiển thị Đã thanh toán, khóa mọi thao tác thu tiền lần 2.
 * 5. Giữ nguyên 100% tính năng quản lý PIN 6 số và mã QR từ Phase 2.
 */
export const TableBillSettlementSheet: React.FC<
  OwnerTableBillSettlementProps
> = ({
  table,
  bill: billProp,
  qrCode,
  isOpen,
  onClose,
  isLoadingBill = false,
  billErrorMessage = null,
  onRefreshBill,
  onBeginCheckout,
  onCancelCheckout,
  onConfirmSettlement,
  onCloseSession,
  onNavigateToOrders,
  onRevealPin,
  onRotatePin,
  onSessionUpdated,
  onTableSessionClosed,
  onEndEmptySession,
  initialTab = "billing",
}) => {
  // Khóa cuộn trang khi mở TableBillSettlementSheet (Drawer)
  useScrollLock(isOpen);

  const [activeTab, setActiveTab] = useState<"billing" | "pin">(initialTab);
  const [isClosing, setIsClosing] = useState(false);
  const [collapsedTickets, setCollapsedTickets] = useState<
    Record<string, boolean>
  >({});

  const session = table.session;
  const isOccupied = session !== null;

  // Local bill state sau khi thực hiện action (begin/cancel/settle)
  const [actionBill, setActionBill] = useState<TableBillView | null>(null);

  // Ưu tiên snapshot mới nhất: Nếu billProp từ GET có version cao hơn hoặc có cập nhật hoàn tất món
  const localBill = useMemo(
    () => selectOwnerBill(actionBill, billProp, session?.id),
    [actionBill, billProp, session?.id],
  );

  const {
    selectedMethod,
    setSelectedMethod,
    showConfirmSettlement,
    setShowConfirmSettlement,
    isAcknowledged,
    setIsAcknowledged,
    isSubmittingCheckout,
    isSubmittingCancel,
    isSubmittingSettle,
    actionError,
    setActionError,
    handleBeginCheckout,
    handleCancelCheckout,
    handleConfirmSettlement,
  } = useTableCheckoutActions({
    table,
    localBill,
    setActionBill,
    onBeginCheckout,
    onCancelCheckout,
    onConfirmSettlement,
    onRefreshBill,
  });
  const {
    revealedPin,
    setRevealedPin,
    isRevealing,
    revealError,
    copiedPin,
    showRotateConfirm,
    setShowRotateConfirm,
    isRotating,
    rotateError,
    handleRevealPin,
    handleCopyPin,
    handleRotatePin,
  } = useTablePinActions({ table, onRevealPin, onRotatePin, onSessionUpdated });

  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleAnimatedClose = useCallback(() => {
    if (isClosing) return;
    setRevealedPin(null);
    setActionBill(null);
    setIsAcknowledged(false);
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      onClose();
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }, [isClosing, onClose, setRevealedPin, setIsAcknowledged]);

  const {
    showConfirmEndEmpty,
    setShowConfirmEndEmpty,
    isSubmittingEndEmpty,
    endEmptyError,
    setEndEmptyError,
    isSubmittingClose,
    showConfirmClose,
    setShowConfirmClose,
    handleCloseSession,
    handleEndEmptySession,
  } = useTableSessionCloseActions({
    table,
    localBill,
    setActionBill,
    setActionError,
    handleAnimatedClose,
    onCloseSession,
    onEndEmptySession,
    onTableSessionClosed,
    onRefreshBill,
  });

  // Dọn sạch PIN khỏi RAM khi đóng hoặc unmount
  useEffect(() => {
    return () => {
      setRevealedPin(null);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [setRevealedPin]);

  // Hỗ trợ phím Escape đóng subdialog hoặc đóng sheet (A11y C9)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showConfirmEndEmpty) {
          setShowConfirmEndEmpty(false);
        } else if (showConfirmClose) {
          setShowConfirmClose(false);
        } else if (showConfirmSettlement) {
          setShowConfirmSettlement(false);
        } else if (showRotateConfirm) {
          setShowRotateConfirm(false);
        } else if (
          !isSubmittingCheckout &&
          !isSubmittingCancel &&
          !isSubmittingSettle &&
          !isSubmittingClose &&
          !isSubmittingEndEmpty
        ) {
          handleAnimatedClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    isOpen,
    showConfirmEndEmpty,
    showConfirmClose,
    showConfirmSettlement,
    showRotateConfirm,
    isSubmittingCheckout,
    isSubmittingCancel,
    isSubmittingSettle,
    isSubmittingClose,
    isSubmittingEndEmpty,
    handleAnimatedClose,
    setShowConfirmClose,
    setShowConfirmEndEmpty,
    setShowConfirmSettlement,
    setShowRotateConfirm,
  ]);

  const toggleTicketCollapse = (orderId: string) => {
    setCollapsedTickets((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  // Xác định trạng thái phiên hiện tại (ưu tiên localBill, fallback session)
  const currentStatus = localBill?.session.status || session?.status || "open";
  const isCheckoutPending = currentStatus === "checkout_pending";
  const isClosed = currentStatus === "closed";
  const isPaid =
    localBill?.session.paymentStatus === "paid" ||
    session?.paymentStatus === "paid" ||
    isClosed;
  const hasOrders =
    (localBill?.orders && localBill.orders.length > 0) ||
    (session?.orderCount && session.orderCount > 0);
  const outstandingCount = localBill?.outstandingOrders ?? 0;
  const canSettleBackend = localBill
    ? localBill.canSettle
    : outstandingCount === 0;

  const totalVnd = localBill?.totalVnd ?? session?.totalVnd ?? 0;
  const formattedTotal = new Intl.NumberFormat("vi-VN").format(totalVnd) + " đ";

  const openedAtDate = session?.openedAt ? new Date(session.openedAt) : null;
  const formattedOpenedAt =
    openedAtDate && !isNaN(openedAtDate.getTime())
      ? `${openedAtDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`
      : "—";

  if (!isOpen) return null;

  return (
    <>
      <div
        className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex sm:justify-end items-end sm:items-stretch ${
          isClosing
            ? "animate-dialog-backdrop-out"
            : "animate-dialog-backdrop-in"
        }`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="owner-table-bill-title"
        onClick={handleAnimatedClose}
      >
        <div
          className={`w-full sm:max-w-xl h-[94vh] sm:h-full bg-slate-50 rounded-t-3xl sm:rounded-none sm:rounded-l-3xl shadow-2xl border-t sm:border-t-0 sm:border-l border-slate-200 flex flex-col overflow-hidden pointer-events-auto ${
            isClosing
              ? "animate-sheet-slide-down sm:animate-drawer-out"
              : "animate-sheet-slide-up sm:animate-drawer-in"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* ===================================================================
              1. Header Chi Tiết Bàn & Pill Navigation
             =================================================================== */}
          <div className="p-4 md:p-5 bg-white border-b border-slate-100 shrink-0 z-20 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-slate-100 text-[#1B6B56] flex items-center justify-center shrink-0 shadow-none">
                  <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2
                      id="owner-table-bill-title"
                      className="text-base font-semibold text-slate-900"
                    >
                      {table.label}
                    </h2>
                    {isClosed ? (
                      <span className="px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-slate-100 text-slate-600 border-0">
                        Đã đóng phiên
                      </span>
                    ) : isPaid ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-emerald-500/10 text-[#1B6B56] border-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#1B6B56] shrink-0" />
                        Đã thanh toán · Chờ giải phóng
                      </span>
                    ) : isCheckoutPending ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-rose-500/10 text-rose-600 border-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        Đang thanh toán
                      </span>
                    ) : isOccupied ? (
                      (localBill?.session.pinState ?? session?.pinState) ===
                      "expired" ? (
                        hasOrders ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-rose-500/10 text-rose-600 border-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                            Phiên đã hết hạn · Chưa thanh toán
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-amber-500/10 text-amber-700 border-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                            Phiên đã hết hạn · 0 món
                          </span>
                        )
                      ) : !hasOrders ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-amber-500/10 text-amber-700 border-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                          Đang mở · Chưa có món
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-[#1B6B56]/10 text-[#1B6B56] border-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#1B6B56] shrink-0" />
                          Đang phục vụ
                        </span>
                      )
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-slate-100 text-slate-500 border-0">
                        Bàn trống
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-normal text-slate-500 mt-0.5">
                    Mở lúc {formattedOpenedAt} · Mã bàn: {table.id.slice(0, 8)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {onRefreshBill && (
                  <button
                    type="button"
                    onClick={() => {
                      setActionBill(null);
                      void onRefreshBill();
                    }}
                    disabled={isLoadingBill}
                    className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-50 text-slate-500 flex items-center justify-center transition-colors disabled:opacity-50"
                    aria-label="Tải lại hóa đơn"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${isLoadingBill ? "animate-spin text-[#1B6B56]" : ""}`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleAnimatedClose}
                  className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-50 text-slate-500 flex items-center justify-center transition-colors"
                  aria-label="Đóng chi tiết bàn"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Pill Navigation chuyển đổi giữa Hóa đơn và Mã PIN/QR */}
            <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/60 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("billing")}
                className={`flex-1 h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === "billing"
                    ? "bg-white text-[#1B6B56] font-semibold shadow-none"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Hóa đơn & Chốt tiền</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("pin")}
                className={`flex-1 h-9 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === "pin"
                    ? "bg-white text-[#1B6B56] font-semibold shadow-none"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Mã PIN & QR Bàn</span>
              </button>
            </div>
          </div>

          {/* ===================================================================
              2. Vùng Cuộn Nội Dung Chính (Scrollable Body)
             =================================================================== */}
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 overscroll-contain">
            {activeTab === "billing" ? (
              <>
                {/* Lỗi tải hóa đơn bàn nếu có */}
                {billErrorMessage && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-start gap-2.5 animate-dialog-card-in">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-bold">Lỗi tải hóa đơn bàn</p>
                      <p className="text-[11px] mt-0.5 leading-relaxed">
                        {billErrorMessage}
                      </p>
                    </div>
                  </div>
                )}

                {/* Thông báo lỗi thao tác nếu có */}
                {actionError && (
                  <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-start justify-between gap-2.5 animate-dialog-card-in">
                    <div className="flex items-start gap-2.5 flex-1 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Lưu ý thao tác</p>
                        <p className="text-[11px] mt-0.5 leading-relaxed">
                          {actionError}
                        </p>
                      </div>
                    </div>
                    {onRefreshBill && (
                      <button
                        type="button"
                        onClick={onRefreshBill}
                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold shrink-0 transition-colors shadow-2xs"
                      >
                        Tải lại
                      </button>
                    )}
                  </div>
                )}

                {/* Banner khi phiên đã thanh toán nhưng chưa giải phóng bàn */}
                {isPaid && !isClosed && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 animate-dialog-card-in">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <h4 className="text-xs font-bold text-emerald-700">
                        Đã xác nhận thu tiền thành công
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed pl-6">
                      Đã xác nhận thu tiền ({formattedTotal}). Bàn vẫn đang được
                      giữ cho phiên này. Bấm &quot;Giải phóng bàn (Đóng
                      phiên)&quot; khi khách rời bàn để mở cho lượt khách tiếp
                      theo.
                    </p>
                  </div>
                )}

                {/* Banner cảnh báo khi phiên đang ở trạng thái checkout_pending nhưng chưa thanh toán */}
                {isCheckoutPending && !isPaid && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2 animate-dialog-card-in">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <h4 className="text-xs font-bold text-rose-600">
                        Bàn đang trong quá trình thanh toán
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed pl-6">
                      Thiết bị của khách đã bị khóa gọi thêm món. Hãy kiểm tra
                      các món đã phục vụ đủ và xác nhận phương thức thu tiền bên
                      dưới.
                    </p>
                  </div>
                )}

                {/* Banner khi phiên đã thanh toán hoàn tất */}
                {isClosed && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5 animate-dialog-card-in">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <h4 className="text-xs font-bold text-emerald-700">
                        Phiên bàn đã thanh toán thành công
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed pl-6">
                      {localBill?.settledAt
                        ? `Xác nhận lúc ${new Date(localBill.settledAt).toLocaleTimeString("vi-VN")} qua hình thức ${
                            localBill.paymentMethod === "bank_transfer"
                              ? "Chuyển khoản"
                              : "Tiền mặt"
                          }.`
                        : "Bàn đã đóng phiên phục vụ."}
                    </p>
                  </div>
                )}

                {/* Cảnh báo món chưa hoàn tất phục vụ (outstanding orders) */}
                {outstandingCount > 0 && !isClosed && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 animate-dialog-card-in">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                        <h4 className="text-xs font-bold text-amber-700">
                          Còn {outstandingCount} đơn hàng chưa hoàn tất
                        </h4>
                      </div>
                      {onNavigateToOrders && (
                        <button
                          type="button"
                          onClick={() => {
                            handleAnimatedClose();
                            onNavigateToOrders();
                          }}
                          className="text-[11px] font-bold text-[#1B6B56] hover:underline flex items-center gap-1"
                        >
                          <span>Xem tab Đơn</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-amber-700 leading-relaxed pl-6">
                      Theo quy định an toàn, chủ quán cần hoàn tất hoặc xử lý
                      toàn bộ đơn của bàn tại tab Đơn hàng trước khi có thể xác
                      nhận thu tiền.
                    </p>
                  </div>
                )}

                <TableBillOrderBreakdown
                  bill={localBill}
                  isOccupied={isOccupied}
                  collapsedTickets={collapsedTickets}
                  toggleTicketCollapse={toggleTicketCollapse}
                />

                {/* ===================================================================
                    Thẻ Tổng Tiền Hóa Đơn & Phương Thức Thu Tiền
                   =================================================================== */}
                {isOccupied && (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-4 shadow-none">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">
                          Tổng hóa đơn phải thu
                        </span>
                        <span className="text-xs font-normal text-slate-400 mt-0.5 block">
                          Dựa trên hóa đơn từ hệ thống
                        </span>
                      </div>
                      <span className="text-2xl md:text-3xl font-bold tracking-tight text-[#1B6B56] leading-tight tabular-nums">
                        {formattedTotal}
                      </span>
                    </div>

                    {/* Lựa chọn phương thức thanh toán khi đang checkout_pending và chưa paid */}
                    {isCheckoutPending && !isPaid && (
                      <div className="pt-3 border-t border-slate-200/70 space-y-2">
                        <span className="text-xs font-semibold text-slate-900 block">
                          Phương thức thanh toán đã nhận:
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedMethod("cash")}
                            className={`h-11 rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
                              selectedMethod === "cash"
                                ? "bg-[#E8F5F0] border-[#1B6B56] text-[#1B6B56] shadow-none"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <Banknote className="w-4 h-4" />
                            <span>Tiền mặt</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedMethod("bank_transfer")}
                            className={`h-11 rounded-xl border flex items-center justify-center gap-2 text-sm font-semibold transition-all ${
                              selectedMethod === "bank_transfer"
                                ? "bg-[#E8F5F0] border-[#1B6B56] text-[#1B6B56] shadow-none"
                                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <Building2 className="w-4 h-4" />
                            <span>Chuyển khoản</span>
                          </button>
                        </div>
                        <p className="text-xs font-normal text-slate-500 italic leading-tight">
                          * Lưu ý: Chủ quán tự kiểm tra thực tế đã nhận tiền
                          trước khi xác nhận.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <TableBillPinPanel
                isOccupied={isOccupied}
                isCheckoutPending={isCheckoutPending}
                revealedPin={revealedPin}
                isRevealing={isRevealing}
                revealError={revealError}
                copiedPin={copiedPin}
                qrCode={qrCode}
                handleRevealPin={handleRevealPin}
                handleCopyPin={handleCopyPin}
                onHidePin={() => setRevealedPin(null)}
                onRequestPinRotation={() => setShowRotateConfirm(true)}
              />
            )}
          </div>

          {/* ===================================================================
              3. Footer Cố Định Chứa Các Nút Hành Động Chốt Tiền
             =================================================================== */}
          <div className="p-4 bg-white border-t border-slate-200 space-y-2 shrink-0 z-20 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            {activeTab === "billing" ? (
              <>
                {isClosed ? (
                  <button
                    type="button"
                    onClick={handleAnimatedClose}
                    className="w-full h-11 rounded-xl text-sm font-semibold bg-[#1B6B56] hover:bg-[#145343] text-white flex items-center justify-center gap-2 shadow-none transition-all"
                  >
                    <span>Hoàn tất & Đóng</span>
                  </button>
                ) : isPaid ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={isSubmittingClose}
                      onClick={() => setShowConfirmClose(true)}
                      className="w-full h-11 rounded-xl text-sm font-semibold bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-none transition-all disabled:opacity-50"
                    >
                      {isSubmittingClose ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang giải phóng bàn...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Hoàn tất & Giải phóng bàn</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : isCheckoutPending ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={isSubmittingSettle || !canSettleBackend}
                      onClick={() => setShowConfirmSettlement(true)}
                      className={`w-full h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all ${
                        !canSettleBackend
                          ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                          : "bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.99] text-white"
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Xác nhận đã thu {formattedTotal}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isSubmittingCancel}
                      onClick={handleCancelCheckout}
                      className="w-full h-11 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isSubmittingCancel ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang hủy chốt...</span>
                        </>
                      ) : (
                        <span>Tiếp tục nhận món / Hủy chốt</span>
                      )}
                    </button>
                  </div>
                ) : isOccupied ? (
                  !hasOrders ? (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEndEmptyError(null);
                          setShowConfirmEndEmpty(true);
                        }}
                        className="w-full h-11 rounded-xl text-sm font-semibold bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-none transition-all"
                      >
                        <Clock className="w-4 h-4" />
                        <span>
                          {(localBill?.session.pinState ??
                            session?.pinState) === "expired"
                            ? "Kết thúc phiên hết hạn (0 món)"
                            : "Kết thúc phiên trống (0 món)"}
                        </span>
                      </button>
                      <p className="text-[11px] text-center text-slate-500 italic">
                        Bàn chưa phát sinh đơn. Kết thúc phiên để thu hồi PIN và
                        mở phiên mới mà không cần thanh toán giả.
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSubmittingCheckout || outstandingCount > 0}
                      onClick={handleBeginCheckout}
                      className={`w-full h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all ${
                        outstandingCount > 0
                          ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                          : "bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.99] text-white"
                      }`}
                    >
                      {isSubmittingCheckout ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Đang chốt hóa đơn...</span>
                        </>
                      ) : (
                        <>
                          <Receipt className="w-4 h-4" />
                          <span>
                            {outstandingCount > 0
                              ? "Chưa thể chốt (còn đơn chưa hoàn tất)"
                              : "Chốt hóa đơn (Khóa gọi thêm)"}
                          </span>
                        </>
                      )}
                    </button>
                  )
                ) : null}
              </>
            ) : null}

            <button
              type="button"
              onClick={handleAnimatedClose}
              className="w-full h-10 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      {/* =======================================================================
          Dialog Xác Nhận Đã Thu Tiền (Chỉ xác nhận khi đã nhận đủ tiền)
         ======================================================================= */}
      {showConfirmSettlement && (
        <TableSettlementDialog
          tableLabel={table.label}
          isSubmittingSettle={isSubmittingSettle}
          formattedTotal={formattedTotal}
          selectedMethod={selectedMethod}
          isAcknowledged={isAcknowledged}
          setIsAcknowledged={setIsAcknowledged}
          onClose={() => setShowConfirmSettlement(false)}
          handleConfirmSettlement={handleConfirmSettlement}
        />
      )}

      {/* AlertDialog Tạo PIN mới (Phase 2) */}
      {showRotateConfirm && (
        <TablePinRotationDialog
          tableLabel={table.label}
          isRotating={isRotating}
          rotateError={rotateError}
          onClose={() => setShowRotateConfirm(false)}
          handleRotatePin={handleRotatePin}
        />
      )}

      {/* AlertDialog Hoàn tất & Giải phóng bàn */}
      {showConfirmClose && (
        <TableReleaseDialog
          tableLabel={table.label}
          isSubmittingClose={isSubmittingClose}
          actionError={actionError}
          onClose={() => setShowConfirmClose(false)}
          handleCloseSession={handleCloseSession}
        />
      )}
      {/* AlertDialog Kết thúc phiên bàn trống / hết hạn */}
      {showConfirmEndEmpty && (
        <CloseEmptySessionDialog
          isOpen={showConfirmEndEmpty}
          table={{
            id: table.id,
            label: table.label,
            active: table.active,
            updatedAt: "",
            qr: null,
            session: table.session
              ? {
                  ...table.session,
                  status: localBill?.session.status ?? table.session.status,
                  version: localBill?.session.version ?? table.session.version,
                  pinState:
                    localBill?.session.pinState ?? table.session.pinState,
                }
              : null,
          }}
          isSubmitting={isSubmittingEndEmpty}
          errorMessage={endEmptyError}
          onClose={() => {
            setShowConfirmEndEmpty(false);
            setEndEmptyError(null);
          }}
          onConfirm={handleEndEmptySession}
        />
      )}
    </>
  );
};
