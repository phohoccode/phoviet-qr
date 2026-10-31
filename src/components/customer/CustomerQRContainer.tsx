"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ChefHat,
  ChevronRight,
  CheckCircle2,
  Bell,
  AlertCircle,
  Receipt,
  RefreshCw,
  PlusCircle,
} from "lucide-react";
import type {
  QRResolution,
  MenuCategory,
  MenuItem,
  OrderDetail,
} from "../../../docs/contracts/types";
import type { OrderAdmissionView } from "../shared/admission-types";
import { CustomerOrderModeHeader } from "./CustomerOrderModeHeader";
import { TableVerificationCard } from "./TableVerificationCard";
import {
  QRResolutionStateView,
  type QRResolutionUiState,
} from "./QRResolutionStateView";
import { MenuPreviewSection } from "./MenuPreviewSection";
import { StickyCartPreview } from "./StickyCartPreview";
import { CustomerSkeleton } from "./CustomerSkeleton";
import { ItemDetailSheet, type SelectedItemPayload } from "./ItemDetailSheet";
import { usePresentationCart, CartSheet } from "./cart";
import {
  TableBillSheet,
  useCustomerTableBill,
  formatSettledTime,
} from "./bill";
import { TableLocationAuthCard } from "./TableLocationAuthCard";
import {
  getActiveOrderSummary,
  saveActiveOrderSummary,
  clearActiveOrderSummary,
  getOrderStatusBadgeConfig,
  getOrderStatusSubtitle,
  type ActiveOrderSummary,
} from "./order/active-order-storage";
import { useActiveOrderSync } from "./order/use-active-order-sync";
import { createCartStore } from "../../features/cart";
import { useCustomerTableEntry } from "./use-customer-table-entry";

interface CustomerQRContainerProps {
  qrCode: string;
  initialResolution?: QRResolution | null;
  categories?: MenuCategory[];
  items?: MenuItem[];
  demoState?: string | null;
  className?: string;
}

/**
 * CustomerQRContainer — Container chính cho luồng quét mã QR Khách hàng (/q/[code]).
 * Tự động điều phối 2 chế độ (Tại bàn & Mang đi) và đầy đủ các trạng thái QR:
 * - resolving, table_unverified, verifying, table_verified, takeaway_ready
 * - invalid_qr, inactive_table, no_active_session, session_locked_or_closed, rate_limited, offline
 * Tách biệt hoàn toàn presentation khỏi backend, tương thích 100% với R01 và R02.
 */
export const CustomerQRContainer: React.FC<CustomerQRContainerProps> = ({
  qrCode,
  ...props
}) => {
  return <CustomerQRContainerContent key={qrCode} qrCode={qrCode} {...props} />;
};

