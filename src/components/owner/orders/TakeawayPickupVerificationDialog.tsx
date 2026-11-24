"use client";

/**
 * TAKEAWAY PICKUP VERIFICATION DIALOG — QR Ordering Minimal MVP (Phase 4 / P4-G03)
 *
 * Hộp thoại / Sheet xác minh mã nhận món mang đi của Chủ quán:
 * - Desktop: Modal nổi giữa màn hình (centered dialog).
 * - Mobile (<sm): Bottom sheet trượt từ đáy lên (slide-up sheet).
 * - Bàn phím số trên mobile (inputMode="numeric"), maxLength=6, giữ số 0 ở đầu, paste được.
 * - Tóm tắt chi tiết: Số thứ tự FIFO, danh sách món, tổng tiền, trạng thái Đã thanh toán / Sẵn sàng.
 * - Kiểm tra hợp lệ: Nút "Xác nhận đã giao" chỉ kích hoạt khi nhập đủ 6 chữ số và đơn đang ready.
 * - Chống double-submit, hiển thị spinner "Đang xác minh...".
 * - Báo lỗi inline chi tiết:
 *   + Sai mã: "Mã chưa chính xác, vui lòng kiểm tra lại." (không lộ mã đúng).
 *   + Quá giới hạn (rate-limited): "Đã thử quá nhiều lần. Vui lòng thử lại sau." (+ thời gian đợi nếu có).
 *   + Xung đột 409: "Trạng thái đơn đã thay đổi trên hệ thống."
 *   + Lỗi mạng / timeout: "Máy chủ chưa xác nhận được kết quả. Bấm lại để kiểm tra." (giữ nguyên requestId).
 * - Phím Escape để hủy, phím Enter để xác nhận khi đã đủ 6 số.
 */

import React from "react";
import { usePickupVerification } from "./use-pickup-verification";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import {
  X,
  PackageCheck,
  ShoppingBag,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Clock,
  RotateCcw,
} from "lucide-react";
import type { OrderDetail } from "../../../../docs/contracts/types";

export interface TakeawayPickupVerificationDialogProps {
  order: OrderDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmPickup: (
    order: OrderDetail,
    pickupCode: string,
    requestId: string,
  ) => Promise<void>;
  onRefreshOrders?: () => Promise<void>;
  className?: string;
}

export interface ModalContentProps {
  order: OrderDetail;
  onClose: () => void;
  onConfirmPickup: (
    order: OrderDetail,
    pickupCode: string,
    requestId: string,
  ) => Promise<void>;
  onRefreshOrders?: () => Promise<void>;
  className?: string;
}

