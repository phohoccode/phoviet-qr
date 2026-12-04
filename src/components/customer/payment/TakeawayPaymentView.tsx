"use client";

/**
 * TAKEAWAY PAYMENT VIEW — QR Ordering Minimal MVP (Upgraded VietQR Checkout)
 *
 * Bảo toàn cấu trúc Bottom Sheet / Sticky Header / Scrollable Body / Sticky Footer:
 * - Visual Hierarchy:
 *   1. Trạng thái gọn (hoặc cảnh báo khẩn cấp nếu lỗi/đối soát/mất mạng).
 *   2. Số tiền cần thanh toán & Mã QR sắc nét + Thao tác nhanh (Lưu QR, Phóng to, Chia sẻ, Mở app/trang thanh toán).
 *   3. Thông tin chuyển khoản bổ sung (Ngân hàng, Số tài khoản, Nội dung chuyển khoản).
 *   4. Hành động phụ (Thanh toán tiền mặt tại quầy, Chi tiết đơn hàng thu gọn).
 * - Sticky Footer CTA "Tôi đã chuyển khoản" chỉ kiểm tra lại trạng thái trên backend (kèm chống bấm liên tục),
 *   TUYỆT ĐỐI không tự ý xác nhận thanh toán thành công phía client.
 */

import React, { useState, useEffect } from "react";
import { useTakeawayPayment } from "./use-takeaway-payment";
import {
  ArrowLeft,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ArrowRight,
  Banknote,
  Loader2,
  PhoneCall,
} from "lucide-react";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { formatVndPrice } from "@/lib/format/currency";
import { PaymentQrPanel } from "./PaymentQrPanel";
import { PaymentStatusPanel } from "./PaymentStatusPanel";
import type { PaymentUiStatus, TakeawayPaymentViewProps } from "./types";
import { requestTakeawayCashPayment } from "@/features/orders/api-client";
import { Badge } from "@/components/ui";

