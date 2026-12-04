"use client";

/**
 * PAYMENT STATUS PANEL — QR Ordering Minimal MVP (Upgraded)
 *
 * Hiển thị đầy đủ các trạng thái thanh toán:
 * - pending_payment (gọn nhẹ cho VietQR để ưu tiên hiển thị số tiền & QR ngay màn đầu; chi tiết hơn cho tiền mặt)
 * - verifying (đang xác minh giao dịch với ngân hàng)
 * - paid (đã nhận thanh toán, kèm số phiếu FIFO khi backend cấp)
 * - expired (mã hết hạn, cảnh báo không chuyển khoản vào mã cũ)
 * - failed (thanh toán thất bại + thử lại / hỗ trợ)
 * - review_required (cảnh báo KHÔNG chuyển khoản lần hai, liên hệ quầy)
 * - network_error (mất kết nối mạng, giữ nguyên context, nút kiểm tra lại)
 */

import React from "react";
import {
  Clock,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  WifiOff,
  RefreshCw,
  PhoneCall,
  ShoppingBag,
} from "lucide-react";
import type { PaymentStatusPanelProps } from "./types";
import { Badge } from "@/components/ui";

export const PaymentStatusPanel: React.FC<PaymentStatusPanelProps> = ({
  status,
  ticketNo,
  onCheckStatus,
  onRetry,
  showRetryButton = true,
  retryLabel,
  isRetrying = false,
  onContactSupport,
  errorMessage,
  className = "",
  isCashWaiting = false,
  cancelledByPayos = false,
}) => {
  switch (status) {
    case "pending_payment":
      if (isCashWaiting) {
        return (
          <div
            role="status"
            aria-live="polite"
            className={`p-4 rounded-2xl bg-[#E8F4F0] border border-[#C6E7DC] space-y-2.5 transition-all duration-200 motion-reduce:transition-none ${className}`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#1D725E] text-white flex items-center justify-center shrink-0">
                  <Clock
                    className="w-4 h-4 animate-pulse motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#1D725E] uppercase tracking-wide block">
                    Đang chờ thanh toán
                  </span>
                  <span className="text-[11px] text-[#1D725E]/90 block">
                    Chờ chủ quán xác nhận đã nhận tiền mặt
                  </span>
                </div>
              </div>

              <Badge variant="brand" size="sm" className="shrink-0">
                Tiền mặt
              </Badge>
            </div>

            <p className="text-xs text-[#1D725E] leading-relaxed">
              Vui lòng thanh toán trực tiếp cho chủ quán. Đơn sẽ được xác nhận
              sau khi chủ quán nhận đủ tiền mặt.
            </p>
          </div>
        );
      }

      return (
        <div
          role="status"
          aria-live="polite"
          className={`px-3.5 py-2.5 rounded-2xl bg-[#F0F9FF] border border-[#B9E6FE] flex items-center justify-between gap-2.5 transition-all duration-200 motion-reduce:transition-none ${className}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#026AA2] text-white flex items-center justify-center shrink-0">
              <Clock
                className="w-3.5 h-3.5 animate-pulse motion-reduce:animate-none"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#026AA2] block leading-snug">
                Đang chờ thanh toán
              </span>
              <span className="text-[11px] text-[#026AA2]/90 block truncate">
                Tự động chuyển bếp ngay khi nhận được tiền
              </span>
            </div>
          </div>

          <Badge variant="info" size="xs" className="shrink-0">
            VietQR
          </Badge>
        </div>
      );

    case "verifying":
      return (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 rounded-2xl bg-[#EFF8FF] border border-[#B2DDFF] transition-all duration-200 motion-reduce:transition-none ${className}`}
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#175CD3] text-white flex items-center justify-center shrink-0">
              <Loader2
                className="w-4 h-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-bold text-[#175CD3] uppercase tracking-wide block">
                Đang xác nhận giao dịch...
              </span>
              <p className="text-[11px] text-[#175CD3] mt-0.5 leading-relaxed">
                Đang kiểm tra kết quả từ ngân hàng. Vui lòng giữ màn hình và
                không chuyển khoản lại.
              </p>
            </div>
          </div>
        </div>
      );

    case "paid":
      return (
        <div
          role="status"
          aria-live="polite"
          className={`p-5 rounded-2xl bg-[#ECFDF3] border border-[#ABEFC6] space-y-3 text-center animate-dialog-card-in motion-reduce:animate-none ${className}`}
        >
          <div className="w-12 h-12 rounded-full bg-[#027A48] text-white flex items-center justify-center mx-auto shadow-xs">
            <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
          </div>

          <div>
            <h3 className="text-base font-bold text-[#027A48]">
              Đã nhận thanh toán thành công!
            </h3>
            <p className="text-xs text-[#027A48] mt-1 leading-relaxed">
              Đơn mang đi của bạn đã được chuyển đến bếp. Đang chuyển sang màn
              hình theo dõi...
            </p>
          </div>

          {ticketNo !== null && ticketNo !== undefined && ticketNo > 0 ? (
            <div className="p-3 bg-white rounded-2xl border border-[#ABEFC6] max-w-xs mx-auto">
              <span className="text-[11px] font-bold text-[#55605C] uppercase tracking-wider block">
                Số phiếu
              </span>
              <span className="text-3xl font-extrabold text-[#1D725E] tracking-tight tabular-nums block mt-0.5">
                #{String(ticketNo).padStart(3, "0")}
              </span>
            </div>
          ) : (
            <div className="p-2.5 bg-white/80 rounded-xl border border-[#ABEFC6] text-xs text-[#027A48] inline-flex items-center gap-1.5">
              <Loader2
                className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>Đang lấy số phiếu...</span>
            </div>
          )}
        </div>
      );

    case "expired":
      return (
        <div
          role="alert"
          className={`p-4 rounded-2xl bg-[#FEF3F2] border border-[#FECDCA] space-y-3 transition-all duration-200 motion-reduce:transition-none ${className}`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#C84A43] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-bold text-[#B42318] uppercase tracking-wide block">
                {cancelledByPayos
                  ? "Giao dịch PayOS đã bị hủy"
                  : "Mã thanh toán đã hết hạn"}
              </span>
              <p className="text-xs text-[#B42318] mt-1 leading-relaxed">
                {cancelledByPayos ? (
                  <>
                    Bạn đã hủy thanh toán trên PayOS nên đơn hàng{" "}
                    <span className="font-bold">chưa được gửi đến bếp</span>.
                    Vui lòng làm mới mã thanh toán nếu muốn đặt lại.
                  </>
                ) : (
                  <>
                    Đơn hàng{" "}
                    <span className="font-bold">chưa được gửi đến bếp</span>. Vui
                    lòng không chuyển khoản vào mã cũ và tạo yêu cầu thanh toán
                    mới.
                  </>
                )}
              </p>
            </div>
          </div>

          {onRetry && showRetryButton && (
            <button
              type="button"
              disabled={isRetrying}
              onClick={onRetry}
              className="w-full min-h-[44px] rounded-xl bg-[#C84A43] hover:bg-[#A63B35] active:scale-[0.98] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C84A43]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRetrying ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <span>
                {isRetrying
                  ? "Đang làm mới..."
                  : retryLabel || "Làm mới mã thanh toán"}
              </span>
            </button>
          )}
        </div>
      );

    case "failed":
      return (
        <div
          role="alert"
          className={`p-4 rounded-2xl bg-[#FEF3F2] border border-[#FECDCA] space-y-3 transition-all duration-200 motion-reduce:transition-none ${className}`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#D92D20] text-white flex items-center justify-center shrink-0 mt-0.5">
              <XCircle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-bold text-[#B42318] uppercase tracking-wide block">
                Không thể hoàn tất thanh toán
              </span>
              <p className="text-xs text-[#B42318] mt-1 leading-relaxed">
                {errorMessage ||
                  "Giao dịch không thành công. Quý khách có thể kiểm tra lại tài khoản ngân hàng hoặc tạo yêu cầu thanh toán mới."}
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            {onRetry && (
              <button
                type="button"
                disabled={isRetrying}
                onClick={onRetry}
                className="flex-1 min-h-[44px] rounded-xl bg-[#D92D20] hover:bg-[#B42318] active:scale-[0.98] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isRetrying ? "animate-spin motion-reduce:animate-none" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {isRetrying ? "Đang tạo lại..." : "Thử lại thanh toán"}
                </span>
              </button>
            )}
            {onContactSupport && (
              <button
                type="button"
                onClick={onContactSupport}
                className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-[#FEE4E2] active:scale-[0.98] border border-[#FECDCA] text-[#B42318] text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20]"
              >
                <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hỗ trợ</span>
              </button>
            )}
          </div>
        </div>
      );

    case "review_required":
      return (
        <div
          role="alert"
          className={`p-4 rounded-2xl bg-[#FFFAEB] border border-[#FEDF89] space-y-3 transition-all duration-200 motion-reduce:transition-none ${className}`}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B54708] text-white flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-bold text-[#B54708] uppercase tracking-wide block">
                Giao dịch cần kiểm tra
              </span>
              <p className="text-xs text-[#8A4D00] mt-1 leading-relaxed">
                Giao dịch của bạn cần được kiểm tra lại. Vui lòng{" "}
                <span className="font-bold underline text-[#B54708]">
                  KHÔNG chuyển khoản lần hai
                </span>
                .
              </p>
              <p className="text-xs text-[#8A4D00] mt-1.5 leading-relaxed">
                Vui lòng đến quầy thu ngân hoặc báo nhân viên để kiểm tra và xác
                nhận đơn ngay.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-0.5">
            {onContactSupport && (
              <button
                type="button"
                onClick={onContactSupport}
                className="w-full sm:w-auto sm:flex-1 min-h-[44px] shrink-0 px-4 rounded-xl bg-[#B54708] hover:bg-[#93370D] active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B54708]"
              >
                <ShoppingBag
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Đến quầy thu ngân kiểm tra</span>
              </button>
            )}

            {onCheckStatus && (
              <button
                type="button"
                onClick={onCheckStatus}
                className="w-full sm:w-auto min-h-[44px] shrink-0 px-4 rounded-xl bg-white hover:bg-[#FEF6EE] active:scale-[0.98] border border-[#FEDF89] text-[#B54708] text-xs font-bold flex items-center justify-center gap-1.5 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B54708]"
              >
                <RefreshCw
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>Kiểm tra lại trạng thái</span>
              </button>
            )}
          </div>
        </div>
      );

    case "network_error":
      return (
        <div
          role="status"
          aria-live="polite"
          className={`p-3.5 rounded-2xl bg-[#FEF6EE] border border-[#F9DBAF] space-y-2.5 transition-all duration-200 motion-reduce:transition-none ${className}`}
        >
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#B54708] text-white flex items-center justify-center shrink-0 mt-0.5">
              <WifiOff className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-xs font-bold text-[#B54708] uppercase tracking-wide block">
                Mất kết nối mạng
              </span>
              <p className="text-xs text-[#8A4D00] mt-0.5 leading-relaxed">
                Chưa thể kiểm tra trạng thái giao dịch do mạng gián đoạn.{" "}
                <span className="font-bold">Đây không phải lỗi thanh toán</span>
                , thông tin thanh toán của bạn vẫn được bảo toàn.
              </p>
            </div>
          </div>

          {onCheckStatus && (
            <button
              type="button"
              onClick={onCheckStatus}
              className="w-full min-h-[44px] rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.98] text-white text-xs font-bold flex items-center justify-center gap-2 transition-all duration-150 motion-reduce:transition-none motion-reduce:active:scale-100 shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thử kiểm tra lại</span>
            </button>
          )}
        </div>
      );

    default:
      return null;
  }
};