const TakeawayPickupModalContent: React.FC<ModalContentProps> = ({
  order,
  onClose,
  onConfirmPickup,
  onRefreshOrders,
  className = "",
}) => {
  const {
    pickupCode,
    isSubmitting,
    errorMessage,
    isConflict,
    retryAfterSeconds,
    isClosing,
    inputRef,
    canSubmit,
    handleAnimatedClose,
    handleInputChange,
    handleSubmit,
  } = usePickupVerification({
    order,
    onClose,
    onConfirmPickup,
    onRefreshOrders,
  });

  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const formattedTotal =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pickup-dialog-title"
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-xs transition-opacity duration-200 ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      } ${className}`}
      onClick={handleAnimatedClose}
    >
      <div
        className={`w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden max-h-[92vh] sm:max-h-[85vh] ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-dialog-card-out"
            : "animate-sheet-slide-up sm:animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ===================================================================
            1. Header Dialog
           =================================================================== */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#1B6B56] flex items-center justify-center shrink-0">
              <PackageCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="pickup-dialog-title"
                className="text-base font-semibold text-slate-900 leading-tight"
              >
                Xác nhận giao món mang đi
              </h2>
              <p className="text-xs font-normal text-slate-500 mt-0.5">
                {order.payment.kind === "owner_cash"
                  ? "Đơn đặt hộ đã thu tiền mặt · chủ quán xác nhận bàn giao"
                  : "Nhập mã 6 chữ số do khách hàng cung cấp"}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] disabled:opacity-50"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ===================================================================
            2. Thân Dialog: Tóm tắt đơn & Form nhập mã
           =================================================================== */}
        <div className="p-4 md:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Tóm tắt đơn hàng */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-sm md:text-base font-semibold text-slate-900 tabular-nums">
                  {ticketDisplay}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium leading-none bg-slate-100 text-slate-600 border-0">
                  <ShoppingBag className="w-3 h-3" />
                  <span className="whitespace-nowrap">Mang đi</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-xs font-medium leading-none text-[#1B6B56] bg-emerald-500/10 px-2.5 py-1 rounded-lg border-0">
                <CheckCircle2 className="w-3 h-3" />
                <span>Đã thanh toán · Sẵn sàng</span>
              </div>
            </div>

            {/* Danh sách món tóm tắt */}
            {order.lines && order.lines.length > 0 && (
              <div className="text-xs text-slate-700 space-y-1 pt-1 border-t border-slate-200/60 max-h-24 overflow-y-auto">
                {order.lines.map((line) => (
                  <div key={line.id} className="flex justify-between gap-2">
                    <span className="truncate">
                      <strong className="text-slate-900 font-semibold tabular-nums">
                        {line.quantity}×
                      </strong>{" "}
                      {line.name}
                    </span>
                    <span className="text-slate-500 shrink-0 font-medium tabular-nums">
                      {new Intl.NumberFormat("vi-VN").format(line.lineTotalVnd)}{" "}
                      đ
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Tổng tiền */}
            <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
              <span className="text-slate-500">Tổng thanh toán:</span>
              <span className="font-bold text-[#1B6B56] text-sm md:text-base tabular-nums">
                {formattedTotal}
              </span>
            </div>
          </div>

          {/* Form nhập mã nhận món */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {order.payment.kind !== "owner_cash" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="pickup-code-input"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Mã nhận món của khách (6 chữ số)
                </label>

                <div className="relative">
                  <input
                    ref={inputRef}
                    id="pickup-code-input"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoComplete="off"
                    disabled={isSubmitting}
                    value={pickupCode}
                    onChange={handleInputChange}
                    placeholder="000 000"
                    className="w-full h-14 rounded-xl border border-slate-200 focus:border-[#1B6B56] focus:outline-none focus:ring-2 focus:ring-[#1B6B56]/15 text-center font-mono text-2xl sm:text-3xl font-bold tracking-widest text-slate-900 bg-white transition-all placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal disabled:bg-slate-50 disabled:text-slate-400"
                    aria-describedby={
                      errorMessage ? "pickup-error-msg" : undefined
                    }
                  />
                </div>

                <p className="text-xs font-normal text-slate-500 text-center">
                  Khách hàng xuất trình mã này trên màn hình theo dõi đơn
                </p>
              </div>
            )}

            {/* Thông báo lỗi inline (nếu có) */}
            {errorMessage && (
              <div
                id="pickup-error-msg"
                role="alert"
                className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-dialog-card-in ${
                  isConflict
                    ? "bg-amber-50 border-amber-200 text-amber-700"
                    : retryAfterSeconds
                      ? "bg-amber-50 border-amber-200 text-amber-700"
                      : "bg-rose-50 border-rose-200 text-rose-600"
                }`}
              >
                {isConflict ? (
                  <RotateCcw className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                ) : retryAfterSeconds ? (
                  <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                )}
                <div className="flex-1 leading-relaxed text-xs">
                  <p className="font-semibold">{errorMessage}</p>
                  {isConflict && onRefreshOrders && (
                    <button
                      type="button"
                      onClick={() => onRefreshOrders()}
                      className="mt-1.5 text-xs font-semibold text-[#1B6B56] underline flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Làm mới danh sách đơn ngay</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Nút thao tác dưới form */}
            <div className="pt-2 flex items-center gap-2.5 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] sm:pb-0">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleAnimatedClose}
                className="flex-1 h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] disabled:opacity-50"
              >
                Hủy bỏ
              </button>

              <button
                type="submit"
                disabled={!canSubmit}
                className="flex-1 h-11 rounded-xl bg-[#1B6B56] hover:bg-[#145343] active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6B56] disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Xác nhận mã và hoàn tất giao món"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Đang xác minh...</span>
                  </>
                ) : (
                  <>
                    <PackageCheck className="w-4 h-4" />
                    <span>Xác nhận đã giao</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export const TakeawayPickupVerificationDialog: React.FC<
  TakeawayPickupVerificationDialogProps
> = ({
  order,
  isOpen,
  onClose,
  onConfirmPickup,
  onRefreshOrders,
  className = "",
}) => {
  useScrollLock(isOpen && Boolean(order));

  if (!isOpen || !order) return null;

  return (
    <TakeawayPickupModalContent
      key={order.id}
      order={order}
      onClose={onClose}
      onConfirmPickup={onConfirmPickup}
      onRefreshOrders={onRefreshOrders}
      className={className}
    />
  );
};
