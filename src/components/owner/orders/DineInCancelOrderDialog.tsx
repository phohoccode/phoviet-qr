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
import {
  type OrderCancellationReason,
  type CancelOwnerOrderInput,
  CANCELLATION_REASON_LABELS,
  resolveOrderCancellationEligibility,
  formatCancellationErrorMessage,
} from "./order-cancellation-types";
import { useScrollLock } from "@/hooks/use-scroll-lock";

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
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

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
      onClose();
    } catch (err: unknown) {
      setErrorMessage(formatCancellationErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-xs animate-dialog-backdrop-in ${className}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="bg-white w-full max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E9ECEA] overflow-hidden animate-sheet-slide-up sm:animate-dialog-card-in max-h-[92dvh] sm:max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Header hộp thoại */}
        <div className="p-4 sm:p-5 border-b border-[#E9ECEA] bg-[#FAFBFB] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] text-[#D92D20] border border-[#FECDCA] flex items-center justify-center shrink-0">
              <Ban className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id={titleId}
                className="text-base font-bold text-[#1D2522] leading-tight"
              >
                Hủy đơn hàng {ticketDisplay}
              </h2>
              <p className="text-xs text-[#727B77] mt-0.5">
                Bàn: {order.table?.label || "Tại bàn"} · {order.itemCount} phần
                món
              </p>
            </div>
          </div>

          <button
            type="button"
            ref={initialFocusRef}
            disabled={isSubmitting}
            onClick={onClose}
            className="p-2 rounded-xl text-[#727B77] hover:bg-[#F1F3F2] hover:text-[#1D2522] transition-colors disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            aria-label="Đóng hộp thoại hủy đơn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. Thân nội dung có thể cuộn */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar flex-1 min-h-0 text-xs">
          {/* Card tóm tắt đơn hàng */}
          <div className="p-3.5 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] flex items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-[#55605C]">
                <MapPin className="w-3.5 h-3.5 text-[#1D725E]" />
                <span className="font-semibold text-[#1D2522]">
                  {order.table?.label || "Tại bàn"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <UtensilsCrossed className="w-3 h-3 text-[#727B77]" />
                  {order.itemCount} phần món
                </span>
              </div>
              <p className="text-sm font-extrabold text-[#1D725E]">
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
                  ? "bg-[#FEF3F2] border-[#FECDCA] text-[#D92D20]"
                  : "bg-[#FEF6EE] border-[#F9DBAF] text-[#8A4D00]"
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
                  <p className="text-[11px] leading-relaxed opacity-90">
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
                <span className="text-[11px] font-semibold">
                  Tôi đã kiểm tra thực tế và xác nhận hủy đơn này
                </span>
              </label>
            </div>
          )}

          {/* Nhóm chọn lý do hủy (bắt buộc) */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#1D2522]">
              Lý do hủy đơn <span className="text-[#D92D20]">*</span>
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
                        ? "border-[#1D725E] bg-[#E8F4F0]/60 text-[#1D2522] font-bold shadow-xs"
                        : "border-[#E9ECEA] bg-white text-[#55605C] hover:bg-[#FAFBFB] hover:border-[#DDE2E0]"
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
                className="text-xs font-semibold text-[#1D2522]"
              >
                {isOtherReason ? (
                  <span>
                    Ghi chú chi tiết{" "}
                    <span className="text-[#D92D20]">
                      * (bắt buộc khi chọn Lý do khác)
                    </span>
                  </span>
                ) : (
                  <span>Ghi chú thêm (không bắt buộc)</span>
                )}
              </label>
              <span
                className={`text-[10px] ${note.length > 500 ? "text-[#D92D20] font-bold" : "text-[#727B77]"}`}
              >
                {note.length}/500
              </span>
            </div>
            <textarea
              id="cancel-order-note"
              rows={2}
              maxLength={500}
              disabled={isSubmitting}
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
              className={`w-full p-2.5 rounded-xl border text-xs text-[#1D2522] placeholder:text-[#A0A8A5] focus:outline-none transition-colors ${
                isOtherReason && !note.trim()
                  ? "border-[#FDA29B] bg-[#FEF3F2]/30 focus:border-[#D92D20]"
                  : "border-[#E9ECEA] bg-white focus:border-[#1D725E]"
              }`}
              data-testid="cancel-order-note-input"
            />
          </div>

          {/* Banner báo lỗi */}
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#D92D20] text-xs flex items-start gap-2 animate-dialog-card-in"
              data-testid="cancel-order-error-banner"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">Không thể hủy đơn hàng</p>
                <p className="text-[11px] leading-relaxed text-[#B42318]">
                  {errorMessage}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 3. Footer hành động */}
        <div className="p-4 sm:p-5 bg-[#FAFBFB] border-t border-[#E9ECEA] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E9ECEA] bg-white text-xs font-bold text-[#55605C] hover:bg-[#F1F3F2] hover:text-[#1D2522] transition-colors disabled:opacity-50 flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D725E]"
            data-testid="cancel-order-back-button"
          >
            Quay lại
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D92D20] hover:bg-[#B42318] active:scale-[0.99] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition-all disabled:opacity-50 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20]"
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