const CustomerQRContainerContent: React.FC<CustomerQRContainerProps> = ({
  qrCode,
  initialResolution = null,
  categories = [],
  items = [],
  className = "",
}) => {
  const router = useRouter();
  const [selectedItemForDetail, setSelectedItemForDetail] =
    useState<MenuItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [forceShowPin, setForceShowPin] = useState(false);
  const [isCartSheetOpen, setIsCartSheetOpen] = useState(false);
  const [isBillSheetOpen, setIsBillSheetOpen] = useState(false);
  const [isReloading, setIsReloading] = useState(false);
  const [isOrderingNewSession, setIsOrderingNewSession] = useState(false);

  // Lưu giữ thông tin đơn hàng vừa đặt để khách luôn theo dõi được tiến độ
  const [activeOrder, setActiveOrder] = useState<ActiveOrderSummary | null>(
    () => {
      return getActiveOrderSummary(
        qrCode,
        initialResolution?.type === "table"
          ? initialResolution.session?.id
          : undefined,
      );
    },
  );

  // The store owns both R01 and R03. Rendering/subscribing never fetches again.
  const [cartSource] = useState(() => ({
    store: createCartStore({ qrCode }),
  }));
  const cartStore = cartSource.store;
  const {
    isVerifying,
    verifyError,
    isLocating,
    locationError,
    handleVerifySession,
    handleRequestLocation,
  } = useCustomerTableEntry(qrCode, cartStore);
  const { cart, cartState, cartActions, readiness } = usePresentationCart({
    qrCode,
    store: cartStore,
  });
  const { loadError, refreshing, hydrated, menu } = cart.state;
  const resolution = cart.state.resolution ?? initialResolution;
  const isResolving =
    cart.state.online && !resolution && (!hydrated || refreshing);
  const resolutionErrorState: QRResolutionUiState | null = !cart.state.online
    ? "offline"
    : loadError?.stage !== "resolution"
      ? null
      : loadError.status === 429
        ? "rate_limited"
        : loadError.status === 400 || loadError.status === 404
          ? "invalid_qr"
          : loadError.status === 409 || loadError.code === "TABLE_IN_USE"
            ? "table_in_use"
            : loadError.status === 410
              ? "session_locked_or_closed"
              : "network_error";
  const menuCategories = menu?.categories ?? categories;
  const menuItems = menu?.items ?? items;
  const isMenuLoading = refreshing && !menu;
  const menuErrorMessage =
    loadError?.stage === "menu"
      ? loadError.status === 429
        ? "Thao tác quá thường xuyên. Vui lòng chờ trước khi tải lại thực đơn."
        : "Không thể tải thực đơn từ máy chủ của quán."
      : null;

  const isDineIn = resolution?.type === "table";
  const isTableVerified = Boolean(isDineIn && !resolution?.requiresSessionCode);

  const initialSessionId = isDineIn
    ? (resolution?.session?.id ?? activeOrder?.sessionId)
    : undefined;

  const customerBillState = useCustomerTableBill({
    qrCode,
    sessionId: initialSessionId,
    enabled: Boolean(isDineIn),
    refetchIntervalMs: 8000,
  });

  const isSessionClosed = Boolean(
    isDineIn &&
    (customerBillState.isPaid ||
      customerBillState.bill?.session.status === "closed" ||
      customerBillState.bill?.session.paymentStatus === "paid" ||
      Boolean(customerBillState.bill?.settledAt)),
  );

  const shouldShowCompletionCard = Boolean(
    isSessionClosed && !isOrderingNewSession,
  );

  const currentSessionId = isDineIn
    ? (resolution?.session?.id ??
      customerBillState.bill?.session.id ??
      activeOrder?.sessionId)
    : undefined;

  const isOrderFromPastSession = Boolean(
    isDineIn &&
    activeOrder &&
    ((activeOrder.sessionId &&
      currentSessionId &&
      activeOrder.sessionId !== currentSessionId) ||
      (customerBillState.bill &&
        customerBillState.bill.session.status !== "closed" &&
        !customerBillState.bill.orders.some((o) => o.id === activeOrder.id))),
  );

  const shouldShowActiveOrder = Boolean(
    activeOrder && !isSessionClosed && !isOrderFromPastSession,
  );

  // Khi phiên bàn đã kết thúc (chủ quán chốt tiền/đóng phiên) hoặc bàn đã mở phiên mới:
  // Dọn dẹp đơn hàng cũ khỏi sessionStorage để không hiển thị đơn của phiên cũ
  useEffect(() => {
    if (!isDineIn) return;
    if ((isSessionClosed || isOrderFromPastSession) && activeOrder) {
      clearActiveOrderSummary(qrCode);
    }
  }, [isDineIn, isSessionClosed, isOrderFromPastSession, activeOrder, qrCode]);

  const handleRetryResolve = () => {
    void cart.refresh();
  };
  const handleRetryMenu = () => {
    void cart.refresh();
  };

  const handleOrderConfirmed = (order: OrderDetail) => {
    const summary: ActiveOrderSummary = {
      id: order.id,
      ticketNo: order.ticketNo ?? 0,
      status: order.status,
      itemCount: order.itemCount,
      totalVnd: order.totalVnd,
      tableLabel:
        resolution && resolution.type === "table"
          ? resolution.table.label
          : undefined,
      sessionId: order.type === "dine_in" ? order.tableSessionId : undefined,
      updatedAt: new Date().toISOString(),
    };
    setActiveOrder(summary);
    saveActiveOrderSummary(summary, qrCode);
    void customerBillState.refetch();
  };

  // Đồng bộ tức thì khi trạng thái đơn thay đổi từ màn hình khác (như trang theo dõi tiến độ)
  useActiveOrderSync({ qrCode, activeOrder, resolution, setActiveOrder });

  // Hỗ trợ mở trực tiếp hóa đơn bàn từ query param ?view=bill (ví dụ: chuyển từ màn theo dõi đơn)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("view") === "bill") {
        const openBillTimer = window.setTimeout(
          () => setIsBillSheetOpen(true),
          0,
        );
        return () => window.clearTimeout(openBillTimer);
      }
    }
  }, []);

  // 3. Tương tác xem chi tiết & chọn món (Item Detail Sheet P2-G02)
  const handleOpenItemDetail = (item: MenuItem) => {
    setSelectedItemForDetail(item);
    setIsDetailOpen(true);
  };

  const handleSelectItem = (selection: SelectedItemPayload) => {
    // Thêm món vào giỏ hàng qua Cart Facade
    return cartActions.addLine({
      menuItemId: selection.menuItemId,
      variantId: selection.variantId ?? null,
      quantity: selection.quantity,
      optionIds: selection.optionIds,
      note: selection.note ?? null,
    });
  };

  // NẾU ĐANG PHÂN GIẢI QR (RESOLVING STATE)
  if (isResolving) {
    return <CustomerSkeleton />;
  }

  // NẾU GẶP LỖI PHÂN GIẢI (ERROR STATE: INVALID_QR, NO_SESSION, RATE_LIMITED...)
  if (resolutionErrorState || !resolution) {
    return (
      <div
        className={`min-h-screen bg-[#F5F6F5] text-[#1D2522] flex flex-col justify-between ${className}`}
      >
        <div className="w-full max-w-lg mx-auto bg-white min-h-screen shadow-sm flex flex-col pb-12">
          {/* Header trung tính tối giản */}
          <header className="px-4 py-3 border-b border-[#E9ECEA] bg-white flex items-center justify-between">
            <h1 className="text-sm font-bold text-[#1D2522]">Phở Việt QR</h1>
            <span className="text-xs text-[#727B77]">QR Ordering</span>
          </header>

          <QRResolutionStateView
            state={resolutionErrorState || "invalid_qr"}
            retryAt={loadError?.retryAt ?? undefined}
            onRetry={handleRetryResolve}
          />
        </div>
      </div>
    );
  }

  // PHÂN BIỆT RẠCH RÒI 2 CHẾ ĐỘ & CHẾ ĐỘ NHẬP BÀN (TẾT I02):
  const isTakeaway = resolution.type === "takeaway";
  const tableRes = resolution.type === "table" ? resolution : null;
  const tableLabel = tableRes ? tableRes.table.label : null;
  const effectiveMode = tableRes?.effectiveTableEntryMode || "PIN_REQUIRED";
  const isQuickMode = effectiveMode === "QR_QUICK";
  const isLocationMode = effectiveMode === "QR_QUICK_WITH_LOCATION";
  const orderingAccess = tableRes?.orderingAccess;
  const isHolder = Boolean(
    tableRes?.isSessionHolder || orderingAccess === "claimed_by_me",
  );
  const isTableInUse = Boolean(
    orderingAccess === "table_in_use" ||
    customerBillState.errorCode === "TABLE_IN_USE",
  );
  const isTableUnverified = Boolean(isDineIn && resolution.requiresSessionCode);
  const isLocationRequired = Boolean(
    isDineIn &&
    isLocationMode &&
    !forceShowPin &&
    (tableRes?.locationRequired ||
      (!tableRes?.entryAuthorized &&
        orderingAccess === "verification_required")),
  );
  const showPinVerification = Boolean(
    isDineIn &&
    ((!isQuickMode && !isLocationMode && isTableUnverified) ||
      (isLocationMode && forceShowPin && !tableRes?.entryAuthorized)),
  );
  const isCheckoutPending =
    isDineIn &&
    (orderingAccess === "checkout_pending" ||
      tableRes?.session?.status === "checkout_pending" ||
      customerBillState.bill?.session.status === "checkout_pending");

  const admissionView: OrderAdmissionView = {
    type: isTakeaway ? "takeaway" : "dine_in",
    acceptingOrders: resolution.store.acceptingOrders !== false,
    reason: "manual_pause",
  };

  return (
    <div
      className={`min-h-screen bg-[#F5F6F5] text-[#1D2522] flex flex-col justify-between ${className}`}
    >
      <div className="w-full max-w-lg mx-auto bg-white min-h-screen shadow-sm flex flex-col relative pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))]">
        {/* =================================================================
            1. Header Chuẩn Hóa Theo Chế Độ (Tại bàn / Mang đi)
           ================================================================= */}
        <CustomerOrderModeHeader
          store={resolution.store}
          mode={resolution.mode}
          tableLabel={tableLabel}
          cartItemCount={cartState.totalQuantity}
          activeOrderTicket={
            shouldShowActiveOrder ? activeOrder?.ticketNo : undefined
          }
          activeOrderStatus={
            shouldShowActiveOrder ? activeOrder?.status : undefined
          }
          onTrackOrder={() => {
            if (shouldShowActiveOrder && activeOrder) {
              router.push(
                `/order/${encodeURIComponent(activeOrder.id)}?qrCode=${encodeURIComponent(qrCode)}`,
              );
            }
          }}
          onOpenCart={() => setIsCartSheetOpen(true)}
          onOpenBill={
            isDineIn && (customerBillState.bill || isTableVerified)
              ? () => setIsBillSheetOpen(true)
              : undefined
          }
          orderingAccess={orderingAccess}
          effectiveTableEntryMode={tableRes?.effectiveTableEntryMode}
        />

        {/* Banner thông báo hóa đơn lượt trước khi khách chọn đặt món mới */}
        {isOrderingNewSession && isSessionClosed && (
          <div className="px-4 pt-2">
            <div className="p-2.5 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] flex items-center justify-between gap-2 shadow-2xs animate-dialog-card-in">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#027A48] shrink-0" />
                <p className="text-[11px] text-[#05603A] truncate font-medium">
                  Hóa đơn lượt trước đã thanh toán
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBillSheetOpen(true)}
                className="text-[11px] font-bold text-[#027A48] hover:underline whitespace-nowrap shrink-0 inline-flex items-center gap-1"
              >
                <span>Xem lại hóa đơn</span>
                <ChevronRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* =================================================================
            2. Khối Trạng Thái Bàn / Nhập PIN / Ready banner (TẾT I02)
           ================================================================= */}
        {/* Chế độ QR_QUICK_WITH_LOCATION: Xác thực vị trí */}
        {isLocationRequired && !shouldShowCompletionCard && !isTableInUse && (
          <div className="px-4 pt-3 pb-1">
            <TableLocationAuthCard
              tableLabel={tableLabel || "Bàn"}
              isLocating={isLocating}
              errorMessage={locationError}
              onRequestLocation={handleRequestLocation}
              onFallbackPin={() => setForceShowPin(true)}
            />
          </div>
        )}

        {/* Chế độ PIN (hoặc Fallback từ GPS): Nhập mã PIN 6 số */}
        {showPinVerification && !shouldShowCompletionCard && !isTableInUse && (
          <div className="px-4 pt-3 pb-1">
            <TableVerificationCard
              tableLabel={tableLabel || "Bàn"}
              isVerifying={isVerifying}
              errorMessage={verifyError}
              onVerify={handleVerifySession}
              isVerified={false}
            />
          </div>
        )}

        {/* Chế độ PIN: Thông báo bàn đã xác minh */}
        {isDineIn &&
          !isQuickMode &&
          isTableVerified &&
          !isHolder &&
          !shouldShowCompletionCard && (
            <div className="px-4 pt-3 pb-1">
              <TableVerificationCard
                tableLabel={tableLabel || "Bàn"}
                onVerify={() => {}}
                isVerified={true}
              />
            </div>
          )}

        {/* Chế độ QR Quick: Bàn sẵn sàng đặt món (0 PIN Happy Path) */}
        {isDineIn &&
          isQuickMode &&
          (orderingAccess === "eligible_unclaimed" || !orderingAccess) &&
          !shouldShowCompletionCard &&
          !isTableInUse && (
            <div className="px-4 pt-3 pb-1">
              <div className="p-3.5 bg-[#E8F4F0] border border-[#C6E7DC] rounded-2xl flex items-center justify-between gap-3 shadow-2xs animate-dialog-card-in">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-white text-[#1D725E] flex items-center justify-center shrink-0 shadow-2xs">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-[#165B4B]">
                      {tableLabel || "Bàn"} · Sẵn sàng đặt món
                    </h3>
                    <p className="text-[11px] text-[#1D725E]/90 mt-0.5">
                      Quý khách chọn món trực tiếp từ thực đơn bên dưới và nhấn
                      đặt món.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* Thông báo Thiết bị đại diện của bàn (Session Holder) */}
        {isDineIn && isHolder && !shouldShowCompletionCard && (
          <div className="px-4 pt-3 pb-1">
            <div className="p-3.5 bg-[#E8F4F0] border border-[#C6E7DC] rounded-2xl flex items-center justify-between gap-3 shadow-2xs animate-dialog-card-in">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-white text-[#1D725E] flex items-center justify-center shrink-0 shadow-2xs">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#165B4B]">
                    Bạn đang gọi món tại {tableLabel || "bàn"}
                  </h3>
                  <p className="text-[11px] text-[#1D725E]/90 mt-0.5">
                    Thiết bị của bạn là đại diện của bàn. Bạn có thể tiếp tục
                    chọn và gọi thêm món.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Cảnh báo bàn đang chờ tính tiền nếu có */}
        {isCheckoutPending && (
          <div className="px-4 pt-2">
            <div className="p-3.5 rounded-2xl bg-[#FEF6EE] border border-[#F9DBAF] flex items-start gap-3 shadow-xs animate-dialog-card-in">
              <AlertCircle className="w-5 h-5 text-[#B54708] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-[#B54708]">
                  Bàn đang được thanh toán
                </p>
                <p className="text-xs text-[#8A4D00] mt-0.5 leading-relaxed">
                  Bàn đang được thanh toán. Bạn không thể gọi thêm món lúc này.
                </p>
                <button
                  type="button"
                  onClick={() => setIsBillSheetOpen(true)}
                  className="mt-2.5 px-3 py-1.5 rounded-lg bg-[#B54708] hover:bg-[#93370D] text-white text-xs font-bold transition-colors shadow-xs inline-flex items-center gap-1"
                >
                  <span>Xem hóa đơn bàn</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cảnh báo bàn đang có khách đặt món (TABLE_IN_USE) */}
        {isTableInUse && (
          <div className="px-4 pt-2">
            <div className="p-3.5 rounded-2xl bg-[#FEF6EE] border border-[#F9DBAF] flex items-start gap-3 shadow-xs animate-dialog-card-in">
              <AlertCircle className="w-5 h-5 text-[#B54708] shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-[#B54708]">
                  Bàn đang được sử dụng
                </p>
                <p className="text-xs text-[#8A4D00] mt-0.5 leading-relaxed">
                  Bàn này đang có khách đặt món. Vui lòng liên hệ quán nếu bạn
                  đang ngồi tại bàn.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            2c. Thẻ Theo Dõi Đơn Hàng Đang Chuẩn Bị (Active Order Tracking Card)
           ================================================================= */}
        {shouldShowActiveOrder &&
          activeOrder &&
          (() => {
            const statusConfig = getOrderStatusBadgeConfig(activeOrder.status);
            const isDone = statusConfig.isCompleted;
            const isReady = activeOrder.status === "ready";

            return (
              <div className="px-4 pt-3 pb-1">
                <div
                  className={`p-3.5 rounded-2xl border shadow-xs flex items-center justify-between gap-3 animate-dialog-card-in ${
                    isDone
                      ? "bg-gradient-to-r from-[#ECFDF3] via-white to-[#ECFDF3] border-[#ABEFC6]"
                      : isReady
                        ? "bg-gradient-to-r from-[#EFF8FF] via-white to-[#EFF8FF] border-[#B2DDFF]"
                        : "bg-gradient-to-r from-[#E8F4F0] via-white to-[#E8F4F0] border-[#35977D]/40"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs relative ${
                        isDone
                          ? "bg-[#027A48] text-white"
                          : isReady
                            ? "bg-[#175CD3] text-white"
                            : "bg-[#1D725E] text-white"
                      }`}
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : isReady ? (
                        <Bell className="w-5 h-5" />
                      ) : (
                        <ChefHat className="w-5 h-5" />
                      )}
                      {!isDone && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white absolute -top-0.5 -right-0.5 animate-pulse" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#1D2522]">
                          {activeOrder.ticketNo !== null &&
                          activeOrder.ticketNo !== undefined &&
                          activeOrder.ticketNo > 0
                            ? `Đơn #${String(activeOrder.ticketNo).padStart(3, "0")}`
                            : `Đơn #${activeOrder.id.slice(0, 6).toUpperCase()}`}
                        </span>
                        <span
                          className={`text-[10px] whitespace-nowrap font-semibold px-2 py-0.5 rounded-full border ${statusConfig.badgeClass}`}
                        >
                          {statusConfig.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#55605C] truncate mt-0.5">
                        {getOrderStatusSubtitle(activeOrder, true)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      router.push(
                        `/order/${encodeURIComponent(activeOrder.id)}?qrCode=${encodeURIComponent(qrCode)}`,
                      );
                    }}
                    className={`px-3 h-9 rounded-xl active:scale-95 text-white text-xs font-bold flex items-center gap-1 shadow-xs transition-all shrink-0 ${
                      isDone
                        ? "bg-[#027A48] hover:bg-[#05603A]"
                        : isReady
                          ? "bg-[#175CD3] hover:bg-[#124baf]"
                          : "bg-[#1D725E] hover:bg-[#165B4B]"
                    }`}
                  >
                    <span>Xem đơn</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}

        {/* =================================================================
            3. Vỏ Khung Xem Trước Thực Đơn (Menu Customer Shell P2-G02)
           ================================================================= */}
        <div className="pt-2">
          {shouldShowCompletionCard ? (
            <div className="px-4 py-8 text-center space-y-4 max-w-sm mx-auto animate-dialog-card-in">
              <div className="w-16 h-16 rounded-3xl bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] mx-auto flex items-center justify-center shadow-xs">
                <CheckCircle2 className="w-8 h-8 text-[#027A48]" />
              </div>

              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFDF3] text-[#027A48] border border-[#ABEFC6]">
                  Đã hoàn tất thanh toán
                </span>
                <h3 className="text-lg font-bold text-[#1D2522]">
                  Thanh toán thành công
                </h3>
                <p className="text-xs text-[#55605C] leading-relaxed">
                  Hóa đơn đã được thanh toán và phiên bàn đã đóng. Cảm ơn quý
                  khách và hẹn gặp lại!
                </p>
              </div>

              {/* Thông tin thời gian thanh toán & thời hạn lưu trữ hóa đơn */}
              <div className="p-3.5 bg-[#FAFBFB] border border-[#E9ECEA] rounded-2xl text-left space-y-2 text-xs">
                {customerBillState.bill?.settledAt && (
                  <div className="flex items-center justify-between text-[#55605C]">
                    <span className="text-[#727B77]">Thời gian hoàn tất:</span>
                    <span className="font-semibold text-[#1D2522]">
                      {formatSettledTime(customerBillState.bill.settledAt) ||
                        "Vừa xong"}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[#55605C]">
                  <span className="text-[#727B77]">Thời gian lưu hóa đơn:</span>
                  <span className="font-semibold text-[#1D725E]">
                    48 giờ sau khi thanh toán
                  </span>
                </div>
                <p className="text-[11px] text-[#727B77] border-t border-[#E9ECEA] pt-2">
                  Quý khách có thể xem lại chi tiết hóa đơn hoặc quét lại mã QR
                  bất cứ lúc nào trong 48 giờ.
                </p>
              </div>

              <div className="space-y-2 pt-1">
                {/* NÚT BẮT ĐẦU ĐẶT MÓN MỚI (PRIMARY CTA) */}
                <button
                  type="button"
                  onClick={() => {
                    setIsOrderingNewSession(true);
                    cartActions.clearCart();
                  }}
                  className="w-full h-11 px-4 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Bắt đầu đặt món mới</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsBillSheetOpen(true)}
                  className="w-full h-10 px-4 rounded-xl bg-[#FAFBFB] hover:bg-[#E8F4F0] border border-[#35977D]/40 text-[#1D725E] text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-2xs"
                >
                  <Receipt className="w-4 h-4" />
                  <span>Xem lại hóa đơn bàn</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsReloading(true);
                    window.location.reload();
                  }}
                  disabled={isReloading}
                  className="w-full h-10 px-4 rounded-xl bg-white hover:bg-[#F7F8F7] active:scale-98 border border-[#E9ECEA] text-[#55605C] hover:text-[#1D2522] text-xs font-medium flex items-center justify-center gap-1.5 transition-all disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isReloading ? "animate-spin text-[#1D725E]" : ""}`}
                  />
                  <span>
                    {isReloading ? "Đang làm mới..." : "Làm mới trang"}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <MenuPreviewSection
              categories={menuCategories}
              items={menuItems}
              isTableVerified={isTableVerified && !isCheckoutPending}
              isTakeaway={isTakeaway}
              admission={admissionView}
              isLoading={isMenuLoading}
              isMockPreview={false}
              errorMessage={menuErrorMessage}
              onRetry={handleRetryMenu}
              onItemClick={handleOpenItemDetail}
              onItemAdd={handleOpenItemDetail}
            />
          )}
        </div>
      </div>

      {/* =================================================================
          4. Thanh Giỏ Hàng Nổi Đáy (Sticky Cart Preview)
         ================================================================= */}
      {cartState.totalQuantity > 0 && !shouldShowCompletionCard && (
        <StickyCartPreview
          itemCount={cartState.totalQuantity}
          totalVnd={cartState.subtotalVnd}
          onOpenCart={() => setIsCartSheetOpen(true)}
        />
      )}

      {/* =================================================================
          5. Khung Trượt Chi Tiết & Tùy Chọn Món Ăn (Item Detail Sheet P2-G02)
         ================================================================= */}
      <ItemDetailSheet
        item={selectedItemForDetail}
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        canAddToCart={
          !isCheckoutPending &&
          !shouldShowCompletionCard &&
          admissionView.acceptingOrders
        }
        isTableVerified={isTableVerified}
        isTakeaway={isTakeaway}
        onSelectItem={handleSelectItem}
      />

      {/* =================================================================
          6. Khung Giỏ Hàng & Xem Lại Đơn (Customer Cart Sheet P2-G03)
         ================================================================= */}
      <CartSheet
        isOpen={isCartSheetOpen}
        onClose={() => setIsCartSheetOpen(false)}
        cartState={cartState}
        cartActions={cartActions}
        readiness={readiness}
        admission={admissionView}
        isTakeaway={isTakeaway}
        tableLabel={tableLabel || "Bàn"}
        storeName={resolution.store.name}
        qrCode={qrCode}
        isTableVerified={isTableVerified}
        menuItems={menuItems}
        isDemo={false}
        onOrderConfirmed={handleOrderConfirmed}
        activeOrder={shouldShowActiveOrder ? activeOrder : null}
        isCheckoutPending={isCheckoutPending}
        isSessionClosed={shouldShowCompletionCard}
        isTableInUse={isTableInUse}
        onOpenBill={() => setIsBillSheetOpen(true)}
        onTrackOrder={(orderId) => {
          router.push(
            `/order/${encodeURIComponent(orderId)}?qrCode=${encodeURIComponent(qrCode)}`,
          );
        }}
        onGoToVerifyTable={() => {
          const input = document.querySelector<HTMLInputElement>(
            'input[name="sessionCode"]',
          );
          if (input) {
            input.focus();
            input.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }}
      />

      {/* =================================================================
          7. Khung Xem Hóa Đơn Bàn & Lượt Gọi Món (P5-G01 / P5-G02 / P5-HF01)
         ================================================================= */}
      <TableBillSheet
        isOpen={isBillSheetOpen}
        onClose={() => setIsBillSheetOpen(false)}
        bill={customerBillState.bill}
        isLoading={customerBillState.isLoading}
        isStale={customerBillState.isStale}
        errorMessage={customerBillState.errorMessage}
        errorCode={customerBillState.errorCode}
        isBlockedByApi={customerBillState.isBlockedByApi}
        onRefresh={customerBillState.refetch}
        connectionState={customerBillState.connectionState}
        onRetryConnection={customerBillState.refetch}
        tableLabel={tableLabel || "Bàn"}
        storeName={resolution?.store.name}
        qrCode={qrCode}
        onOrderMore={() => {
          setIsBillSheetOpen(false);
        }}
      />
    </div>
  );
};
