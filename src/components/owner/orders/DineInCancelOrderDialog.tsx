"use client";

import React, { useState, useRef, useEffect, useId } from "react";
import {
  X,
  AlertTriangle,
  Loader2,
  Ban,
  MapPin,
  UtensilsCrossed,
} from "lucide-react";
import type { OrderDetail } from "../../../../docs/contracts/types";
import { OwnerStatusBadge } from "../OwnerStatusBadge";
import { RadioIndicator } from "@/components/ui/Radio";
import { Textarea } from "@/components/ui";
import {
  type OrderCancellationReason,
  type CancelOwnerOrderInput,
  CANCELLATION_REASON_LABELS,
  resolveOrderCancellationEligibility,
  formatCancellationErrorMessage,
} from "./order-cancellation-types";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "../use-animated-dialog-close";

export interface DineInCancelOrderDialogProps {
  order: OrderDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmCancel: (
    order: OrderDetail,
    input: CancelOwnerOrderInput,
  ) => Promise<void>;
  className?: string;
}

interface ModalContentProps {
  order: OrderDetail;
  onClose: () => void;
  onConfirmCancel: (
    order: OrderDetail,
    input: CancelOwnerOrderInput,
  ) => Promise<void>;
  className?: string;
}

const REASON_OPTIONS: OrderCancellationReason[] = [
  "CUSTOMER_REQUEST",
  "ORDER_MISTAKE",
  "OUT_OF_STOCK",
  "UNABLE_TO_SERVE",
  "OTHER",
];