export const TakeawayPaymentView: React.FC<TakeawayPaymentViewProps> = ({
  order: initialOrder,
  payment: paymentProp,
  uiStatus: externalUiStatus,
  connectionState,
  onRetryConnection,
  onCheckStatus,
  onRetryNewPayment,
  onPaymentRenewed,
  onBackToMenu,
  onTrackOrder,
  enableCashTakeaway = true,
  className = "",
}) => {
  const {
    currentOrder,
    activeStatus,
    isOnline,
    isExpiredLocal,
    isChecking,
    isCheckCooldown,
    manualCheckNotice,
    isExpiredRetrying,
    renewalError,
    amountVnd,
    reference,
    expiresAt,
    checkoutUrl,
    qrPayload,
    accessDenied,
    handleCheckStatus,
    handleManualCheckStatus,
    handleExpiredTrigger,
    handleExpiredRefresh,
  } = useTakeawayPayment({
    order: initialOrder,
    payment: paymentProp,
    uiStatus: externalUiStatus,
    onCheckStatus,
    onRetryNewPayment,
    onPaymentRenewed,
  });
  const [showItemDetails, setShowItemDetails] = useState(false);

  const isCashRequested = Boolean(
    (currentOrder.type === "takeaway" &&
      (currentOrder.cashPaymentRequested ||
        currentOrder.paymentMethod === "cash")) ||
    (currentOrder.payment as { cashPaymentRequested?: boolean } | undefined)
      ?.cashPaymentRequested,
  );
  const [userChoice, setUserChoice] = useState<"payos" | "cash" | null>(null);
  const paymentMode = userChoice ?? (isCashRequested ? "cash" : "payos");
  const [isRequestingCash, setIsRequestingCash] = useState(false);
  const [cashRequestError, setCashRequestError] = useState<string | null>(null);

  // Tự động chuyển màn hình khi backend xác nhận thanh toán thành công
  useEffect(() => {
    if (activeStatus === "paid") {
      const timer = setTimeout(() => {
        onTrackOrder?.(currentOrder.id);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [activeStatus, currentOrder.id, onTrackOrder]);

  const handleRequestCash = async () => {
    if (isRequestingCash) return;
    setIsRequestingCash(true);
    setCashRequestError(null);
    try {
      await requestTakeawayCashPayment(currentOrder.id, {
        requestId: crypto.randomUUID(),
      });
      setUserChoice("cash");
      await handleCheckStatus();
    } catch (err: unknown) {
      setCashRequestError(
        err instanceof Error
          ? err.message
          : "Chưa thể chọn thanh toán tiền mặt lúc này. Vui lòng thanh toán trực tiếp tại quầy.",
      );
    } finally {
      setIsRequestingCash(false);
    }
  };

  const formattedTotal = formatVndPrice(currentOrder.totalVnd);

  const heightClasses = className
    ? className
    : "h-screen h-[100dvh] max-h-screen max-h-[100dvh]";

  if (accessDenied)
    return (
      <div className="p-6 text-sm text-center" role="alert">
        <p>
          Không thể xem đơn này. Vui lòng thử tải lại hoặc liên hệ nhân viên.
        </p>
        <button
          type="button"
          onClick={handleCheckStatus}
          disabled={isChecking}
          className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#E8F4F0] text-[#1D725E] font-bold"
        >
          Thử tải lại
        </button>
        {onBackToMenu && (
          <button
            type="button"
            onClick={onBackToMenu}
            className="mt-4 ml-2 min-h-[44px] px-4 rounded-xl bg-[#F7F8F7] text-[#1D2522] font-semibold"
          >
            Quay lại thực đơn
          </button>
        )}
      </div>
    );

  const isOffline = !isOnline || connectionState?.mode === "offline";
  const effectiveStatus: PaymentUiStatus =
    isOffline && activeStatus !== "paid"
      ? "network_error"
      : isChecking && activeStatus === "pending_payment"
        ? "verifying"
        : activeStatus;

  const handleRetryStatus = () => {
    if (isOffline && onRetryConnection) {
      onRetryConnection();
    }
    void handleManualCheckStatus();
  };

  return (
    <div
      className={`w-full flex flex-col flex-1 min-h-0 bg-[#F5F6F5] text-[#1D2522] overflow-hidden ${heightClasses}`}
    >
      <div className="w-full max-w-lg mx-auto bg-white flex flex-col h-full max-h-full flex-1 min-h-0 shadow-sm overflow-hidden">
        {/* ===================================================================
            1. Sticky Header Thanh Điều Hướng (Cố định ở đỉnh, luôn hiển thị)
           =================================================================== */}
        <header className="px-4 py-3 border-b border-[#E9ECEA] bg-white flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToMenu && (
              <button
                type="button"
                onClick={onBackToMenu}
                className="w-11 h-11 shrink-0 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] active:scale-[0.97] text-[#1D2522] flex items-center justify-center transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Quay lại thực đơn"
              >
                <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-[#1D2522] leading-snug truncate">
                {paymentMode === "cash" && effectiveStatus !== "paid"
                  ? "Thanh toán tiền mặt"
                  : "Thanh toán VietQR"}
              </h1>
              <p className="text-[11px] text-[#55605C] mt-0.5 leading-snug truncate">
                Đơn mang đi · Nhận tại quầy
              </p>
            </div>
          </div>

          <Badge
            variant="info"
            size="md"
            icon={<ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />}
            className="shrink-0"
          >
            Mang đi
          </Badge>
        </header>

        {/* ===================================================================
            2. Vùng Cuộn Nội Dung Chính
           =================================================================== */}
        <div className="p-3.5 sm:p-4 space-y-3 flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F5F6F5]">
          {/* Panel trạng thái thanh toán (nhỏ gọn ở pending_payment để đẩy Số tiền + QR lên ngay màn hình đầu) */}
          <PaymentStatusPanel
            status={effectiveStatus}
            isCashWaiting={
              paymentMode === "cash" &&
              (effectiveStatus === "pending_payment" ||
                effectiveStatus === "verifying")
            }
            ticketNo={currentOrder.ticketNo}
            onCheckStatus={handleRetryStatus}
            onRetry={handleExpiredRefresh}
            retryLabel={onRetryNewPayment ? undefined : "Làm mới mã thanh toán"}
            isRetrying={isExpiredRetrying}
            onContactSupport={() => {
              const alertBox = document.getElementById("contact-cashier-alert");
              alertBox?.scrollIntoView({ behavior: "smooth" });
            }}
          />

          {renewalError && (
            <p role="alert" className="text-xs font-medium text-[#B42318]">
              {renewalError}
            </p>
          )}
          {cashRequestError && (
            <p role="alert" className="text-xs font-medium text-[#B42318]">
              {cashRequestError}
            </p>
          )}

          {/* Panel hiển thị phương thức thanh toán (ẩn khi đã paid) */}
          {effectiveStatus !== "paid" &&
            (paymentMode === "cash" ? (
              /* Thẻ Hướng Dẫn Thanh Toán Tiền Mặt */
              <div className="bg-white rounded-2xl border border-[#E9ECEA] p-4 shadow-xs space-y-3.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
                    <Banknote className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1D2522]">
                      Thanh toán tiền mặt tại quầy
                    </h2>
                    <p className="text-[11px] text-[#55605C]">
                      Vui lòng gửi tiền mặt cho nhân viên thu ngân
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F8F7] border border-[#E9ECEA] space-y-1.5 text-center">
                  <span className="text-[11px] font-bold text-[#55605C] uppercase tracking-wider block">
                    Tổng tiền cần thanh toán
                  </span>
                  <span className="text-2xl font-extrabold text-[#1D725E] tracking-tight tabular-nums block">
                    {formattedTotal}
                  </span>
                  <p className="text-xs text-[#55605C] pt-0.5">
                    Mã đơn:{" "}
                    <span className="font-bold text-[#1D2522] font-mono">
                      #
                      {currentOrder.ticketNo
                        ? String(currentOrder.ticketNo).padStart(3, "0")
                        : currentOrder.id.slice(0, 6).toUpperCase()}
                    </span>
                  </p>
                </div>

                <div className="space-y-2 text-xs text-[#55605C]">
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E8F4F0] text-[#1D725E] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <p>Đến quầy thu ngân và thông báo mã đơn hàng.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E8F4F0] text-[#1D725E] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <p>
                      Gửi đúng{" "}
                      <strong className="text-[#1D2522]">
                        {formattedTotal}
                      </strong>{" "}
                      tiền mặt cho nhân viên thu ngân.
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E8F4F0] text-[#1D725E] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      Sau khi thu ngân xác nhận, màn hình sẽ tự chuyển sang trang
                      nhận món.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-[#E8F4F0]/70 text-[#1D725E] text-xs font-semibold">
                  <Loader2
                    className="w-4 h-4 animate-spin motion-reduce:animate-none text-[#1D725E]"
                    aria-hidden="true"
                  />
                  <span>Đang chờ thu ngân xác nhận tiền mặt...</span>
                </div>

                {!isExpiredLocal && effectiveStatus !== "expired" && (
                  <div className="pt-2 text-center border-t border-[#E9ECEA]">
                    <button
                      type="button"
                      onClick={() => setUserChoice("payos")}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[#026AA2] hover:text-[#025684] hover:bg-[#F0F9FF] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ArrowLeft
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>Quay lại thanh toán bằng VietQR</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <PaymentQrPanel
                  amountVnd={amountVnd}
                  reference={reference}
                  qrPayload={qrPayload}
                  checkoutUrl={checkoutUrl}
                  expiresAt={expiresAt}
                  isExpired={isExpiredLocal || activeStatus === "expired"}
                  isOffline={isOffline}
                  onExpired={handleExpiredTrigger}
                />

                {/* Lựa chọn thanh toán tiền mặt tại quầy (hành động phụ) */}
                {enableCashTakeaway && (
                  <div className="p-3.5 rounded-2xl bg-white border border-[#E9ECEA] shadow-xs hover:border-[#35977D]/40 transition-colors">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
                          <Banknote className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#1D2522]">
                            Thanh toán tiền mặt tại quầy
                          </p>
                          <p className="text-[11px] text-[#55605C]">
                            Trả tiền mặt trực tiếp cho thu ngân
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isRequestingCash}
                        onClick={handleRequestCash}
                        className="min-h-[44px] px-3.5 rounded-xl text-xs font-bold bg-[#E8F4F0] hover:bg-[#D1EBE2] active:scale-[0.98] text-[#1D725E] transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 shrink-0 whitespace-nowrap disabled:opacity-60 flex items-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                      >
                        {isRequestingCash && (
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {isRequestingCash ? "Đang chuyển..." : "Chọn tiền mặt"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            ))}

          {/* Điểm cuộn hỗ trợ khi có lỗi thanh toán / cần đối soát */}
          {(effectiveStatus === "failed" ||
            effectiveStatus === "review_required") && (
            <div
              id="contact-cashier-alert"
              className="p-3.5 rounded-2xl bg-white border border-[#E9ECEA] shadow-xs flex items-start gap-2.5 text-xs text-[#55605C]"
            >
              <PhoneCall
                className="w-4 h-4 text-[#1D725E] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-bold text-[#1D2522]">
                  Cần hỗ trợ kiểm tra giao dịch?
                </p>
                <p className="text-[11px] mt-0.5 leading-relaxed">
                  Vui lòng đến quầy thu ngân và cung cấp mã đơn{" "}
                  <strong className="font-mono text-[#1D2522]">
                    #{currentOrder.id.slice(0, 6).toUpperCase()}
                  </strong>{" "}
                  cùng ảnh biên lai chuyển khoản (nếu có) để nhân viên đối soát
                  ngay.
                </p>
              </div>
            </div>
          )}

          {/* ===================================================================
              3. Thẻ Tóm Tắt Món Đã Đặt (Collapsible Summary — hành động phụ)
             =================================================================== */}
          <div className="bg-white rounded-2xl border border-[#E9ECEA] overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setShowItemDetails(!showItemDetails)}
              className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFBFB] transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D725E]"
              aria-expanded={showItemDetails}
            >
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold text-[#55605C] uppercase tracking-wider block">
                  Chi tiết đơn hàng ({currentOrder.itemCount} phần)
                </span>
                <span className="text-sm font-bold text-[#1D2522] mt-0.5 block">
                  Tổng thanh toán:{" "}
                  <span className="text-[#1D725E] whitespace-nowrap tabular-nums">
                    {formattedTotal}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-1 text-xs font-semibold text-[#55605C] shrink-0 whitespace-nowrap">
                <span>{showItemDetails ? "Thu gọn" : "Xem món"}</span>
                {showItemDetails ? (
                  <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
              </div>
            </button>

            {showItemDetails && (
              <div className="px-4 pb-4 pt-1 border-t border-[#E9ECEA]/70 divide-y divide-[#E9ECEA]/70">
                {currentOrder.lines.map((line) => (
                  <div
                    key={line.id}
                    className="py-2.5 first:pt-2.5 last:pb-0 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-md bg-[#F7F8F7] border border-[#E9ECEA] text-[11px] font-bold text-[#1D725E] flex items-center justify-center shrink-0">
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
                      {formatVndPrice(line.lineTotalVnd)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ===================================================================
            4. Sticky Footer (Cố định ở đáy, luôn hiển thị + Safe Area Insets)
           =================================================================== */}
        <div className="px-4 pt-3 bg-white border-t border-[#E9ECEA] space-y-2 shrink-0 z-20 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
          {manualCheckNotice && effectiveStatus === "pending_payment" && (
            <p
              role="status"
              aria-live="polite"
              className="text-[11px] text-center font-medium text-[#55605C]"
            >
              {manualCheckNotice}
            </p>
          )}

          {effectiveStatus === "paid" ? (
            <button
              type="button"
              onClick={() => onTrackOrder?.(currentOrder.id)}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.98] text-white flex items-center justify-center gap-2 shadow-xs transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              aria-label="Xem tiến độ chế biến đơn hàng"
            >
              <span>Xem tiến độ làm món</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : effectiveStatus === "expired" ? (
            <button
              type="button"
              onClick={handleExpiredRefresh}
              disabled={isExpiredRetrying}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#C84A43] hover:bg-[#A63B35] active:scale-[0.98] disabled:opacity-60 text-white flex items-center justify-center gap-2 shadow-xs transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C84A43]"
              aria-label={
                onRetryNewPayment
                  ? "Tạo lại yêu cầu thanh toán mới"
                  : "Làm mới mã thanh toán"
              }
            >
              <RefreshCw
                className={`w-4 h-4 ${isExpiredRetrying ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isExpiredRetrying
                  ? "Đang làm mới..."
                  : onRetryNewPayment
                    ? "Tạo lại đơn thanh toán mới"
                    : "Làm mới mã thanh toán"}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isChecking || isCheckCooldown}
              onClick={handleManualCheckStatus}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.98] text-white flex items-center justify-center gap-2 shadow-xs transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-60 disabled:cursor-not-allowed"
              aria-label="Kiểm tra trạng thái thanh toán"
            >
              <RefreshCw
                className={`w-4 h-4 ${isChecking ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isChecking
                  ? "Đang kiểm tra..."
                  : isCheckCooldown
                    ? "Vừa kiểm tra xong..."
                    : paymentMode === "cash"
                      ? "Tôi đã trả tiền mặt"
                      : "Tôi đã chuyển khoản"}
              </span>
            </button>
          )}

          {onBackToMenu && (
            <button
              type="button"
              onClick={onBackToMenu}
              className="w-full min-h-[44px] rounded-xl text-xs font-semibold text-[#1D725E] hover:bg-[#E8F4F0] active:scale-[0.99] transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 inline-flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Quay lại thực đơn món ăn</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
