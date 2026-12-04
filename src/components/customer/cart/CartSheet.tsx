"use client";

/**
 * CUSTOMER CART SHEET COMPONENT — QR Ordering Minimal MVP
 *
 * Giao diện giỏ hàng & đặt món trực tiếp tại bàn / mang đi:
 * - Hiển thị dạng Bottom Sheet trên Mobile (<640px) và Slide-over Panel bên phải trên Desktop (>=640px).
 * - Tương thích 100% với phong cách Minimal Emerald (Primary #1D725E, nền trắng, viền #E9ECEA).
 * - Gộp xác nhận đặt món trực tiếp trong Giỏ hàng (không qua bước xem lại trung gian):
 *   + Dine-in: bấm "Xác nhận đặt món ->" gửi thẳng xuống bếp và chuyển sang OrderConfirmedView.
 *   + Takeaway: bấm "Tiếp tục thanh toán VietQR ->" chuyển sang TakeawayPaymentView.
 */

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  ShoppingBag,
  ArrowRight,
  AlertCircle,
  AlertTriangle,
  RefreshCw,
  Receipt,
  CheckCircle2,
  Lock,
  Loader2,
  Clock,
} from "lucide-react";
import type {
  MenuItem,
  OrderDetail,
  TableEntryMode,
  TableOrderingAccess,
} from "@contracts";
import { resolveTableUnverifiedReason } from "../table-entry-state";
import type {
  CustomerCartState,
  CustomerCartActions,
  CartReadiness,
  CustomerCartItem,
} from "./types";
import { Badge, Drawer } from "@/components/ui";
import { formatVndPrice } from "@/lib/format/currency";
import { CartLineItem } from "./CartLineItem";
import { EditCartItemDialog } from "./EditCartItemDialog";
import { CheckoutStatusBanners } from "./CheckoutStatusBanners";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useDineInCheckout } from "../order/useDineInCheckout";
import { OrderConfirmedView } from "../order/OrderConfirmedView";
import { TakeawayPaymentView } from "../payment/TakeawayPaymentView";
import type {
  OrderAdmissionView,
  SubmitAvailability,
} from "../../shared/admission-types";
import {
  type ActiveOrderSummary,
  getOrderStatusBadgeConfig,
  getOrderStatusSubtitle,
} from "../order/active-order-storage";

export type { ActiveOrderSummary };

interface CartSheetProps {
  isOpen: boolean;
  onClose: () => void;
  cartState: CustomerCartState;
  cartActions: CustomerCartActions;
  readiness: CartReadiness;
  admission?: OrderAdmissionView;
  submitAvailability?: SubmitAvailability;
  isTakeaway?: boolean;
  enableCashTakeaway?: boolean;
  tableLabel?: string;
  storeName?: string;
  qrCode?: string;
  isTableVerified?: boolean;
  orderingAccess?: TableOrderingAccess;
  effectiveTableEntryMode?: TableEntryMode;
  requiresPinEntry?: boolean;
  onRefreshTableStatus?: () => void;
  isRefreshingTableStatus?: boolean;
  menuItems?: MenuItem[];
  onGoToVerifyTable?: () => void;
  isDemo?: boolean;
  className?: string;
  onOrderConfirmed?: (order: OrderDetail) => void;
  activeOrder?: ActiveOrderSummary | null;
  onTrackOrder?: (orderId: string) => void;
  isCheckoutPending?: boolean;
  isSessionClosed?: boolean;
  isTableInUse?: boolean;
  onOpenBill?: () => void;
}

