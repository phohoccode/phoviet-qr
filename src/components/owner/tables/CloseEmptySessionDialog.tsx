"use client";

import React, { useEffect } from "react";
import { AlertTriangle, Clock, Loader2, X, AlertCircle } from "lucide-react";
import type { OwnerTable } from "@/types/contracts/table-qr";
import { useScrollLock } from "@/hooks/use-scroll-lock";
import { useAnimatedDialogClose } from "@/hooks/use-animated-dialog-close";

export interface CloseEmptySessionDialogProps {
  isOpen: boolean;
  table: OwnerTable | null;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
}

/**
 * CloseEmptySessionDialog — Hộp thoại xác nhận kết thúc phiên bàn trống hoặc phiên đã hết hạn.
 * An toàn, không bắt chủ quán thao tác thanh toán giả khi bàn chưa phát sinh đơn hàng.
 * Thu hồi mã PIN và giải phóng bàn để sẵn sàng đón lượt khách mới.
 */
export const CloseEmptySessionDialog: React.FC<
  CloseEmptySessionDialogProps
> = ({
  isOpen,
  table,
  isSubmitting = false,
  errorMessage = null,
  onClose,
  onConfirm,
}) => {
  useScrollLock(isOpen);
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  // Bắt phím Escape để đóng modal an toàn
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        handleAnimatedClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, handleAnimatedClose]);

  if (!isOpen || !table || !table.session) return null;

  const isExpired = table.session.pinState === "expired";
  const actionTitle = isExpired
    ? "Kết thúc phiên hết hạn"
    : "Kết thúc phiên trống";
  const sessionSnippet = table.session.id.slice(0, 8);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto ${
        isClosing ? "animate-dialog-backdrop-out" : "animate-dialog-backdrop-in"
      }`}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="close-empty-dialog-title"
      aria-describedby="close-empty-dialog-desc"
    >
      {/* Backdrop click blocker */}
      <div
        className="fixed inset-0 -z-10"
        onClick={() => !isSubmitting && handleAnimatedClose()}
        aria-hidden="true"
      />

      <div
        className={`w-full max-w-md bg-white rounded-2xl sm:rounded-3xl border border-slate-200 shadow-2xl p-4 sm:p-6 space-y-4 overflow-hidden my-auto max-h-[calc(100dvh-1.5rem)] ${
          isClosing ? "animate-dialog-card-out" : "animate-dialog-card-in"
        }`}
      >
        {/* Header với Icon nhận diện & Nút đóng */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                isExpired
                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                  : "bg-[#E8F4F0] text-[#35977D] border border-[#C6E7DC]"
              }`}
            >
              {isExpired ? (
                <Clock className="w-5 h-5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3
                id="close-empty-dialog-title"
                className="text-base sm:text-lg font-bold text-slate-900 leading-snug"
              >
                {actionTitle} · {table.label}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mã phiên:{" "}
                <span className="font-mono font-medium text-slate-900">
                  {sessionSnippet}...
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnimatedClose}
            disabled={isSubmitting}
            className="w-8 h-8 rounded-xl text-slate-500 hover:bg-slate-50 hover:text-slate-900 flex items-center justify-center transition-colors disabled:opacity-50"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Thông báo lỗi nếu thao tác thất bại */}
        {errorMessage && (
          <div
            role="alert"
            className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-600 flex items-start gap-2 animate-in fade-in"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1 leading-relaxed">{errorMessage}</span>
          </div>
        )}

        {/* Nội dung giải thích & lưu ý quyền cũ */}
        <div
          id="close-empty-dialog-desc"
          className="space-y-2.5 text-xs text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200"
        >
          <div className="flex items-center gap-1.5 font-semibold text-slate-900">
            <span>Xác nhận thông tin phiên bàn:</span>
          </div>
          <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
            <li>Phiên bàn hiện tại chưa phát sinh đơn hàng nào (0 món).</li>
            <li>
              Mã PIN và quyền truy cập QR Quick của khách tại phiên này sẽ{" "}
              <strong className="text-rose-600">
                hết hiệu lực ngay lập tức
              </strong>
              .
            </li>
            <li>
              Bàn sẽ trở lại trạng thái <strong>Bàn trống</strong> để mở phiên
              mới và cấp mã PIN mới.
            </li>
          </ul>
        </div>

        {/* Hành động Footer */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={handleAnimatedClose}
            disabled={isSubmitting}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#35977D] disabled:opacity-50"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={() => onConfirm()}
            disabled={isSubmitting}
            className={`h-9 px-4 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 transition-all shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-60 ${
              isExpired
                ? "bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-600"
                : "bg-[#35977D] hover:bg-[#2B836B] focus-visible:ring-[#35977D]"
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Đang kết thúc phiên...</span>
              </>
            ) : (
              <span>Xác nhận kết thúc phiên</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
