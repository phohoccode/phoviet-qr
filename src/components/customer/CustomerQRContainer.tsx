"use client";

import React, { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  Clock,
} from "lucide-react";
import type {
  QRResolution,
  MenuCategory,
  MenuItem,
  OrderDetail,
} from "@contracts";
import type { OrderAdmissionView } from "../shared/admission-types";
import { CustomerOrderModeHeader } from "./CustomerOrderModeHeader";
import type { QRResolutionUiState } from "./QRResolutionStateView";
import { MenuPreviewSection } from "./MenuPreviewSection";
import { StickyCartPreview } from "./StickyCartPreview";
import { CustomerSkeleton } from "./CustomerSkeleton";
import type { SelectedItemPayload } from "./ItemDetailSheet";
import { usePresentationCart } from "./cart/usePresentationCart";
import { useCustomerTableBill } from "./bill/useCustomerTableBill";
import {
  getActiveOrderSummary,
  saveActiveOrderSummary,
  clearActiveOrderSummary,
  type ActiveOrderSummary,
} from "./order/active-order-storage";
import { useActiveOrderSync } from "./order/use-active-order-sync";
import { createCartStore } from "../../features/cart";
import { useCustomerTableEntry } from "./use-customer-table-entry";
import { CustomerActiveOrderCard } from "./CustomerActiveOrderCard";
import { useCustomerSessionOrderHistory } from "./order/use-customer-session-order-history";

const QRResolutionStateView = dynamic(() =>
  import("./QRResolutionStateView").then((m) => m.QRResolutionStateView),
);
const TableVerificationCard = dynamic(() =>
  import("./TableVerificationCard").then((m) => m.TableVerificationCard),
);
const TableLocationAuthCard = dynamic(() =>
  import("./TableLocationAuthCard").then((m) => m.TableLocationAuthCard),
);
const CustomerSettledTableCard = dynamic(() =>
  import("./CustomerSettledTableCard").then((m) => m.CustomerSettledTableCard),
);
const CustomerSessionOrderHistory = dynamic(() =>
  import("./order/CustomerSessionOrderHistory").then(
    (m) => m.CustomerSessionOrderHistory,
  ),
);
const ItemDetailSheet = dynamic(() =>
  import("./ItemDetailSheet").then((m) => m.ItemDetailSheet),
);
const CartSheet = dynamic(() =>
  import("./cart/CartSheet").then((m) => m.CartSheet),
);
const TableBillSheet = dynamic(() =>
  import("./bill/TableBillSheet").then((m) => m.TableBillSheet),
);

