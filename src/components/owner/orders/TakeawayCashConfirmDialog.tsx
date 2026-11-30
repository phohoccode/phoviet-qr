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
import { useAnimatedDialogClose } from '../use-animated-dialog-close';
import { Badge } from '@/components/ui';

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
  const { isClosing, handleAnimatedClose } = useAnimatedDialogClose(onClose);

  // Giữ nguyên requestId qua các lần retry khi gặp sự cố mạng hoặc timeout 500
  const requestIdRef = useRef<string>(crypto.randomUUID());

  // Đóng dialog bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, handleAnimatedClose]);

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
      handleAnimatedClose();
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
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs overflow-y-auto ${
        isClosing ? 'animate-dialog-backdrop-out' : 'animate-dialog-backdrop-in'
      } ${className}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cash-confirm-dialog-title"
      onClick={() => !isSubmitting && handleAnimatedClose()}
    >
      <div
        className={`bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[calc(100dvh-1.5rem)] ${
          isClosing ? 'animate-dialog-card-out' : 'animate-dialog-card-in'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 border-b border-slate-100 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-100 text-[#35977D] flex items-center justify-center shrink-0">
              <Banknote className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="cash-confirm-dialog-title"
                className="text-base font-semibold text-slate-900"
              >
                Xác nhận đã nhận tiền mặt
              </h2>
              <p className="text-xs font-normal text-slate-500">
                Đơn mang đi · Nhận tại quầy
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="w-10 h-10 shrink-0 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 flex items-center justify-center transition-colors disabled:opacity-50"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nội dung câu hỏi và chi tiết */}
        <div className="p-4 md:p-5 space-y-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-1.5">
            <p className="text-xs text-slate-700">
              Xác nhận đã thu đủ{' '}
              <strong className="text-xl md:text-2xl text-[#35977D] font-bold block mt-1 tabular-nums">
                {amountFormatted}
              </strong>{' '}
              tiền mặt cho đơn{' '}
              <strong className="text-slate-900 font-semibold tabular-nums">
                {ticketDisplay}
              </strong>
              ?
            </p>
            {'cashPaymentRequested' in order && order.cashPaymentRequested && (
              <Badge
                variant="brand"
                size="md"
                icon={<CheckCircle2 className="w-3 h-3" />}
                className="mt-1 gap-1.5"
              >
                Khách đã yêu cầu thanh toán tiền mặt
              </Badge>
            )}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Chỉ xác nhận khi đã nhận đủ tiền mặt thực tế từ khách hàng. Sau khi xác nhận, đơn hàng sẽ được chuyển vào hàng đợi chế biến của bếp và hệ thống của khách sẽ tự động cập nhật.
          </p>

          {/* Lỗi nếu có */}
          {errorMessage && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 text-xs flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Nút thao tác */}
        <div className="px-4 py-3.5 md:px-5 md:py-4 bg-white border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleAnimatedClose}
            className="h-11 px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirm}
            className="h-11 px-5 rounded-xl bg-[#35977D] hover:bg-[#2B836B] active:scale-[0.99] text-white text-sm font-semibold flex items-center gap-2 shadow-none transition-all disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#35977D]"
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
