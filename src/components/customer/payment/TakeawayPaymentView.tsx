'use client';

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

import React, { useState } from 'react';
import { useTakeawayPayment } from './use-takeaway-payment';
import {
  ArrowLeft,
  ShoppingBag,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { formatOrderLineVariantLabel } from '@/types/contracts/menu-variants';
import { PaymentQrPanel } from './PaymentQrPanel';
import { PaymentStatusPanel } from './PaymentStatusPanel';
import type { TakeawayPaymentViewProps } from './types';
import { VoiceControlPill, useVoiceControlFacade } from '@/components/voice';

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
  className = '',
}) => {
  const defaultVoiceFacade = useVoiceControlFacade({
    audience: 'guest',
    guestScope: { audience: 'guest_takeaway', orderId: initialOrder.id },
  });
  const activeVoiceFacade = voiceFacade || defaultVoiceFacade;
  const {
    currentOrder, activeStatus, isExpiredLocal, isChecking, isExpiredRetrying, renewalError,
    amountVnd, reference, expiresAt, checkoutUrl, qrPayload, accessDenied,
    handleCheckStatus, handleExpiredTrigger, handleExpiredRefresh,
  } = useTakeawayPayment({
    order: initialOrder, payment: paymentProp, uiStatus: externalUiStatus,
    onCheckStatus, onRetryNewPayment,
    onPaymentRenewed,
  });
  const [showItemDetails, setShowItemDetails] = useState(false);

  const formattedTotal = new Intl.NumberFormat('vi-VN').format(currentOrder.totalVnd) + ' đ';

  const heightClasses = className
    ? className
    : 'h-screen h-[100dvh] max-h-screen max-h-[100dvh]';

  if (accessDenied) return (
    <div className="p-6 text-sm text-center" role="alert">
      <p>Không còn quyền xem đơn này. Vui lòng kiểm tra lại quyền truy cập.</p>
      <button type="button" onClick={handleCheckStatus} disabled={isChecking} className="mt-4 p-3 text-[#1D725E]">Thử tải lại</button>
      {onBackToMenu && <button type="button" onClick={onBackToMenu} className="mt-4 p-3">Quay lại thực đơn</button>}
    </div>
  );

  return (
    <div className={`w-full flex flex-col flex-1 min-h-0 bg-[#F5F6F5] text-[#1D2522] overflow-hidden ${heightClasses}`}>
      <div className="w-full max-w-lg mx-auto bg-white flex flex-col h-full max-h-full flex-1 min-h-0 shadow-sm overflow-hidden">
        {/* ===================================================================
            1. Header Thanh Điều Hướng (Cố định ở đỉnh, luôn hiển thị)
           =================================================================== */}
        <header className="px-4 py-3 border-b border-[#E9ECEA] bg-white flex items-center justify-between flex-shrink-0 z-20">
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
                Thanh toán VietQR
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
              <span className='whitespace-nowrap'>Mang đi</span>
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
            ticketNo={currentOrder.ticketNo}
            onCheckStatus={handleCheckStatus}
            onRetry={handleExpiredRefresh}
            retryLabel={onRetryNewPayment ? undefined : 'Làm mới mã thanh toán'}
            isRetrying={isExpiredRetrying}
            onContactSupport={() => {
              // Hướng dẫn khách đến quầy thu ngân
              const alertBox = document.getElementById('contact-cashier-alert');
              alertBox?.scrollIntoView({ behavior: 'smooth' });
            }}
          />
          {renewalError && <p role="alert" className="text-xs text-[#D92D20]">{renewalError}</p>}

          {/* Panel hiển thị mã VietQR & Copy actions (chỉ hiện khi chưa thanh toán xong) */}
          {activeStatus !== 'paid' && (
            <PaymentQrPanel
              amountVnd={amountVnd}
              reference={reference}
              qrPayload={qrPayload}
              checkoutUrl={checkoutUrl}
              expiresAt={expiresAt}
              isExpired={isExpiredLocal || activeStatus === 'expired'}
              onExpired={handleExpiredTrigger}
            />
          )}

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
                  Tổng thanh toán: <span className="text-[#1D725E]">{formattedTotal}</span>
                </span>
              </div>

              <div className="flex items-center gap-1 text-xs font-semibold text-[#727B77]">
                <span>{showItemDetails ? 'Thu gọn' : 'Xem món'}</span>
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
                  <div key={line.id} className="py-2.5 first:pt-2.5 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-md bg-[#F7F8F7] border border-[#E9ECEA] text-[11px] font-bold text-[#1D725E] flex items-center justify-center flex-shrink-0">
                          {line.quantity}×
                        </span>
                        <p className="text-xs font-bold text-[#1D2522] truncate">
                          {formatOrderLineVariantLabel(line.name, line.variantName)}
                        </p>
                      </div>

                      {line.options.length > 0 && (
                        <p className="text-[11px] text-[#727B77] mt-0.5 pl-6">
                          {line.options.map((o) => o.name).join(', ')}
                        </p>
                      )}

                      {line.note && (
                        <p className="text-[11px] text-[#55605C] italic mt-0.5 pl-6">
                          Ghi chú: {line.note}
                        </p>
                      )}
                    </div>

                    <span className="text-xs font-semibold text-[#1D2522] flex-shrink-0 pt-0.5">
                      {new Intl.NumberFormat('vi-VN').format(line.lineTotalVnd)} đ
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
            <ShieldAlert className="w-4 h-4 text-[#35977D] flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#1D2522]">Hỗ trợ thanh toán tại quầy</p>
              <p className="text-[11px] text-[#727B77] mt-0.5 leading-relaxed">
                Nếu gặp bất kỳ sự cố chuyển tiền hoặc không thể quét mã, quý khách chỉ cần đọc số tiền ({formattedTotal}) cho thu ngân để được tiếp nhận nhanh nhất.
              </p>
            </div>
          </div>
        </div>

        {/* ===================================================================
            5. Khung Nút Hành Động Đáy (Cố định ở đáy, luôn hiển thị)
           =================================================================== */}
        <div className="p-4 bg-white border-t border-[#E9ECEA] space-y-2 flex-shrink-0 z-20 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
          {activeStatus === 'paid' ? (
            <button
              type="button"
              onClick={() => onTrackOrder?.(currentOrder.id)}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
              aria-label="Xem tiến độ chế biến đơn hàng"
            >
              <span>Xem tiến độ làm món</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : activeStatus === 'expired' ? (
            <button
              type="button"
              onClick={handleExpiredRefresh}
              disabled={isExpiredRetrying}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#C84A43] hover:bg-[#A63B35] disabled:opacity-60 text-white flex items-center justify-center gap-2 shadow-xs transition-all"
              aria-label={onRetryNewPayment ? 'Tạo lại yêu cầu thanh toán mới' : 'Làm mới mã thanh toán'}
            >
              <RefreshCw className={`w-4 h-4 ${isExpiredRetrying ? 'animate-spin' : ''}`} />
              <span>{isExpiredRetrying ? 'Đang làm mới...' : onRetryNewPayment ? 'Tạo lại đơn thanh toán mới' : 'Làm mới mã thanh toán'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isChecking}
              onClick={handleCheckStatus}
              className="w-full h-12 rounded-xl text-xs sm:text-sm font-bold bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white flex items-center justify-center gap-2 shadow-xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E] disabled:opacity-60"
              aria-label="Kiểm tra trạng thái thanh toán từ máy chủ"
            >
              <RefreshCw className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'Đang kiểm tra...' : 'Tôi đã chuyển khoản / Kiểm tra trạng thái'}</span>
            </button>
          )}

          {onBackToMenu && (
            <button
              type="button"
              onClick={onBackToMenu}
              className="w-full h-10 rounded-xl text-xs font-semibold text-[#1D725E] hover:bg-[#E8F4F0] transition-colors"
            >
              ← Quay lại thực đơn món ăn
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