interface CustomerQRContainerProps {
  qrCode: string;
  initialResolution?: QRResolution | null;
  categories?: MenuCategory[];
  items?: MenuItem[];
  enableCashTakeaway?: boolean;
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
  enableCashTakeaway = true,
  className = "",
}) => {
  const router = useRouter();
  const handleTrackOrder = (orderId: string) => {
    router.push(
      `/order/${encodeURIComponent(orderId)}?qrCode=${encodeURIComponent(qrCode)}`,
    );
  };
  const [selectedItemForDetail, setSelectedItemForDetail] =
    useState<MenuItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [forceShowPin, setForceShowPin] = useState(false);
  const [isCartSheetOpen, setIsCartSheetOpen] = useState(false);
  const [hasOpenedCart, setHasOpenedCart] = useState(false);
  const [isBillSheetOpen, setIsBillSheetOpen] = useState(false);
  const [isOrderHistorySheetOpen, setIsOrderHistorySheetOpen] = useState(false);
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
        ? "Bạn thao tác hơi nhanh. Vui lòng chờ một chút rồi tải lại thực đơn."
        : "Không thể tải thực đơn. Vui lòng thử lại."
      : null;

  const isDineIn = resolution?.type === "table";
  const initialTableRes = resolution?.type === "table" ? resolution : null;
  const initialOrderingAccess = initialTableRes?.orderingAccess;
  const isTableVerified = Boolean(
    isDineIn &&
      !resolution?.requiresSessionCode &&
      initialOrderingAccess !== "session_closed" &&
      initialOrderingAccess !== "verification_required" &&
      initialOrderingAccess !== "grant_expired" &&
      initialOrderingAccess !== "admission_disabled" &&
      initialOrderingAccess !== "table_in_use",
  );

  const initialSessionId = isDineIn
    ? (resolution?.session?.id ?? activeOrder?.sessionId)
    : undefined;

  const canReadLiveBill = Boolean(
    isDineIn &&
      (initialTableRes?.isSessionHolder ||
        initialOrderingAccess === "claimed_by_me" ||
        initialOrderingAccess === "checkout_pending" ||
        initialTableRes?.canReadOwnOrders ||
        activeOrder?.sessionId ||
        (!initialOrderingAccess &&
          isTableVerified &&
          Boolean(initialTableRes?.session?.id))),
  );

  const customerBillState = useCustomerTableBill({
    qrCode,
    sessionId: initialSessionId,
    enabled: canReadLiveBill,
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

  // Chỉ nạp riêng API lịch sử lượt gọi khi khách thực sự mở Drawer lịch sử
  // (hoặc khi bill bị từ chối quyền); bình thường tận dụng trực tiếp customerBillState.bill.orders!
  const sessionOrderHistoryState = useCustomerSessionOrderHistory({
    qrCode,
    sessionId: currentSessionId,
    enabled: Boolean(
      isDineIn &&
        currentSessionId &&
        (isOrderHistorySheetOpen || customerBillState.isAccessDenied),
    ),
  });

  const sessionOrders =
    sessionOrderHistoryState.history?.orders ??
    customerBillState.bill?.orders ??
    [];

  const sessionOrdersCount = sessionOrders.length;
  const ordersCount =
    sessionOrdersCount > 0 ? sessionOrdersCount : activeOrder ? 1 : 0;

  const latestSessionOrder = sessionOrders[0];
  const billOrders = customerBillState.bill?.orders;
  const resolvedActiveOrder = useMemo<ActiveOrderSummary | null>(() => {
    if (!activeOrder) return null;
    const matchedBillOrder = isDineIn
      ? billOrders?.find((o) => o.id === activeOrder.id)
      : undefined;
    if (matchedBillOrder && matchedBillOrder.status !== activeOrder.status) {
      return {
        ...activeOrder,
        status: matchedBillOrder.status,
        ticketNo: matchedBillOrder.ticketNo ?? activeOrder.ticketNo,
        itemCount: matchedBillOrder.itemCount,
        totalVnd:
          "totalVnd" in matchedBillOrder
            ? (matchedBillOrder.totalVnd as number)
            : activeOrder.totalVnd,
        updatedAt: matchedBillOrder.updatedAt,
      };
    }
    return activeOrder;
  }, [activeOrder, billOrders, isDineIn]);
  const effectiveActiveOrder: ActiveOrderSummary | null =
    resolvedActiveOrder ??
    (latestSessionOrder
      ? {
          id: latestSessionOrder.id,
          ticketNo: latestSessionOrder.ticketNo ?? 0,
          status: latestSessionOrder.status,
          itemCount: latestSessionOrder.itemCount,
          totalVnd:
            "totalVnd" in latestSessionOrder
              ? (latestSessionOrder.totalVnd as number)
              : 0,
          tableLabel:
            resolution && resolution.type === "table"
              ? resolution.table.label
              : undefined,
          sessionId: currentSessionId,
          updatedAt: latestSessionOrder.updatedAt,
        }
      : null);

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
    effectiveActiveOrder && !isSessionClosed && !isOrderFromPastSession,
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

  // Ghi nhận trạng thái đơn mới nhất từ hóa đơn bàn xuống sessionStorage bên ngoài
  useEffect(() => {
    if (
      isDineIn &&
      activeOrder &&
      resolvedActiveOrder &&
      resolvedActiveOrder.status !== activeOrder.status
    ) {
      saveActiveOrderSummary(resolvedActiveOrder, qrCode);
    }
  }, [isDineIn, activeOrder, resolvedActiveOrder, qrCode]);

  // Đồng bộ tức thì khi trạng thái đơn thay đổi từ màn hình khác;
  // nếu là bàn ăn đã có vòng poll bill hoạt động thì tắt timer 6s trùng lặp.
  const hasLiveDineInBillPoll = Boolean(
    isDineIn && customerBillState.bill && !customerBillState.isAccessDenied,
  );
  useActiveOrderSync({
    qrCode,
    activeOrder,
    resolution,
    setActiveOrder,
    pollEnabled: !hasLiveDineInBillPoll,
  });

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

  // Preload ngầm CartSheet ngay khi khách có món trong giỏ để mở giỏ tức thì (0ms)
  useEffect(() => {
    if (cartState.totalQuantity > 0) {
      void import("./cart/CartSheet");
    }
  }, [cartState.totalQuantity]);

  const handleOpenCartSheet = () => {
    setHasOpenedCart(true);
    setIsCartSheetOpen(true);
  };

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
            <h1 className="text-sm font-bold text-[#1D2522]">Đặt món QR</h1>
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
  const isTableUnopened = Boolean(
    isDineIn && orderingAccess === "session_closed" && !shouldShowCompletionCard,
  );
  const isGrantExpired = Boolean(
    isDineIn && orderingAccess === "grant_expired",
  );
  const isTableUnverified = Boolean(isDineIn && resolution.requiresSessionCode);
  const canShowEntryVerification = Boolean(
    isDineIn &&
      !isTableUnopened &&
      !isGrantExpired &&
      orderingAccess !== "admission_disabled" &&
      !shouldShowCompletionCard &&
      !isTableInUse,
  );
  const isLocationRequired = Boolean(
    canShowEntryVerification &&
      isLocationMode &&
      !forceShowPin &&
      (tableRes?.locationRequired ||
        (!tableRes?.entryAuthorized &&
          orderingAccess === "verification_required")),
  );
  const showPinVerification = Boolean(
    canShowEntryVerification &&
      ((!isQuickMode && !isLocationMode && isTableUnverified) ||
        (isLocationMode && forceShowPin && !tableRes?.entryAuthorized)),
  );
  const isCheckoutPending = Boolean(
    isDineIn &&
    !isSessionClosed &&
    (orderingAccess === "checkout_pending" ||
      tableRes?.session?.status === "checkout_pending" ||
      customerBillState.bill?.session.status === "checkout_pending")
  );
  const headerOrderingAccess = shouldShowCompletionCard
    ? ("session_closed" as const)
    : isCheckoutPending
      ? ("checkout_pending" as const)
      : orderingAccess;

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
          logoUrl={
            (
              resolution as QRResolution & {
                storeBranding?: { logoUrl?: string | null };
              }
            ).storeBranding?.logoUrl
          }
          mode={resolution.mode}
          tableLabel={tableLabel}
          cartItemCount={cartState.totalQuantity}
          activeOrderTicket={
            shouldShowActiveOrder ? effectiveActiveOrder?.ticketNo : undefined
          }
          activeOrderStatus={
            shouldShowActiveOrder ? effectiveActiveOrder?.status : undefined
          }
          onTrackOrder={() => {
            if (shouldShowActiveOrder && effectiveActiveOrder) {
              router.push(
                `/order/${encodeURIComponent(effectiveActiveOrder.id)}?qrCode=${encodeURIComponent(qrCode)}`,
              );
            }
          }}
          onOpenCart={handleOpenCartSheet}
          onOpenBill={
            isDineIn && (customerBillState.bill || isTableVerified)
              ? () => setIsBillSheetOpen(true)
              : undefined
          }
          orderingAccess={headerOrderingAccess}
          effectiveTableEntryMode={tableRes?.effectiveTableEntryMode}
        />

        {/* Banner thông báo hóa đơn lượt trước khi khách chọn đặt món mới */}
        {isOrderingNewSession && isSessionClosed && (
          <div className="px-4 pt-2">
            <div className="p-2.5 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] flex items-center justify-between gap-2 shadow-2xs animate-dialog-card-in">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-[#027A48] shrink-0" />
                <p className="text-[11px] text-[#05603A] truncate font-medium">
                  Hóa đơn trước đã thanh toán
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
          <div id="table-entry-auth-card" className="px-4 pt-3 pb-1">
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
          <div id="table-entry-auth-card" className="px-4 pt-3 pb-1">
            <TableVerificationCard
              tableLabel={tableLabel || "Bàn"}
              isVerifying={isVerifying}
              errorMessage={verifyError}
              onVerify={handleVerifySession}
              isVerified={false}
            />
          </div>
        )}

        {/* Bàn chưa mở lượt phục vụ */}
        {isTableUnopened && (
          <div id="table-entry-auth-card" className="px-4 pt-3 pb-1">
            <div className="p-3.5 rounded-2xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-center justify-between gap-3 shadow-2xs animate-dialog-card-in">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white border border-[#E9ECEA] text-[#55605C] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-[#1D2522]">
                    {tableLabel || "Bàn"} · Chưa mở lượt phục vụ
                  </h3>
                  <p className="text-[11px] text-[#55605C] mt-0.5 leading-relaxed">
                    Vui lòng nhờ nhân viên mở bàn để bắt đầu gọi món.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRetryResolve}
                disabled={refreshing}
                className="h-9 px-3 rounded-xl bg-white border border-[#E9ECEA] hover:bg-[#F7F8F7] text-xs font-bold text-[#1D725E] shrink-0 transition-colors disabled:opacity-50"
              >
                {refreshing ? "Đang kiểm tra..." : "Kiểm tra lại"}
              </button>
            </div>
          </div>
        )}

        {/* Quyền truy cập bàn đã hết hạn */}
        {isGrantExpired && !shouldShowCompletionCard && !isTableInUse && (
          <div id="table-entry-auth-card" className="px-4 pt-3 pb-1">
            <div className="p-3.5 rounded-2xl bg-[#FEF6EE] border border-[#F9DBAF] flex items-center justify-between gap-3 shadow-2xs animate-dialog-card-in">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertCircle className="w-5 h-5 text-[#B54708] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-[#B54708]">
                    Đã hết thời hạn truy cập bàn
                  </h3>
                  <p className="text-[11px] text-[#8A4D00] mt-0.5 leading-relaxed">
                    Vui lòng kiểm tra lại hoặc nhờ nhân viên hỗ trợ.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRetryResolve}
                disabled={refreshing}
                className="h-9 px-3 rounded-xl bg-white border border-[#F9DBAF] hover:bg-[#FEF6EE] text-xs font-bold text-[#B54708] shrink-0 transition-colors disabled:opacity-50"
              >
                {refreshing ? "Đang kiểm tra..." : "Kiểm tra lại"}
              </button>
            </div>
          </div>
        )}

        {/* Chế độ PIN: Thông báo bàn đã xác minh */}
        {isDineIn &&
          !isQuickMode &&
          isTableVerified &&
          !isHolder &&
          !shouldShowCompletionCard &&
          !isCheckoutPending &&
          !isTableInUse && (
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
          !isCheckoutPending &&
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
                      Chọn món bên dưới để gửi đơn cho bàn của bạn.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* Thông báo Thiết bị đại diện của bàn (Session Holder) */}
        {isDineIn &&
          isHolder &&
          !shouldShowCompletionCard &&
          !isCheckoutPending &&
          !isTableInUse && (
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
                    Bạn có thể tiếp tục chọn và gọi thêm món bất cứ lúc nào.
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
                  Bàn đang thanh toán
                </p>
                <p className="text-xs text-[#8A4D00] mt-0.5 leading-relaxed">
                  Tạm thời không thể gọi thêm món lúc này.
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
                  Bàn đang có khách dùng
                </p>
                <p className="text-xs text-[#8A4D00] mt-0.5 leading-relaxed">
                  Bàn này đã có người đặt món. Hãy liên hệ nhân viên nếu bạn đang
                  ngồi tại bàn.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* =================================================================
            2c. Thẻ Theo Dõi Đơn Hàng Đang Chuẩn Bị (Active Order Tracking Card)
           ================================================================= */}
        {shouldShowActiveOrder && effectiveActiveOrder && (
          <CustomerActiveOrderCard
            activeOrder={effectiveActiveOrder}
            ordersCount={ordersCount}
            tableLabel={
              resolution && resolution.type === "table"
                ? resolution.table.label
                : undefined
            }
            onTrack={() => handleTrackOrder(effectiveActiveOrder.id)}
            onViewAllOrders={() => setIsOrderHistorySheetOpen(true)}
          />
        )}

        {/* Modal / Drawer xem các lượt gọi món trong phiên (C02) */}
        {isOrderHistorySheetOpen && (
          <CustomerSessionOrderHistory
            history={sessionOrderHistoryState.history}
            isLoading={sessionOrderHistoryState.isLoading}
            isStale={sessionOrderHistoryState.isStale}
            errorMessage={sessionOrderHistoryState.errorMessage}
            onRetry={() => void sessionOrderHistoryState.refetch()}
            isLoadingMore={sessionOrderHistoryState.isLoadingMore}
            onLoadMore={() => void sessionOrderHistoryState.loadMore()}
            isOpen={isOrderHistorySheetOpen}
            onClose={() => setIsOrderHistorySheetOpen(false)}
            tableLabel={
              resolution && resolution.type === "table"
                ? resolution.table.label
                : undefined
            }
            onOpenBill={() => {
              setIsOrderHistorySheetOpen(false);
              setIsBillSheetOpen(true);
            }}
          />
        )}

        {/* =================================================================
            3. Vỏ Khung Xem Trước Thực Đơn (Menu Customer Shell P2-G02)
           ================================================================= */}
        <div className="pt-2">
          {shouldShowCompletionCard ? (
            <CustomerSettledTableCard
              settledAt={customerBillState.bill?.settledAt}
              isReloading={isReloading}
              onStartNewOrder={() => {
                setIsOrderingNewSession(true);
                cartActions.clearCart();
              }}
              onOpenBill={() => setIsBillSheetOpen(true)}
              onReload={() => {
                setIsReloading(true);
                window.location.reload();
              }}
            />
          ) : (
            <MenuPreviewSection
              categories={menuCategories}
              items={menuItems}
              isTableVerified={isTableVerified && !isCheckoutPending}
              isCheckoutPending={isCheckoutPending}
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
          onOpenCart={handleOpenCartSheet}
        />
      )}

      {/* =================================================================
          5. Khung Trượt Chi Tiết & Tùy Chọn Món Ăn (Item Detail Sheet P2-G02)
         ================================================================= */}
      {isDetailOpen && selectedItemForDetail && (
        <ItemDetailSheet
          item={selectedItemForDetail}
          storeName={resolution.store.name}
          isOpen={isDetailOpen}
          onClose={() => setIsDetailOpen(false)}
          canAddToCart={
            !isCheckoutPending &&
            !shouldShowCompletionCard &&
            admissionView.acceptingOrders
          }
          isTableVerified={isTableVerified}
          isCheckoutPending={isCheckoutPending}
          isTakeaway={isTakeaway}
          orderingAccess={orderingAccess}
          effectiveTableEntryMode={effectiveMode}
          requiresPinEntry={showPinVerification}
          onSelectItem={handleSelectItem}
        />
      )}

      {/* =================================================================
          6. Khung Giỏ Hàng & Xem Lại Đơn (Customer Cart Sheet P2-G03)
         ================================================================= */}
      {(isCartSheetOpen || hasOpenedCart) && (
        <CartSheet
          isOpen={isCartSheetOpen}
          onClose={() => setIsCartSheetOpen(false)}
          cartState={cartState}
          cartActions={cartActions}
          readiness={readiness}
          admission={admissionView}
          isTakeaway={isTakeaway}
          enableCashTakeaway={enableCashTakeaway}
          tableLabel={tableLabel || "Bàn"}
          storeName={resolution.store.name}
          qrCode={qrCode}
          isTableVerified={isTableVerified}
          orderingAccess={orderingAccess}
          effectiveTableEntryMode={effectiveMode}
          requiresPinEntry={showPinVerification}
          onRefreshTableStatus={handleRetryResolve}
          isRefreshingTableStatus={refreshing}
          menuItems={menuItems}
          isDemo={false}
          onOrderConfirmed={handleOrderConfirmed}
          activeOrder={shouldShowActiveOrder ? effectiveActiveOrder : null}
          isCheckoutPending={isCheckoutPending}
          isSessionClosed={shouldShowCompletionCard}
          isTableInUse={isTableInUse}
          onOpenBill={() => setIsBillSheetOpen(true)}
          onTrackOrder={handleTrackOrder}
          onGoToVerifyTable={() => {
            const input = document.querySelector<HTMLInputElement>(
              'input[name="sessionCode"]',
            );
            if (input) {
              input.focus();
              input.scrollIntoView({ behavior: "smooth", block: "center" });
              return;
            }
            const card = document.getElementById("table-entry-auth-card");
            if (card) {
              card.scrollIntoView({ behavior: "smooth", block: "center" });
              card.querySelector<HTMLButtonElement>("button")?.focus();
            }
          }}
        />
      )}

      {/* =================================================================
          7. Khung Xem Hóa Đơn Bàn & Lượt Gọi Món (P5-G01 / P5-G02 / P5-HF01)
         ================================================================= */}
      {isBillSheetOpen && (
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
          orderingAccess={orderingAccess}
          onOrderMore={() => {
            setIsBillSheetOpen(false);
          }}
        />
      )}
    </div>
  );
};
