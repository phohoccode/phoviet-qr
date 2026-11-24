'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Banknote,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import type { OrderDetail } from '../../../../docs/contracts/types';
import { useScrollLock } from '@/hooks/use-scroll-lock';

export interface TakeawayCashConfirmDialogProps {
  order: OrderDetail | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirmCashPayment: (
    order: OrderDetail,
    requestId: string
  ) => Promise<void>;
  className?: string;
}

interface ModalContentProps {
  order: OrderDetail;
  onClose: () => void;
  onConfirmCashPayment: (
    order: OrderDetail,
    requestId: string
  ) => Promise<void>;
  className?: string;
}

const TakeawayCashConfirmModalContent: React.FC<ModalContentProps> = ({
  order,
  onClose,
  onConfirmCashPayment,
  className = '',
}) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Giữ nguyên requestId qua các lần retry khi gặp sự cố mạng hoặc timeout 500
  const requestIdRef = useRef<string>(crypto.randomUUID());

  // Đóng dialog bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  const ticketDisplay =
    order.ticketNo !== null && order.ticketNo !== undefined
      ? `#${String(order.ticketNo).padStart(3, '0')}`
      : `#${order.id.slice(0, 6).toUpperCase()}`;

  const amountFormatted =
    new Intl.NumberFormat('vi-VN').format(order.totalVnd) + ' đ';

  const handleConfirm = async () => {
    if (isSubmitting) return;

    const targetRequestId = requestIdRef.current;
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await onConfirmCashPayment(order, targetRequestId);
      onClose();
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể xác nhận tiền mặt. Vui lòng kiểm tra lại kết nối.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs animate-dialog-backdrop-in overflow-y-auto ${className}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cash-confirm-dialog-title"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-[#E9ECEA] overflow-hidden animate-dialog-card-in my-auto max-h-[calc(100dvh-1.5rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-[#E9ECEA] bg-[#FAFBFB] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E8F4F0] text-[#1D725E] flex items-center justify-center shrink-0">
              <Banknote className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="cash-confirm-dialog-title"
                className="text-sm font-bold text-[#1D2522]"
              >
                Xác nhận đã nhận tiền mặt
              </h2>
              <p className="text-[11px] text-[#727B77]">
                Đơn mang đi · Nhận tại quầy
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#727B77] hover:bg-[#F1F3F2] hover:text-[#1D2522] transition-colors disabled:opacity-50"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nội dung câu hỏi và chi tiết */}
        <div className="p-5 space-y-4">
          <div className="p-4 rounded-xl bg-[#FAFBFB] border border-[#E9ECEA] text-center space-y-1.5">
            <p className="text-xs text-[#55605C]">
              Xác nhận đã thu đủ{' '}
              <strong className="text-base text-[#1D725E] font-extrabold block mt-1">
                {amountFormatted}
              </strong>{' '}
              tiền mặt cho đơn{' '}
              <strong className="text-[#1D2522] font-bold">
                {ticketDisplay}
              </strong>
              ?
            </p>
            {'cashPaymentRequested' in order && order.cashPaymentRequested && (
              <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E8F4F0] text-[#1D725E] border border-[#C6E7DC]">
                <CheckCircle2 className="w-3 h-3" />
                <span>Khách đã yêu cầu thanh toán tiền mặt</span>
              </span>
            )}
          </div>

          <p className="text-xs text-[#727B77] leading-relaxed">
            Chỉ xác nhận khi đã nhận đủ tiền mặt thực tế từ khách hàng. Sau khi xác nhận, đơn hàng sẽ được chuyển vào hàng đợi chế biến của bếp và hệ thống của khách sẽ tự động cập nhật.
          </p>

          {/* Lỗi nếu có */}
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#D92D20] text-xs flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Nút thao tác */}
        <div className="p-4 bg-[#FAFBFB] border-t border-[#E9ECEA] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#E9ECEA] bg-white text-xs font-bold text-[#55605C] hover:bg-[#F1F3F2] hover:text-[#1D2522] transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirm}
            className="px-4 py-2.5 rounded-xl bg-[#1D725E] hover:bg-[#165B4B] active:scale-[0.99] text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#1D725E]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang xác nhận...</span>
              </>
            ) : (
              <span>Xác nhận đã nhận tiền mặt</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export const TakeawayCashConfirmDialog: React.FC<TakeawayCashConfirmDialogProps> = (props) => {
  useScrollLock(props.isOpen && Boolean(props.order));

  if (!props.isOpen || !props.order) return null;
  return <TakeawayCashConfirmModalContent {...props} order={props.order} />;
};