export const CartSheet: React.FC<CartSheetProps> = ({
  isOpen,
  onClose,
  cartState,
  cartActions,
  readiness,
  admission,
  submitAvailability,
  isTakeaway = false,
  enableCashTakeaway = true,
  tableLabel = "Bàn",
  qrCode = "",
  isTableVerified = false,
  orderingAccess,
  effectiveTableEntryMode,
  requiresPinEntry,
  onRefreshTableStatus,
  isRefreshingTableStatus = false,
  menuItems = [],
  onGoToVerifyTable,
  isDemo = false,
  className = "",
  onOrderConfirmed,
  activeOrder,
  onTrackOrder,
  isCheckoutPending = false,
  isSessionClosed = false,
  isTableInUse: isTableInUseProp = false,
  onOpenBill,
}) => {
  const router = useRouter();

  // Khóa cuộn trang khi mở CartSheet (Drawer)
  useScrollLock(isOpen);

  const unverifiedReason = resolveTableUnverifiedReason({
    orderingAccess,
    effectiveTableEntryMode,
    requiresPinEntry,
  });

  const unverifiedErrorMessage =
    unverifiedReason === "session_unopened"
      ? "Bàn chưa mở lượt phục vụ. Vui lòng nhờ nhân viên mở bàn."
      : unverifiedReason === "grant_expired"
        ? "Quyền truy cập bàn đã hết hạn. Vui lòng kiểm tra lại hoặc nhờ nhân viên hỗ trợ."
        : unverifiedReason === "admission_disabled"
          ? "Quán đang tạm dừng nhận đơn tại bàn."
          : unverifiedReason === "location_required"
            ? "Vui lòng xác nhận vị trí tại quán trước khi gửi đơn."
            : unverifiedReason === "verification_unavailable"
              ? "Trạng thái bàn chưa sẵn sàng. Vui lòng kiểm tra lại trước khi gửi đơn."
              : "Vui lòng nhập mã PIN bàn trước khi gửi đơn.";

  const handleRefreshTable = () => {
    if (onRefreshTableStatus) {
      onRefreshTableStatus();
    } else {
      void cartActions?.refresh?.();
    }
  };

  // Hook xử lý checkout đặt món Dine-in / Takeaway được giữ tại CartSheet để giữ nguyên intent (F01)
  const checkout = useDineInCheckout({
    qrCode,
    isTableVerified,
    isTakeaway,
    unverifiedMessage: unverifiedErrorMessage,
    prepareOrderDraft: cartActions?.prepareOrderDraft,
    clearCart: cartActions?.clearCart,
    refreshCart: cartActions?.refresh,
    onOrderConfirmed,
    isDemo,
  });

  // State mở dialog sửa món
  const [editingItem, setEditingItem] = useState<CustomerCartItem | null>(null);
  // State làm mới & gửi đơn trực tiếp
  const [isPreparingSubmit, setIsPreparingSubmit] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState<boolean>(false);

  const isCartLocked =
    checkout.status === "uncertain" ||
    checkout.status === "submitting" ||
    isPreparingSubmit;

  // 1. Kiểm tra trạng thái tạm dừng nhận đơn cho chế độ hiện tại
  const isPaused = Boolean(
    (admission &&
      !admission.acceptingOrders &&
      (isTakeaway
        ? admission.type === "takeaway"
        : admission.type === "dine_in")) ||
    submitAvailability?.state === "paused",
  );

  // 2. Kiểm tra trạng thái giới hạn tần suất (Rate Limiting HTTP 429)
  const isRateLimited = Boolean(
    checkout.error?.code === "RATE_LIMITED" ||
    submitAvailability?.state === "rate_limited",
  );
  const initialRetryWait =
    checkout.error?.retryAfterSeconds ??
    (submitAvailability?.state === "rate_limited"
      ? submitAvailability.retryAfterSeconds
      : undefined) ??
    0;

  const [countdown, setCountdown] = useState<number>(() => {
    return isRateLimited && initialRetryWait > 0 ? initialRetryWait : 0;
  });

  useEffect(() => {
    if (!isRateLimited || initialRetryWait <= 0) {
      return;
    }

    const targetTime = Date.now() + initialRetryWait * 1000;
    const timer = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((targetTime - Date.now()) / 1000),
      );
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isRateLimited, initialRetryWait]);

  // 3. Kiểm tra thay đổi thực đơn / giá / tình trạng hết hàng
  const isMenuChanged = Boolean(
    checkout.error?.code === "PRICE_CHANGED" ||
    checkout.error?.code === "ITEM_UNAVAILABLE" ||
    checkout.error?.code === "OUT_OF_STOCK" ||
    checkout.error?.isMenuError ||
    readiness.hasPriceChanges,
  );

  const canConfirmPriceChanges = Boolean(
    isMenuChanged &&
    !readiness.hasUnavailableItems &&
    !readiness.hasInvalidOptions &&
    !readiness.noteReviewRequired &&
    !readiness.contextChanged &&
    cartActions.confirmReview,
  );

  // 4. Kiểm tra hệ thống quá tải / HTTP 503 / STORE_AT_CAPACITY
  const isOverloaded = Boolean(
    checkout.error?.code === "STORE_AT_CAPACITY" ||
    checkout.error?.code === "TEMPORARILY_UNAVAILABLE" ||
    (checkout.error?.code === "INTERNAL_ERROR" &&
      checkout.status === "error") ||
    submitAvailability?.state === "unavailable",
  );

  // 5. Kiểm tra bàn đang được sử dụng bởi thiết bị khác (HTTP 409 TABLE_IN_USE)
  const isTableInUse = Boolean(
    isTableInUseProp ||
    checkout.error?.code === "TABLE_IN_USE" ||
    checkout.error?.isTableInUse,
  );

  const handleAnimatedClose = useCallback(() => {
    setIsClosing((prev) => {
      if (prev) return prev;
      setTimeout(() => {
        onClose();
        setIsClosing(false);
      }, 200);
      return true;
    });
  }, [onClose]);

  // Reset state cục bộ khi sheet được mở lại
  const [prevIsOpen, setPrevIsOpen] = useState<boolean>(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setEditingItem(null);
      setSubmitError(null);
    }
  }

  // Làm mới thực đơn & phiên bàn khi mở Giỏ hàng; reset đơn confirmed cũ nếu có
  useEffect(() => {
    if (!isOpen) return;
    if (checkout.status === "confirmed") {
      checkout.resetCheckout();
    }
    if (!isDemo && cartActions.refresh) {
      void cartActions.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Đóng bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen && !editingItem) {
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, editingItem, handleAnimatedClose]);

  const clearCheckoutErrorIfNeeded = useCallback(() => {
    setSubmitError(null);
    if (checkout.status === "error") {
      checkout.resetCheckout();
    }
  }, [checkout]);

  const handleConfirmPriceChanges = () => {
    clearCheckoutErrorIfNeeded();
    cartActions.confirmReview?.();
  };

  // Gửi thẳng đơn đặt món xuống bếp (hoặc tạo thanh toán VietQR cho Mang đi)
  const handleConfirmOrder = async () => {
    if (isPreparingSubmit || checkout.status === "submitting") return;
    setSubmitError(null);

    if (checkout.status === "uncertain") {
      await checkout.retryUncertainOrder();
      return;
    }

    if (!canSubmit) return;

    setIsPreparingSubmit(true);
    try {
      if (cartActions.refresh && !isDemo) {
        const res = await cartActions.refresh();
        if (!res.ok) {
          setSubmitError(res.issue.message || "Không thể cập nhật thực đơn.");
          return;
        }
      }

      // Nếu giỏ chỉ bị đánh dấu MENU_CHANGED do reload (chưa đồng bộ revision)
      // và không có thay đổi giá/hết món/tùy chọn/ngữ cảnh nào, đồng bộ revision trước khi gửi.
      const draftCheck = cartActions.prepareOrderDraft?.();
      if (
        draftCheck &&
        !draftCheck.ok &&
        draftCheck.issue.code === "MENU_CHANGED" &&
        cartActions.confirmReview
      ) {
        const confirmRes = cartActions.confirmReview();
        if (!confirmRes.ok) {
          setSubmitError(confirmRes.issue.message);
          return;
        }
      }

      await checkout.submitOrder();
    } finally {
      setIsPreparingSubmit(false);
    }
  };

  if (!isOpen) return null;

  const { items, totalQuantity, subtotalVnd, isStorageAvailable } = cartState;
  const formattedSubtotal =
    subtotalVnd === null
      ? "Không thể tính tổng"
      : formatVndPrice(subtotalVnd);

  const canSubmitDineIn =
    readiness.canProceedToReview &&
    subtotalVnd !== null &&
    items.length > 0 &&
    isTableVerified &&
    !isCheckoutPending &&
    !isSessionClosed &&
    !isPaused &&
    !isMenuChanged &&
    !isTableInUse &&
    countdown === 0 &&
    checkout.status !== "submitting" &&
    !isPreparingSubmit;

  const canSubmitTakeaway =
    readiness.canProceedToReview &&
    subtotalVnd !== null &&
    items.length > 0 &&
    !isPaused &&
    !isMenuChanged &&
    countdown === 0 &&
    checkout.status !== "submitting" &&
    !isPreparingSubmit;

  const canSubmit = isTakeaway ? canSubmitTakeaway : canSubmitDineIn;

  // Tìm MenuItem gốc cho dialog sửa món nếu có
  const activeMenuItem = editingItem
    ? menuItems.find((m) => m.id === editingItem.menuItemId) || null
    : null;

  const isConfirmedTakeawayPayment =
    checkout.status === "confirmed" &&
    checkout.confirmedOrder &&
    checkout.confirmedOrder.type === "takeaway" &&
    (checkout.confirmedOrder.status === "pending_payment" ||
      checkout.confirmedOrder.status === "payment_exception" ||
      (checkout.confirmedOrder.status === "cancelled" &&
        checkout.confirmedOrder.payment.kind === "takeaway" &&
        checkout.confirmedOrder.payment.status === "expired"));

  const isConfirmedOrderView =
    checkout.status === "confirmed" &&
    checkout.confirmedOrder &&
    !isConfirmedTakeawayPayment;

  return (
    <>
      <Drawer
        isClosing={isClosing}
        onClose={handleAnimatedClose}
        maxWidthClass="sm:max-w-md"
        surfaceClass="bg-white"
        borderColorClass="border-[#E9ECEA]"
        className={className}
        aria-labelledby="cart-sheet-title"
      >
        {isConfirmedTakeawayPayment && checkout.confirmedOrder ? (
          <TakeawayPaymentView
            order={checkout.confirmedOrder}
            qrCode={qrCode}
            enableCashTakeaway={enableCashTakeaway}
            className="h-full max-h-full"
            onBackToMenu={() => {
              checkout.resetCheckout();
              handleAnimatedClose();
            }}
            onTrackOrder={(orderId) => {
              router.push(
                `/order/${encodeURIComponent(orderId)}?qrCode=${encodeURIComponent(qrCode)}`,
              );
            }}
            onPaymentRenewed={(order) => {
              router.replace(
                `/order/${encodeURIComponent(order.id)}?qrCode=${encodeURIComponent(qrCode)}`,
              );
            }}
          />
        ) : isConfirmedOrderView && checkout.confirmedOrder ? (
          <OrderConfirmedView
            order={checkout.confirmedOrder}
            qrCode={qrCode}
            tableLabel={tableLabel}
            className="flex-1 min-h-0"
            onOrderMore={() => {
              checkout.resetCheckout();
              handleAnimatedClose();
            }}
            onTrackOrder={(orderId) => {
              router.push(
                `/order/${encodeURIComponent(orderId)}?qrCode=${encodeURIComponent(qrCode)}`,
              );
            }}
          />
        ) : (
          <div className="flex flex-col flex-1 min-h-0">
            {/* 1. Header Giỏ hàng */}
            <div className="p-4 bg-white border-b border-[#E9ECEA] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      id="cart-sheet-title"
                      className="text-base font-bold text-[#1D2522]"
                    >
                      Giỏ hàng
                    </h3>
                  </div>
                </div>
              </div>

              {/* Nút đóng (X) đạt touch target >= 44px */}
              <button
                type="button"
                onClick={handleAnimatedClose}
                className="w-11 h-11 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] text-[#55605C] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Đóng giỏ hàng"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Cảnh báo storage bị hạn chế nếu có */}
            {!isStorageAvailable && (
              <div className="px-4 py-2 bg-[#FFFAEB] border-b border-[#FEDF89] text-[11px] text-[#B54708] flex items-center gap-1.5">
                <AlertTriangle
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Bạn đang duyệt riêng tư nên giỏ hàng chỉ được lưu tạm trong lần
                  mở này.
                </span>
              </div>
            )}

            {/* Cảnh báo phiên bàn thay đổi (Cross-QR / Context change) */}
            {readiness.contextChanged && (
              <div className="px-4 py-2.5 bg-[#FFFAEB] border-b border-[#FEDF89] text-xs text-[#B54708] flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle
                    className="w-4 h-4 shrink-0 text-[#B54708]"
                    aria-hidden="true"
                  />
                  <span>
                    Thông tin bàn đã thay đổi. Vui lòng cập nhật giỏ hàng.
                  </span>
                </div>
                {cartActions.confirmContextChange && (
                  <button
                    type="button"
                    onClick={() => {
                      clearCheckoutErrorIfNeeded();
                      cartActions.confirmContextChange?.();
                    }}
                    className="min-h-9 px-2.5 rounded-lg text-xs font-bold text-[#B54708] underline hover:bg-[#FEF0C7]/60 whitespace-nowrap shrink-0 inline-flex items-center"
                  >
                    Cập nhật
                  </button>
                )}
              </div>
            )}

            {/* Cảnh báo bàn chưa xác nhận / chưa mở lượt phục vụ trong chế độ Dine-in */}
            {!isTakeaway &&
              !isTableVerified &&
              !isTableInUse &&
              !isSessionClosed &&
              items.length > 0 && (
                <div className="px-4 py-2 bg-[#FEF6EE] border-b border-[#F9DBAF] text-xs text-[#8A4D00] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertCircle
                      className="w-4 h-4 shrink-0 text-[#8A4D00]"
                      aria-hidden="true"
                    />
                    <span>
                      {unverifiedReason === "session_unopened"
                        ? "Bàn chưa mở lượt phục vụ. Vui lòng nhờ nhân viên mở bàn."
                        : unverifiedReason === "grant_expired"
                          ? "Quyền truy cập bàn đã hết hạn. Vui lòng nhờ nhân viên hỗ trợ."
                          : unverifiedReason === "admission_disabled"
                            ? "Quán đang tạm dừng nhận đơn tại bàn."
                            : unverifiedReason === "location_required"
                              ? "Cần xác nhận vị trí tại quán để gọi món."
                              : unverifiedReason === "verification_unavailable"
                                ? "Trạng thái bàn chưa sẵn sàng để gọi món."
                                : "Cần nhập mã PIN bàn để gọi món."}
                    </span>
                  </div>
                  {unverifiedReason === "pin_required" ||
                  unverifiedReason === "location_required"
                    ? onGoToVerifyTable && (
                        <button
                          type="button"
                          onClick={() => {
                            handleAnimatedClose();
                            onGoToVerifyTable();
                          }}
                          className="min-h-9 px-2.5 rounded-lg text-xs font-bold text-[#8A4D00] underline hover:bg-[#F9DBAF]/40 whitespace-nowrap shrink-0 inline-flex items-center"
                        >
                          {unverifiedReason === "location_required"
                            ? "Xác nhận vị trí"
                            : "Nhập mã PIN"}
                        </button>
                      )
                    : unverifiedReason !== "admission_disabled" && (
                        <button
                          type="button"
                          onClick={handleRefreshTable}
                          disabled={isRefreshingTableStatus}
                          className="min-h-9 px-2.5 rounded-lg text-xs font-bold text-[#8A4D00] underline hover:bg-[#F9DBAF]/40 whitespace-nowrap shrink-0 inline-flex items-center disabled:opacity-50"
                        >
                          Kiểm tra lại
                        </button>
                      )}
                </div>
              )}

            {/* 2. Danh sách món & trạng thái cuộn mượt mà (Flat UI) */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white">
              {items.length > 0 && (
                <div className="px-4 pt-3 space-y-2.5 empty:hidden">
                  <CheckoutStatusBanners
                    checkout={checkout}
                    isTakeaway={isTakeaway}
                    isPaused={isPaused}
                    isOverloaded={isOverloaded}
                    isRateLimited={isRateLimited}
                    isMenuChanged={isMenuChanged}
                    isTableInUse={isTableInUse}
                    countdown={countdown}
                    submitAvailability={submitAvailability}
                    admissionMessage={admission?.message}
                    unverifiedReason={unverifiedReason}
                    onConfirmPriceChanges={handleConfirmPriceChanges}
                    canConfirmPriceChanges={canConfirmPriceChanges}
                    onGoToVerifyTable={() => {
                      handleAnimatedClose();
                      onGoToVerifyTable?.();
                    }}
                    onRefreshTableStatus={handleRefreshTable}
                  />
                </div>
              )}

              {items.length === 0 ? (
                /* ===============================================================
                    TRẠNG THÁI GIỎ HÀNG RỖNG / PHIÊN BÀN ĐÃ ĐÓNG
                   =============================================================== */
                isSessionClosed ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4 space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] flex items-center justify-center">
                      <CheckCircle2
                        className="w-8 h-8 text-[#027A48]"
                        aria-hidden="true"
                      />
                    </div>
                    <h4 className="text-base font-bold text-[#1D2522]">
                      Lượt phục vụ đã kết thúc
                    </h4>
                    <p className="text-xs text-[#55605C] max-w-xs leading-relaxed">
                      Hóa đơn bàn đã được thanh toán. Cảm ơn bạn đã dùng bữa!
                    </p>

                    {onOpenBill && (
                      <button
                        type="button"
                        onClick={() => {
                          handleAnimatedClose();
                          onOpenBill();
                        }}
                        className="mt-3 h-11 px-5 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white flex items-center justify-center gap-2 transition-colors"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>Xem lại hóa đơn bàn</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                    <div className="w-16 h-16 rounded-2xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center mb-3">
                      <ShoppingBag className="w-8 h-8" aria-hidden="true" />
                    </div>
                    <h4 className="text-base font-bold text-[#1D2522]">
                      Giỏ hàng đang trống
                    </h4>
                    <p className="text-xs text-[#727B77] mt-1 max-w-xs">
                      Bạn chưa chọn món nào vào giỏ. Hãy xem thực đơn và chọn
                      những món bạn yêu thích nhé!
                    </p>

                    <button
                      type="button"
                      onClick={handleAnimatedClose}
                      className="mt-5 h-11 px-5 rounded-xl text-xs font-bold bg-[#1D725E] hover:bg-[#165B4B] text-white transition-colors"
                    >
                      Chọn món ngay
                    </button>

                    {/* Thẻ theo dõi đơn hàng đang phục vụ nếu có */}
                    {activeOrder &&
                      (() => {
                        const statusConfig = getOrderStatusBadgeConfig(
                          activeOrder.status,
                        );
                        return (
                          <div className="mt-4 p-3.5 bg-[#F7F8F7] border border-[#C6E7DC] rounded-2xl text-left w-full max-w-xs">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-[#1D2522]">
                                Đơn #
                                {String(activeOrder.ticketNo).padStart(3, "0")}
                              </span>
                              <Badge
                                variant={statusConfig.variant}
                                size="xs"
                                className={statusConfig.badgeClass}
                              >
                                {statusConfig.label}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-[#55605C]">
                              {getOrderStatusSubtitle(activeOrder, false)}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                handleAnimatedClose();
                                onTrackOrder?.(activeOrder.id);
                              }}
                              className="mt-2.5 w-full h-9 rounded-xl bg-[#1D725E] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#165B4B] transition-colors"
                            >
                              <span>
                                {statusConfig.isCompleted
                                  ? "Xem chi tiết đơn này"
                                  : "Xem tiến độ đơn này"}
                              </span>
                              <ArrowRight
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        );
                      })()}
                  </div>
                )
              ) : (
                /* ===============================================================
                    DANH SÁCH MÓN ĐÃ CHỌN (Flat UI list với divide-y)
                   =============================================================== */
                <div>
                  <div className="px-4 pt-3 pb-2 border-b border-[#E9ECEA] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#55605C] uppercase tracking-wider">
                      Món đã chọn ({totalQuantity})
                    </span>
                    <button
                      type="button"
                      disabled={isCartLocked}
                      onClick={() => {
                        clearCheckoutErrorIfNeeded();
                        cartActions.clearCart();
                      }}
                      className="min-h-9 px-2.5 -mr-2 rounded-lg text-xs font-semibold text-[#B42318] hover:bg-[#FEF3F2] hover:underline inline-flex items-center whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Xóa tất cả
                    </button>
                  </div>

                  <div className="divide-y divide-[#E9ECEA]">
                    {items.map((it) => (
                      <CartLineItem
                        key={it.lineId}
                        item={it}
                        disabled={isCartLocked}
                        onUpdateQuantity={(lineId, delta) => {
                          clearCheckoutErrorIfNeeded();
                          cartActions.updateQuantity(lineId, delta);
                        }}
                        onRemove={(lineId) => {
                          clearCheckoutErrorIfNeeded();
                          cartActions.removeLine(lineId);
                        }}
                        onEdit={(target) => setEditingItem(target)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 3. Khung Đáy: Tổng cộng, Hướng dẫn thanh toán & Nút Xác nhận đặt món */}
            {items.length > 0 && (
              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-[#E9ECEA] space-y-3 shrink-0">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <span className="text-xs text-[#727B77] block">
                      Tổng cộng:
                    </span>
                    <span className="text-lg font-bold text-[#1D2522] tracking-tight">
                      {formattedSubtotal}
                    </span>
                  </div>

                  <span className="text-xs font-medium text-[#727B77]">
                    ({totalQuantity} phần)
                  </span>
                </div>

                {/* Hướng dẫn thanh toán ngay phía trên nút Xác nhận đặt món */}
                {!isTakeaway &&
                  !isCheckoutPending &&
                  !isSessionClosed &&
                  !isTableInUse && (
                    <div className="p-3 rounded-xl bg-[#E8F4F0] border border-[#C6E7DC] text-xs text-[#1D725E] leading-relaxed">
                      Bếp sẽ làm món ngay sau khi xác nhận. Bạn thanh toán khi
                      kết thúc bữa ăn.
                    </div>
                  )}

                {isTakeaway && !isPaused && (
                  <div className="p-3 rounded-xl bg-[#F0F9FF] border border-[#B9E6FE] text-xs text-[#026AA2] leading-relaxed">
                    Đơn mang đi sẽ thanh toán trước khi bếp bắt đầu làm món.
                  </div>
                )}

                {checkout.status === "submitting" || isPreparingSubmit ? (
                  <button
                    type="button"
                    disabled={true}
                    className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E]/70 text-white flex items-center justify-center gap-2 cursor-wait"
                    aria-label={
                      isTakeaway
                        ? "Đang tạo đơn mang đi"
                        : "Đang gửi đơn đặt món"
                    }
                  >
                    <Loader2
                      className="w-4 h-4 animate-spin text-white"
                      aria-hidden="true"
                    />
                    <span>
                      {isTakeaway
                        ? "Đang tạo đơn..."
                        : "Đang gửi đơn..."}
                    </span>
                  </button>
                ) : checkout.status === "uncertain" ? (
                  <button
                    type="button"
                    onClick={() => void checkout.retryUncertainOrder()}
                    className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white"
                    aria-label="Kiểm tra lại trạng thái đơn"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Kiểm tra lại trạng thái đơn</span>
                  </button>
                ) : isCheckoutPending ? (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[11px] text-[#D92D20] space-y-1">
                      <p className="font-bold">
                        Bàn đang thanh toán.
                      </p>
                      <p className="text-[#55605C]">
                        Tạm thời không thể gọi thêm món lúc này. Nếu cần hỗ trợ,
                        vui lòng báo nhân viên.
                      </p>
                    </div>
                    {onOpenBill && (
                      <button
                        type="button"
                        onClick={() => {
                          handleAnimatedClose();
                          onOpenBill();
                        }}
                        className="w-full h-11 rounded-xl text-xs font-bold bg-[#E8F4F0] border border-[#35977D]/40 text-[#1D725E] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>Xem hóa đơn bàn</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={true}
                      className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#F1F3F2] text-[#A0A8A5] cursor-not-allowed flex items-center justify-center"
                    >
                      Bàn đang thanh toán
                    </button>
                  </div>
                ) : isSessionClosed ? (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] text-[11px] text-[#027A48]">
                      <p className="font-bold">
                        Hóa đơn bàn đã được thanh toán.
                      </p>
                      <p className="text-[#55605C] mt-0.5">
                        Vui lòng liên hệ nhân viên nếu bạn muốn gọi thêm món mới.
                      </p>
                    </div>
                    {onOpenBill && (
                      <button
                        type="button"
                        onClick={() => {
                          handleAnimatedClose();
                          onOpenBill();
                        }}
                        className="w-full h-11 rounded-xl text-xs font-bold bg-[#E8F4F0] border border-[#35977D]/40 text-[#1D725E] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Receipt className="w-4 h-4" />
                        <span>Xem lại hóa đơn bàn</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={true}
                      className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#F1F3F2] text-[#A0A8A5] cursor-not-allowed flex items-center justify-center"
                    >
                      Lượt phục vụ đã kết thúc
                    </button>
                  </div>
                ) : isTableInUse ? (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl bg-[#FEF6EE] border border-[#F9DBAF] text-[11px] text-[#8A4D00]">
                      <p className="font-bold">Bàn đang có khách dùng</p>
                      <p className="mt-0.5 leading-relaxed">
                        Bàn này đã có người đặt món. Hãy dùng điện thoại đã đặt
                        trước đó hoặc liên hệ nhân viên.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={true}
                      className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#F1F3F2] text-[#A0A8A5] cursor-not-allowed flex items-center justify-center gap-1.5"
                    >
                      <Lock className="w-4 h-4 text-[#A0A8A5]" />
                      <span>Bàn đang có khách đặt món</span>
                    </button>
                  </div>
                ) : isMenuChanged && canConfirmPriceChanges ? (
                  <button
                    type="button"
                    onClick={handleConfirmPriceChanges}
                    className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#D92D20] hover:bg-[#B42318] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20]"
                    aria-label="Cập nhật giá mới theo thực đơn"
                  >
                    <span>Cập nhật theo thực đơn mới</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : isPaused ? (
                  <button
                    type="button"
                    disabled={true}
                    className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#FAFBFB] text-[#A0A8A5] border border-[#E9ECEA] flex items-center justify-center gap-2 cursor-not-allowed"
                    aria-label="Quán đang tạm dừng nhận đơn"
                  >
                    <span>Quán đang tạm dừng nhận đơn</span>
                  </button>
                ) : countdown > 0 ? (
                  <button
                    type="button"
                    disabled={true}
                    className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#FAFBFB] text-[#A0A8A5] border border-[#E9ECEA] flex items-center justify-center gap-2 cursor-not-allowed"
                    aria-label={`Vui lòng chờ ${countdown} giây để thử lại`}
                  >
                    <Clock className="w-4 h-4 text-[#A0A8A5]" />
                    <span>Vui lòng chờ {countdown}s để thử lại</span>
                  </button>
                ) : !isTakeaway && !isTableVerified ? (
                  unverifiedReason === "admission_disabled" ? (
                    <button
                      type="button"
                      disabled={true}
                      className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#FAFBFB] text-[#A0A8A5] border border-[#E9ECEA] flex items-center justify-center gap-2 cursor-not-allowed"
                      aria-label="Quán đang tạm dừng nhận đơn tại bàn"
                    >
                      <span>Quán đang tạm dừng nhận đơn</span>
                    </button>
                  ) : unverifiedReason === "pin_required" ||
                    unverifiedReason === "location_required" ? (
                    <button
                      type="button"
                      onClick={() => {
                        handleAnimatedClose();
                        onGoToVerifyTable?.();
                      }}
                      className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#FEF6EE] hover:bg-[#FDE8D3] text-[#B54708] border border-[#F9DBAF] flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B54708]"
                      aria-label={
                        unverifiedReason === "location_required"
                          ? "Xác nhận vị trí bàn để đặt món"
                          : "Nhập mã PIN bàn để đặt món"
                      }
                    >
                      <span>
                        {unverifiedReason === "location_required"
                          ? "Xác nhận vị trí bàn để đặt món"
                          : "Nhập mã PIN bàn để đặt món"}
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRefreshTable}
                      disabled={isRefreshingTableStatus}
                      className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#FEF6EE] hover:bg-[#FDE8D3] text-[#B54708] border border-[#F9DBAF] flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B54708] disabled:opacity-60"
                      aria-label="Kiểm tra lại trạng thái bàn"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${isRefreshingTableStatus ? "animate-spin" : ""}`}
                        aria-hidden="true"
                      />
                      <span>
                        {isRefreshingTableStatus
                          ? "Đang kiểm tra bàn..."
                          : "Kiểm tra lại trạng thái bàn"}
                      </span>
                    </button>
                  )
                ) : isTakeaway ? (
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => void handleConfirmOrder()}
                    className={`w-full h-12 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
                      !canSubmit
                        ? "bg-[#F1F3F2] text-[#A0A8A5] cursor-not-allowed"
                        : "bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white"
                    }`}
                    aria-label="Tiếp tục thanh toán đơn mang đi"
                  >
                    <span>Tiếp tục thanh toán</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canSubmit}
                    onClick={() => void handleConfirmOrder()}
                    className={`w-full h-12 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] ${
                      !canSubmit
                        ? "bg-[#F1F3F2] text-[#A0A8A5] cursor-not-allowed"
                        : "bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white"
                    }`}
                    aria-label="Xác nhận đặt món ăn tại bàn"
                  >
                    <span>Xác nhận đặt món</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                {/* Thông báo lý do nếu không thể gửi đơn */}
                {submitError ? (
                  <p className="text-[11px] text-[#B42318] text-center font-medium">
                    {submitError}
                  </p>
                ) : subtotalVnd === null ? (
                  <p className="text-[11px] text-[#B42318] text-center font-medium">
                    Tổng tiền vượt quá giới hạn cho phép. Vui lòng giảm bớt món.
                  </p>
                ) : readiness.hasUnavailableItems ? (
                  <p className="text-[11px] text-[#B42318] text-center font-medium">
                    Vui lòng xóa món đã hết hàng khỏi giỏ để tiếp tục.
                  </p>
                ) : null}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Hộp thoại chỉnh sửa tùy chọn món */}
      <EditCartItemDialog
        item={editingItem}
        menuItem={activeMenuItem}
        isOpen={!!editingItem}
        onClose={() => setEditingItem(null)}
        onSave={(lineId, updates) => {
          clearCheckoutErrorIfNeeded();
          return cartActions.editLine(lineId, updates);
        }}
      />
    </>
  );
};
