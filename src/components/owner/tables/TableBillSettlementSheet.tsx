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
  CheckCircle2,
  RefreshCw,
  Loader2,
  Printer,
  Plus,
  ArrowRight,
} from "lucide-react";
import type { OwnerTableBillSettlementProps } from "./billing-types";
import type { TableBillView } from "../../customer/bill/types";
import { CloseEmptySessionDialog } from "./CloseEmptySessionDialog";
import { selectOwnerBill } from "./owner-bill-selector";
import {
  describeExternalBillUpdate,
  getBillSnapshotSignature,
  type BillSnapshotSignature,
} from "./table-settlement-caution";
import { buildPrintableReceiptData } from "./receipt-view-model";
import { useReceiptPrintSettings } from "./use-receipt-print-settings";
import { useTableCheckoutActions } from "./use-table-checkout-actions";
import { useTablePinActions } from "./use-table-pin-actions";
import { useTableSessionCloseActions } from "./use-table-session-close-actions";
import { TableBillOrderBreakdown } from "./TableBillOrderBreakdown";
import { TableBillPinPanel } from "./TableBillPinPanel";
import { TablePaymentMethodPanel } from "./TablePaymentMethodPanel";
import {
  TablePinRotationDialog,
  TableReleaseDialog,
  TableSettlementDialog,
} from "./TableBillDialogs";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { Drawer } from "@/components/ui";
import { iosToast } from "@/components/ui/Toast";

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
  bankTransferSettings,
  onNavigateToSettings,
  onPrintReceipt,
  onOpenAddOrder,
  onRevealPin,
  onRotatePin,
  onSessionUpdated,
  onTableSessionClosed,
  onEndEmptySession,
  onNotify,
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
  const [prevBillSnapshot, setPrevBillSnapshot] =
    useState<BillSnapshotSignature | null>(null);
  const [acknowledgedLocalSig, setAcknowledgedLocalSig] = useState<
    string | null
  >(null);
  const [liveUpdateNotice, setLiveUpdateNotice] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const lastNotifiedNoticeKeyRef = useRef<string | null>(null);

  // Ưu tiên snapshot mới nhất: Nếu billProp từ GET có version cao hơn hoặc có cập nhật hoàn tất món
  const localBill = useMemo(
    () => selectOwnerBill(actionBill, billProp, session?.id),
    [actionBill, billProp, session?.id],
  );

  const handleLocalBillMutation = useCallback((mutatedBill: TableBillView) => {
    const sig = getBillSnapshotSignature(mutatedBill);
    if (sig) {
      setAcknowledgedLocalSig(JSON.stringify(sig));
    }
    setLiveUpdateNotice(null);
  }, []);

  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);
  const {
    settings: printSettings,
    setAutoPrintAfterSettle,
    setPaperSize,
  } = useReceiptPrintSettings();

  const handlePrintCurrentBill = useCallback(
    (kind: "provisional" | "final") => {
      if (!localBill) return;
      const receipt = buildPrintableReceiptData({
        bill: localBill,
        kind,
        paymentMethod: kind === "final" ? localBill.paymentMethod : null,
      });
      onPrintReceipt?.(receipt);
    },
    [localBill, onPrintReceipt],
  );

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

  const handleAnimatedClose = useCallback(() => {
    if (isClosing) return;
    setRevealedPin(null);
    setActionBill(null);
    setLiveUpdateNotice(null);
    setIsClosing(true);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      onClose();
      setIsClosing(false);
      closeTimerRef.current = null;
    }, 180);
  }, [isClosing, onClose, setRevealedPin]);

  const {
    selectedMethod,
    setSelectedMethod,
    settlementIntent,
    cautionReasons,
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
    handleRequestConfirm,
    handleConfirmSettlement,
  } = useTableCheckoutActions({
    table,
    localBill,
    setActionBill,
    onBeginCheckout,
    onCancelCheckout,
    onConfirmSettlement,
    onCloseSession,
    onTableSessionClosed,
    onRefreshBill,
    onNotify,
    onLocalBillMutation: handleLocalBillMutation,
    handleAnimatedClose,
    onSettledSuccess: (settledBill, method) => {
      if (!printSettings.autoPrintAfterSettle) return;
      if (
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        !window.matchMedia("(min-width: 768px)").matches
      ) {
        return;
      }
      const receipt = buildPrintableReceiptData({
        bill: settledBill,
        kind: "final",
        paymentMethod: method,
      });
      onPrintReceipt?.(receipt);
    },
  });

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
    onNotify,
    onLocalBillMutation: handleLocalBillMutation,
  });

  // Phát hiện cập nhật từ phía khách hoặc bếp khi đang mở phiếu để làm mới dữ liệu sạch sẽ và tránh bấm nhầm.
  const currentBillSig = useMemo(
    () => getBillSnapshotSignature(localBill),
    [localBill],
  );
  const currentBillSigKey = currentBillSig
    ? JSON.stringify(currentBillSig)
    : null;
  const prevBillSigKey = prevBillSnapshot
    ? JSON.stringify(prevBillSnapshot)
    : null;

  if (currentBillSig && currentBillSigKey && currentBillSigKey !== prevBillSigKey) {
    setPrevBillSnapshot(currentBillSig);
    if (
      prevBillSnapshot &&
      prevBillSnapshot.sessionId === currentBillSig.sessionId &&
      acknowledgedLocalSig !== currentBillSigKey
    ) {
      const notice = describeExternalBillUpdate(prevBillSnapshot, localBill);
      if (notice) {
        setLiveUpdateNotice({ key: currentBillSigKey, message: notice });
        setShowConfirmSettlement(false);
        setShowConfirmClose(false);
        setIsAcknowledged(false);
        setActionError(null);
      }
    }
  } else if (!localBill && prevBillSnapshot) {
    setPrevBillSnapshot(null);
    setLiveUpdateNotice(null);
  }

  useEffect(() => {
    if (!liveUpdateNotice) return;
    if (lastNotifiedNoticeKeyRef.current === liveUpdateNotice.key) return;
    lastNotifiedNoticeKeyRef.current = liveUpdateNotice.key;
    if (onNotify) {
      onNotify("info", liveUpdateNotice.message);
    } else {
      iosToast.info(liveUpdateNotice.message);
    }
  }, [liveUpdateNotice, onNotify]);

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
  const hasOrders = Boolean(
    (localBill?.orders && localBill.orders.length > 0) ||
      (session?.orderCount && session.orderCount > 0),
  );
  const outstandingCount = localBill?.outstandingOrders ?? 0;
  const canSettleBackend = localBill
    ? localBill.session.status === "checkout_pending" &&
      localBill.session.paymentStatus !== "paid"
    : false;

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
      <Drawer
        isClosing={isClosing}
        onClose={handleAnimatedClose}
        maxWidthClass="sm:max-w-xl"
        surfaceClass="bg-slate-50"
        aria-labelledby="owner-table-bill-title"
      >
        {/* ===================================================================
            1. Header Chi Tiết Bàn & Pill Navigation
           =================================================================== */}
        <div className="p-4 md:p-5 bg-white border-b border-slate-100 shrink-0 z-20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0 shadow-none">
                <UtensilsCrossed className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center sm:gap-2 flex-wrap gap-1">
                  <h2
                    id="owner-table-bill-title"
                    className="text-base font-semibold text-slate-900"
                  >
                    {table.label}
                  </h2>
                  {/* {isClosed ? (
                    <Badge variant="neutral" size="md">
                      Đã đóng phiên
                    </Badge>
                  ) : isPaid ? (
                    <Badge
                      variant="brand"
                      size="md"
                      icon={
                        <CheckCircle2
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                      }
                    >
                      Đã thanh toán · Chờ giải phóng
                    </Badge>
                  ) : isCheckoutPending ? (
                    <Badge
                      variant="error"
                      size="md"
                      icon={
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      }
                    >
                      Đang thanh toán
                    </Badge>
                  ) : isOccupied ? (
                    (localBill?.session.pinState ?? session?.pinState) ===
                    "expired" ? (
                      hasOrders ? (
                        <Badge
                          variant="error"
                          size="md"
                          icon={
                            <AlertCircle
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          Phiên đã hết hạn · Chưa thanh toán
                        </Badge>
                      ) : (
                        <Badge
                          variant="warning"
                          size="md"
                          icon={
                            <AlertTriangle
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          Phiên đã hết hạn · 0 món
                        </Badge>
                      )
                    ) : !hasOrders ? (
                      <Badge
                        variant="warning"
                        size="md"
                        icon={
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        }
                      >
                        Đang mở · Chưa có món
                      </Badge>
                    ) : (
                      <Badge
                        variant="brand"
                        size="md"
                        icon={
                          <UtensilsCrossed
                            className="w-3.5 h-3.5"
                            aria-hidden="true"
                          />
                        }
                      >
                        Đang phục vụ
                      </Badge>
                    )
                  ) : (
                    <Badge variant="neutral" size="md">
                      Bàn trống
                    </Badge>
                  )} */}
                </div>
                <p className="text-xs font-normal text-slate-500 mt-0.5">
                  Mở lúc {formattedOpenedAt} · Mã bàn: {table.id.slice(0, 8)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {isOccupied &&
                currentStatus === "open" &&
                !isPaid &&
                onOpenAddOrder && (
                  <button
                    type="button"
                    onClick={onOpenAddOrder}
                    className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#E8F4F0] hover:bg-[#D3EDE4] text-[#1D725E] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Thêm món</span>
                  </button>
                )}
              {isOccupied && hasOrders && localBill && (
                <button
                  type="button"
                  onClick={() =>
                    handlePrintCurrentBill(isPaid ? "final" : "provisional")
                  }
                  disabled={isLoadingBill}
                  title={isPaid ? "In lại hóa đơn" : "In tạm tính"}
                  aria-label={isPaid ? "In lại hóa đơn" : "In tạm tính"}
                  className="hidden md:flex w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-50 text-slate-500 hover:text-[#35977D] items-center justify-center transition-colors disabled:opacity-50"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              {onRefreshBill && (
                <button
                  type="button"
                  onClick={() => {
                    setActionBill(null);
                    setLiveUpdateNotice(null);
                    void onRefreshBill();
                  }}
                  disabled={isLoadingBill}
                  className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-50 text-slate-500 flex items-center justify-center transition-colors disabled:opacity-50"
                  aria-label="Tải lại hóa đơn"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isLoadingBill ? "animate-spin text-[#35977D]" : ""}`}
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
                  ? "bg-white text-[#35977D] font-semibold shadow-none"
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
                  ? "bg-white text-[#35977D] font-semibold shadow-none"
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
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5 animate-dialog-card-in">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <h4 className="text-xs font-bold text-emerald-700">
                      Đã thu tiền ({formattedTotal}) · Đang giữ bàn
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed pl-6">
                    Khách đã thanh toán đầy đủ. Bấm &quot;Hoàn tất &amp; Giải
                    phóng bàn&quot; khi khách rời đi để đón lượt khách mới.
                  </p>
                </div>
              )}

              {/* Banner cảnh báo khi phiên đang ở trạng thái checkout_pending nhưng chưa thanh toán */}
              {isCheckoutPending && !isPaid && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5 animate-dialog-card-in">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-rose-600">
                      Bàn đang trong quá trình thanh toán
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    Thiết bị của khách đã bị khóa gọi thêm món. Kiểm tra các
                    lượt gọi, chọn phương thức bên dưới rồi xác nhận thu tiền.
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

              {/* Thông báo tự động hoàn tất món đang làm trên Kitchen khi thu ngân thanh toán bàn */}
              {outstandingCount > 0 && !isClosed && (
                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2 animate-dialog-card-in">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                      <h4 className="text-xs font-bold text-amber-700">
                        Còn {outstandingCount} đơn chưa hoàn tất tại Bếp
                      </h4>
                    </div>
                    {onNavigateToOrders && (
                      <button
                        type="button"
                        onClick={() => {
                          handleAnimatedClose();
                          onNavigateToOrders();
                        }}
                        className="text-[11px] font-bold text-[#35977D] hover:underline flex items-center gap-1"
                      >
                        <span>Xem tab Đơn</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed pl-6">
                    {isCheckoutPending
                      ? 'Khi xác nhận thu tiền, hệ thống sẽ hiện cảnh báo kiểm tra và tự chuyển các món còn lại sang "Đã lên món".'
                      : "Vẫn có thể chốt hóa đơn để khóa gọi thêm. Hệ thống sẽ nhắc kiểm tra lại khi xác nhận thu tiền."}
                  </p>
                </div>
              )}

              <TableBillOrderBreakdown
                bill={localBill}
                isOccupied={isOccupied}
                isLoadingBill={isLoadingBill}
                sessionId={session?.id ?? null}
                expectedOrderCount={session?.orderCount ?? 0}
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
                    <span className="text-2xl md:text-3xl font-bold tracking-tight text-[#35977D] leading-tight tabular-nums">
                      {formattedTotal}
                    </span>
                  </div>

                  {/* Lựa chọn phương thức thanh toán khi đang checkout_pending và chưa paid */}
                  {isCheckoutPending && !isPaid && (
                    <TablePaymentMethodPanel
                      selectedMethod={selectedMethod}
                      onSelectMethod={setSelectedMethod}
                      totalVnd={totalVnd}
                      formattedTotal={formattedTotal}
                      tableLabel={table.label}
                      sessionId={session.id}
                      bankTransferSettings={bankTransferSettings}
                      onNavigateToSettings={onNavigateToSettings}
                      onCloseSheet={handleAnimatedClose}
                    />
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
                <div className="flex items-center gap-2">
                  {localBill && (
                    <button
                      type="button"
                      onClick={() => handlePrintCurrentBill("final")}
                      className="hidden md:flex h-11 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 items-center justify-center gap-1.5 transition-colors shrink-0"
                    >
                      <Printer className="w-4 h-4" aria-hidden="true" />
                      <span>In lại hóa đơn</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAnimatedClose}
                    className="flex-1 h-11 rounded-xl text-sm font-semibold bg-[#35977D] hover:bg-[#2B836B] text-white flex items-center justify-center gap-2 shadow-none transition-all"
                  >
                    <span>Hoàn tất & Đóng</span>
                  </button>
                </div>
              ) : isPaid ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={isSubmittingClose}
                    onClick={handleCloseSession}
                    className="w-full h-11 rounded-xl text-sm font-semibold bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-none transition-all disabled:opacity-50"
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
                  {localBill && (
                    <button
                      type="button"
                      onClick={() => handlePrintCurrentBill("final")}
                      className="hidden md:flex w-full h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 items-center justify-center gap-1.5 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>In lại hóa đơn</span>
                    </button>
                  )}
                </div>
              ) : isCheckoutPending ? (
                <div className="space-y-2">
                  <div className="hidden md:flex items-center justify-between gap-2 px-0.5">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={printSettings.autoPrintAfterSettle}
                        onChange={(e) =>
                          setAutoPrintAfterSettle(e.target.checked)
                        }
                        className="qr-checkbox"
                      />
                      <span>In hóa đơn sau khi xác nhận</span>
                    </label>
                    <div
                      className="inline-flex bg-slate-100 p-0.5 rounded-lg border border-slate-200/70 gap-0.5 shrink-0"
                      role="group"
                      aria-label="Khổ giấy in"
                    >
                      {(["k80", "k58"] as const).map((size) => (
                        <button
                          key={size}
                          type="button"
                          aria-pressed={printSettings.paperSize === size}
                          onClick={() => setPaperSize(size)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                            printSettings.paperSize === size
                              ? "bg-white text-[#35977D]"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {size.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={
                      isSubmittingSettle ||
                      isSubmittingCancel ||
                      !canSettleBackend ||
                      isLoadingBill
                    }
                    onClick={() => handleRequestConfirm("confirm_and_release")}
                    className={`w-full h-10 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all ${
                      !canSettleBackend || isLoadingBill
                        ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                        : "bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white"
                    }`}
                  >
                    {isSubmittingSettle &&
                    settlementIntent === "confirm_and_release" ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang thu tiền & giải phóng bàn...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {selectedMethod === "cash"
                            ? "Xác nhận đã thu tiền mặt & Giải phóng bàn"
                            : "Xác nhận đã nhận CK & Giải phóng bàn"}
                        </span>
                      </>
                    )}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={
                        isSubmittingSettle ||
                        isSubmittingCancel ||
                        !canSettleBackend ||
                        isLoadingBill
                      }
                      onClick={() => handleRequestConfirm("confirm_only")}
                      className="h-10 px-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isSubmittingSettle &&
                      settlementIntent === "confirm_only" ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang thu...</span>
                        </>
                      ) : (
                        <span>Thu tiền nhưng giữ bàn</span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isSubmittingCancel || isSubmittingSettle}
                      onClick={handleCancelCheckout}
                      className="h-10 px-2 rounded-xl border border-rose-200/80 bg-rose-50/40 hover:bg-rose-50 text-xs font-semibold text-rose-600 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isSubmittingCancel ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Đang mở lại...</span>
                        </>
                      ) : (
                        <span>Hủy chốt / Mở lại gọi món</span>
                      )}
                    </button>
                  </div>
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
                        {(localBill?.session.pinState ?? session?.pinState) ===
                        "expired"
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
                    disabled={isSubmittingCheckout || isLoadingBill || !localBill}
                    onClick={handleBeginCheckout}
                    className="w-full h-11 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSubmittingCheckout ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Đang chốt hóa đơn...</span>
                      </>
                    ) : (
                      <>
                        <Receipt className="w-4 h-4" />
                        <span>Chốt hóa đơn (Khóa gọi thêm)</span>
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
      </Drawer>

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
          cautionReasons={cautionReasons}
          settlementIntent={settlementIntent}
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
