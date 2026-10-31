"use client";

/**
 * TAKEAWAY PAYMENT VIEW — QR Ordering Minimal MVP (Phase 4 / P4-G01)
 *
 * Màn hình thanh toán VietQR cho khách mua mang đi (Takeaway Checkout):
 * - Tương thích 100% phong cách Minimal Emerald POS: primary #1D725E, nền xám nhạt #F5F6F5.
 * - Mobile-first, tối ưu màn 360-430px, container max-w-lg, nút chạm >= 44px.
 * - Tích hợp đầy đủ:
 *   + Header chế độ Mua mang đi · Nhận tại quầy
 *   + Tóm tắt chi tiết các món trong đơn (collapsible / readable card)
 *   + Panel hiển thị trạng thái thanh toán (7 trạng thái)
 *   + Panel mã VietQR động, số tiền, mã tham chiếu & countdown timer
 *   + Nút "Tôi đã chuyển khoản" để re-check với server, TUYỆT ĐỐI không set paid ở client
 *   + Xử lý hết hạn (expired), đối soát (review_required) và mất mạng (network_error)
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
  ShieldAlert,
  Banknote,
  Loader2,
} from "lucide-react";
import { formatOrderLineVariantLabel } from "@/types/contracts/menu-variants";
import { PaymentQrPanel } from "./PaymentQrPanel";
import { PaymentStatusPanel } from "./PaymentStatusPanel";
import type { TakeawayPaymentViewProps } from "./types";
import { VoiceControlPill, useVoiceControlFacade } from "@/components/voice";
import { requestTakeawayCashPayment } from "@/features/orders/api-client";

export const TakeawayPaymentView: React.FC<TakeawayPaymentViewProps> = ({
  order: initialOrder,
  payment: paymentProp,
  uiStatus: externalUiStatus,
  onCheckStatus,
  onRetryNewPayment,
  onPaymentRenewed,
  onBackToMenu,
  onTrackOrder,
  voiceFacade,
  className = "",
}) => {
  const defaultVoiceFacade = useVoiceControlFacade({
    audience: "guest",
    guestScope: { audience: "guest_takeaway", orderId: initialOrder.id },
  });
  const activeVoiceFacade = voiceFacade || defaultVoiceFacade;
  const {
    currentOrder,
    activeStatus,
    isExpiredLocal,
    isChecking,
    isExpiredRetrying,
    renewalError,
    amountVnd,
    reference,
    expiresAt,
    checkoutUrl,
    qrPayload,
    accessDenied,
    handleCheckStatus,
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
          : "Chưa thể gửi yêu cầu tiền mặt. Vui lòng thanh toán trực tiếp tại quầy thu ngân.",
      );
    } finally {
      setIsRequestingCash(false);
    }
  };

  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(currentOrder.totalVnd) + " đ";

  const heightClasses = className
    ? className
    : "h-screen h-[100dvh] max-h-screen max-h-[100dvh]";

  if (accessDenied)
    return (
      <div className="p-6 text-sm text-center" role="alert">
        <p>
          Không còn quyền xem đơn này. Vui lòng kiểm tra lại quyền truy cập.
        </p>
        <button
          type="button"
          onClick={handleCheckStatus}
          disabled={isChecking}
          className="mt-4 p-3 text-[#1D725E]"
        >
          Thử tải lại
        </button>
        {onBackToMenu && (
          <button type="button" onClick={onBackToMenu} className="mt-4 p-3">
            Quay lại thực đơn
          </button>
        )}
      </div>
    );

  return (
    <div
      className={`w-full flex flex-col flex-1 min-h-0 bg-[#F5F6F5] text-[#1D2522] overflow-hidden ${heightClasses}`}
    >
      <div className="w-full max-w-lg mx-auto bg-white flex flex-col h-full max-h-full flex-1 min-h-0 shadow-sm overflow-hidden">
        {/* ===================================================================
            1. Header Thanh Điều Hướng (Cố định ở đỉnh, luôn hiển thị)
           =================================================================== */}
        <header className="px-4 py-3 border-b border-[#E9ECEA] bg-white flex items-center justify-between shrink-0 z-20">
          <div className="flex items-center gap-2.5">
            {onBackToMenu && (
              <button
                type="button"
                onClick={onBackToMenu}
                className="w-11 h-11 rounded-xl bg-[#F7F8F7] hover:bg-[#E9ECEA] text-[#1D2522] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
                aria-label="Quay lại thực đơn"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h1 className="text-sm font-bold text-[#1D2522] leading-tight">
                {paymentMode === "cash" && activeStatus !== "paid"
                  ? "Thanh toán tiền mặt"
                  : "Thanh toán VietQR"}
              </h1>
              <p className="text-[11px] text-[#727B77] mt-0.5">
                Đơn mang đi · Nhận tại quầy
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <VoiceControlPill
              facade={activeVoiceFacade}
              audience="guest"
              size="sm"
              compactOnMobile={true}
            />
            <span className="text-xs font-bold text-[#026AA2] bg-[#F0F9FF] px-2.5 py-1 rounded-full border border-[#B9E6FE] flex items-center gap-1">
              <ShoppingBag className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">Mang đi</span>
            </span>
          </div>
        </header>

        {/* ===================================================================
            2. Vùng Cuộn Nội Dung Chính
           =================================================================== */}
        <div className="p-4 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Panel trạng thái thanh toán */}
          <PaymentStatusPanel
            status={activeStatus}
            isCashWaiting={
              paymentMode === "cash" && activeStatus === "pending_payment"
            }
            ticketNo={currentOrder.ticketNo}
            onCheckStatus={handleCheckStatus}
            onRetry={handleExpiredRefresh}
            retryLabel={onRetryNewPayment ? undefined : "Làm mới mã thanh toán"}
            isRetrying={isExpiredRetrying}
            onContactSupport={() => {
              // Hướng dẫn khách đến quầy thu ngân
              const alertBox = document.getElementById("contact-cashier-alert");
              alertBox?.scrollIntoView({ behavior: "smooth" });
            }}
          />
          {renewalError && (
            <p role="alert" className="text-xs text-[#D92D20]">
              {renewalError}
            </p>
          )}
          {cashRequestError && (
            <p role="alert" className="text-xs text-[#D92D20]">
              {cashRequestError}
            </p>
          )}

          {/* Panel hiển thị phương thức thanh toán (chỉ hiện khi chưa thanh toán xong) */}
          {activeStatus !== "paid" &&
            (paymentMode === "cash" ? (
              /* Thẻ Hướng Dẫn Thanh Toán Tiền Mặt */
              <div className="bg-white rounded-3xl border border-[#E9ECEA] p-5 shadow-xs space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
                    <Banknote className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1D2522]">
                      Thanh toán tiền mặt tại quầy
                    </h2>
                    <p className="text-[11px] text-[#727B77]">
                      Vui lòng gửi tiền mặt cho nhân viên thu ngân
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#FAFBFB] border border-[#E9ECEA] space-y-2 text-center">
                  <span className="text-[11px] font-bold text-[#727B77] uppercase tracking-wider block">
                    Tổng tiền cần thanh toán
                  </span>
                  <span className="text-2xl font-extrabold text-[#1D725E] tracking-tight block">
                    {formattedTotal}
                  </span>
                  <p className="text-xs text-[#55605C] pt-1">
                    Mã đơn:{" "}
                    <span className="font-bold text-[#1D2522]">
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
                      tiền mặt cho chủ quán.
                    </p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-[#E8F4F0] text-[#1D725E] font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      Chủ quán xác nhận trên máy, màn hình sẽ tự động chuyển
                      sang trang nhận món.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-center gap-2 p-2.5 rounded-xl bg-[#E8F4F0]/60 text-[#1D725E] text-xs font-semibold">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1D725E]" />
                  <span>Chờ chủ quán xác nhận đã nhận tiền mặt...</span>
                </div>

                {!isExpiredLocal && activeStatus !== "expired" && (
                  <div className="pt-2 text-center border-t border-[#E9ECEA]">
                    <button
                      type="button"
                      onClick={() => setUserChoice("payos")}
                      className="text-xs font-semibold text-[#026AA2] hover:text-[#025684] inline-flex items-center gap-1.5 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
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
                  onExpired={handleExpiredTrigger}
                />

                {/* Lựa chọn thanh toán tiền mặt tại quầy */}
                <div className="p-4 rounded-3xl bg-white border border-[#E9ECEA] shadow-xs hover:border-[#35977D]/40 transition-colors">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
                        <Banknote className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#1D2522]">
                          Thanh toán tiền mặt tại quầy
                        </p>
                        <p className="text-[11px] text-[#727B77]">
                          Trả tiền mặt trực tiếp cho thu ngân
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isRequestingCash}
                      onClick={handleRequestCash}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[#E8F4F0] hover:bg-[#D1EBE2] text-[#1D725E] transition-colors shrink-0 disabled:opacity-60 flex items-center gap-1.5 focus-visible:ring-2 focus-visible:ring-[#35977D]"
                    >
                      {isRequestingCash && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>
                        {isRequestingCash ? "Đang chuyển..." : "Chọn tiền mặt"}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            ))}

          {/* ===================================================================
              3. Thẻ Tóm Tắt Món Đã Đặt (Collapsible Summary)
             =================================================================== */}
          <div className="bg-white rounded-3xl border border-[#E9ECEA] overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={() => setShowItemDetails(!showItemDetails)}
              className="w-full p-4 flex items-center justify-between hover:bg-[#FAFBFB] transition-colors text-left"
              aria-expanded={showItemDetails}
            >
              <div>
                <span className="text-xs font-bold text-[#727B77] uppercase tracking-wider block">
                  Chi tiết đơn hàng ({currentOrder.itemCount} phần)
                </span>
                <span className="text-sm font-bold text-[#1D2522] mt-0.5 block">
                  Tổng thanh toán:{" "}
                  <span className="text-[#1D725E]">{formattedTotal}</span>
                </span>
              </div>

              <div className="flex items-center gap-1 text-xs font-semibold text-[#727B77]">
                <span>{showItemDetails ? "Thu gọn" : "Xem món"}</span>
                {showItemDetails ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </div>
            </button>

            {showItemDetails && (
              <div className="p-4 pt-0 border-t border-[#E9ECEA]/60 divide-y divide-[#E9ECEA]/70">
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
                        <p className="text-[11px] text-[#727B77] mt-0.5 pl-6">
                          {line.options.map((o) => o.name).join(", ")}
                        </p>
                      )}

                      {line.note && (
                        <p className="text-[11px] text-[#55605C] italic mt-0.5 pl-6">
                          Ghi chú: {line.note}
                        </p>
                      )}
                    </div>

                    <span className="text-xs font-semibold text-[#1D2522] shrink-0 pt-0.5">
                      {new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd)}{" "}
                      đ
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ===================================================================
              4. Cảnh Báo Đối Soát / Quầy Thu Ngân Anchor
             =================================================================== */}
          <div
            id="contact-cashier-alert"
            className="p-3.5 rounded-2xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-start gap-2.5 text-xs text-[#55605C]"
          >
            <ShieldAlert
              className="w-4 h-4 text-[#35977D] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-[#1D2522]">
                Hỗ trợ thanh toán tại quầy
              </p>
              <p className="text-[11px] text-[#727B77] mt-0.5 leading-relaxed">
                Nếu gặp bất kỳ sự cố chuyển tiền hoặc không thể quét mã, quý
                khách chỉ cần đọc số tiền ({formattedTotal}) cho thu ngân để
                được tiếp nhận nhanh nhất.
              </p>
            </div>
          </div>
        </div>

        {/* ===================================================================
            5. Khung Nút Hành Động Đáy (Cố định ở đáy, luôn hiển thị)
           =================================================================== */}
        <div className="p-4 bg-white border-t border-[#E9ECEA] space-y-2 shrink-0 z-20 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          {activeStatus === "paid" ? (
            <button
              type="button"
              onClick={() => onTrackOrder?.(currentOrder.id)}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              aria-label="Xem tiến độ chế biến đơn hàng"
            >
              <span>Xem tiến độ làm món</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : activeStatus === "expired" ? (
            <button
              type="button"
              onClick={handleExpiredRefresh}
              disabled={isExpiredRetrying}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#C84A43] hover:bg-[#A63B35] disabled:opacity-60 text-white flex items-center justify-center gap-2 shadow-xs transition-all"
              aria-label={
                onRetryNewPayment
                  ? "Tạo lại yêu cầu thanh toán mới"
                  : "Làm mới mã thanh toán"
              }
            >
              <RefreshCw
                className={`w-4 h-4 ${isExpiredRetrying ? "animate-spin" : ""}`}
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
              disabled={isChecking}
              onClick={handleCheckStatus}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-60"
              aria-label="Kiểm tra trạng thái thanh toán từ máy chủ"
            >
              <RefreshCw
                className={`w-4 h-4 ${isChecking ? "animate-spin" : ""}`}
              />
              <span>
                {isChecking
                  ? "Đang kiểm tra..."
                  : paymentMode === "cash"
                    ? "Tôi đã gửi tiền mặt / Kiểm tra trạng thái"
                    : "Tôi đã chuyển khoản / Kiểm tra trạng thái"}
              </span>
            </button>
          )}

          {onBackToMenu && (
            <button
              type="button"
              onClick={onBackToMenu}
              className="w-full h-10 rounded-xl text-xs font-semibold text-[#1D725E] hover:bg-[#E8F4F0] transition-colors inline-flex items-center justify-center gap-1.5"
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