const DineInCancelOrderModalContent: React.FC<ModalContentProps> = ({
  order,
  onClose,
  onConfirmCancel,
  className = "",
}) => {
  const [selectedReason, setSelectedReason] =
    useState<OrderCancellationReason>("CUSTOMER_REQUEST");
  const [note, setNote] = useState<string>("");
  const [isAcknowledged, setIsAcknowledged] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  // Stable UUID ref cho idempotency / retry khi gặp sự cố mạng hoặc timeout
  const requestIdRef = useRef<string>(crypto.randomUUID());
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // Xác định cảnh báo từ contract hoặc trạng thái hiện tại của đơn
  const eligibility = resolveOrderCancellationEligibility(order);
  const needsAcknowledgment = Boolean(
    order.status === "preparing" ||
    order.status === "ready" ||
    eligibility.warning === "PREPARATION_STARTED" ||
    eligibility.warning === "READY_TO_SERVE",
  );

  // Focus trap / initial focus
  useEffect(() => {
    initialFocusRef.current?.focus();
  }, []);

  // Đóng dialog bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, handleAnimatedClose]);

  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, "0")}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const amountFormatted =
    new Intl.NumberFormat("vi-VN").format(order.totalVnd) + " đ";

  // Điều kiện hợp lệ để cho phép submit:
  const isOtherReason = selectedReason === "OTHER";
  const isNoteValid = !isOtherReason || note.trim().length > 0;
  const isAcknowledgmentValid = !needsAcknowledgment || isAcknowledged;
  const canSubmit =
    Boolean(selectedReason) &&
    isNoteValid &&
    isAcknowledgmentValid &&
    !isSubmitting;

  const handleConfirm = async () => {
    if (!canSubmit) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    const payload: CancelOwnerOrderInput = {
      requestId: requestIdRef.current,
      expectedVersion: order.version,
      reasonCode: selectedReason,
      note: note.trim() ? note.trim().slice(0, 500) : null,
      acknowledgePreparation: needsAcknowledgment ? isAcknowledged : false,
    };

    try {
      await onConfirmCancel(order, payload);
      handleAnimatedClose();
    } catch (err: unknown) {
      setErrorMessage(formatCancellationErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      } ${className}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => !isSubmitting && handleAnimatedClose()}
    >
      <div
        className={`bg-white w-full max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[92dvh] sm:max-h-[90vh] flex flex-col ${
          isClosing
            ? "animate-sheet-slide-down sm:animate-dialog-card-out"
            : "animate-sheet-slide-up sm:animate-dialog-card-in"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Header hộp thoại */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 bg-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
              <Ban className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                className="text-base font-semibold text-slate-900 leading-tight tabular-nums"
              >
                Hủy đơn hàng {ticketDisplay}
              </h2>
              <p className="text-xs font-normal text-slate-500 mt-0.5">
                Bàn: {order.table?.label || "Tại bàn"} · {order.itemCount} phần
                món
              </p>
            </div>
          </div>

          <button
            type="button"
            ref={initialFocusRef}
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
            aria-label="Đóng hộp thoại hủy đơn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Thân nội dung có thể cuộn */}
        <div className="p-4 md:p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0 text-xs">
          {/* Card tóm tắt đơn hàng */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-700">
                <MapPin className="w-3.5 h-3.5 text-[#35977D]" />
                <span className="font-semibold text-slate-900">
                  {order.table?.label || "Tại bàn"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <UtensilsCrossed className="w-3 h-3 text-slate-500" />
                  <span className="tabular-nums">{order.itemCount}</span> phần món
                </span>
              </div>
              <p className="text-sm md:text-base font-bold text-[#35977D] tabular-nums">
                {amountFormatted}
              </p>
            </div>
            <OwnerStatusBadge status={order.status} />
          </div>

          {/* Cảnh báo đơn đang chế biến hoặc đã sẵn sàng */}
          {needsAcknowledgment && (
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 animate-dialog-card-in ${
                order.status === "ready" ||
                eligibility.warning === "READY_TO_SERVE"
                  ? "bg-rose-50 border-rose-200 text-rose-600"
                  : "bg-amber-50 border-amber-200 text-amber-700"
              }`}
              role="alert"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-xs">
                    {order.status === "ready" ||
                    eligibility.warning === "READY_TO_SERVE"
                      ? "Cảnh báo: Món đã sẵn sàng phục vụ!"
                      : "Cảnh báo: Đơn đang trong quá trình chế biến!"}
                  </p>
                  <p className="text-xs leading-relaxed opacity-90">
                    {order.status === "ready" ||
                    eligibility.warning === "READY_TO_SERVE"
                      ? "Món ăn đã làm xong. Hãy kiểm tra với khu vực bếp và thu hồi phần ăn trước khi xác nhận hủy."
                      : "Bếp đã tiếp nhận nấu món. Việc hủy đơn lúc này có thể gây hao hụt nguyên liệu."}
                  </p>
                </div>
              </div>

              {/* Checkbox xác nhận cảnh báo */}
              <label className="flex items-center gap-2.5 pt-2 border-t border-black/10 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAcknowledged}
                  onChange={(e) => setIsAcknowledged(e.target.checked)}
                  disabled={isSubmitting}
                  className="qr-checkbox mt-0.5"
                  data-testid="cancel-order-acknowledge-checkbox"
                />
                <span className="text-xs font-semibold">
                  Tôi đã kiểm tra thực tế và xác nhận hủy đơn này
                </span>
              </label>
            </div>
          )}

          {/* Nhóm chọn lý do hủy (bắt buộc) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-900 mb-1.5">
              Lý do hủy đơn <span className="text-rose-600">*</span>
            </label>
            <div
              className="grid grid-cols-1 gap-2"
              role="radiogroup"
              aria-label="Lý do hủy đơn hàng"
            >
              {REASON_OPTIONS.map((reasonKey) => {
                const isSelected = selectedReason === reasonKey;
                return (
                  <button
                    key={reasonKey}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isSubmitting}
                    onClick={() => {
                      setSelectedReason(reasonKey);
                      setErrorMessage(null);
                    }}
                    className={`w-full p-2.5 sm:p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2.5 focus:outline-none ${
                      isSelected
                        ? "border-[#35977D] bg-[#E8F4F0]/50 text-slate-900 font-bold shadow-none"
                        : "border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                    } ${isSubmitting ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
                    data-testid={`cancel-reason-${reasonKey}`}
                  >
                    <span className="text-xs">
                      {CANCELLATION_REASON_LABELS[reasonKey]}
                    </span>
                    <RadioIndicator checked={isSelected} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Ô nhập ghi chú lý do chi tiết */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="cancel-order-note"
                className="text-xs font-semibold text-slate-900"
              >
                {isOtherReason ? (
                  <span>
                    Ghi chú chi tiết{" "}
                    <span className="text-rose-600">
                      * (bắt buộc khi chọn Lý do khác)
                    </span>
                  </span>
                ) : (
                  <span>Ghi chú thêm (không bắt buộc)</span>
                )}
              </label>
              <span
                className={`text-xs ${note.length > 500 ? "text-rose-600 font-semibold" : "text-slate-500"}`}
              >
                {note.length}/500
              </span>
            </div>
            <Textarea
              id="cancel-order-note"
              rows={2}
              maxLength={500}
              disabled={isSubmitting}
              hasError={isOtherReason && !note.trim()}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setErrorMessage(null);
              }}
              placeholder={
                isOtherReason
                  ? "Vui lòng nêu rõ lý do hủy đơn (tối đa 500 ký tự)..."
                  : "Ghi chú nội bộ cho ca làm việc..."
              }
              data-testid="cancel-order-note-input"
            />
          </div>

          {/* Banner báo lỗi */}
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-start gap-2 animate-dialog-card-in"
              data-testid="cancel-order-error-banner"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">Không thể hủy đơn hàng</p>
                <p className="text-xs leading-relaxed text-rose-700">
                  {errorMessage}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 3. Footer hành động */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 bg-white border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] md:pb-4">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-50 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D]"
            data-testid="cancel-order-back-button"
          >
            Quay lại
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="h-11 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-none transition-all disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
            data-testid="cancel-order-submit-button"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Đang hủy đơn...</span>
              </>
            ) : (
              <>
                <span>Xác nhận hủy đơn</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export const DineInCancelOrderDialog: React.FC<DineInCancelOrderDialogProps> = (
  props,
) => {
  useScrollLock(props.isOpen && Boolean(props.order));
  if (!props.isOpen || !props.order) return null;
  return <DineInCancelOrderModalContent {...props} order={props.order} />;
};
