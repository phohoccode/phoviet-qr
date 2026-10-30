import { useState, useEffect, useRef, useCallback, type FormEvent, type ChangeEvent } from 'react';
import { MenuApiError } from '@/features/owner/api-client';
import { useAnimatedDialogClose } from '../use-animated-dialog-close';
import type { ModalContentProps } from './TakeawayPickupVerificationDialog';

/** Owns pickup input and uncertain verification; the server verifies payment/code. */
export function usePickupVerification({ order, onClose, onConfirmPickup, onRefreshOrders }: ModalContentProps) {
  const [pickupCode, setPickupCode] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState<boolean>(false);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
  const { isClosing, handleAnimatedClose: closeDialog } = useAnimatedDialogClose(onClose);

  // Stable requestId per command, including retries with an uncertain outcome.
  const requestIdRef = useRef<string>(crypto.randomUUID());
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Focus input khi mở modal
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleAnimatedClose = useCallback(() => {
    if (!isSubmitting) closeDialog();
  }, [isSubmitting, closeDialog]);

  // Lắng nghe phím Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleAnimatedClose]);

  // Lọc chỉ giữ các ký tự số, tối đa 6 chữ số, giữ nguyên số 0 đầu
  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const digitsOnly = rawVal.replace(/\D/g, '').slice(0, 6);
    setPickupCode(digitsOnly);
    if (errorMessage) {
      setErrorMessage(null);
      setIsConflict(false);
    }
  };

  const isCodeValid = order.payment.kind === 'owner_cash' || /^[0-9]{6}$/.test(pickupCode);
  const canSubmit = isCodeValid && order.status === 'ready' && !isSubmitting;

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    setIsConflict(false);
    setRetryAfterSeconds(null);

    try {
      await onConfirmPickup(order, pickupCode, requestIdRef.current);
      handleAnimatedClose();
    } catch (err: unknown) {
      if (err instanceof MenuApiError) {
        const status = err.status;
        const code = err.error.code;
        // A definitive rejection ends this intent. A correction/retry must not
        // reuse its fingerprint; network/5xx uncertainty retains the same key.
        if (status >= 400 && status < 500) requestIdRef.current = crypto.randomUUID();

        if (code === 'INVALID_PICKUP_CODE' || status === 422 || status === 400) {
          setErrorMessage('Mã chưa chính xác, vui lòng kiểm tra lại.');
        } else if (code === 'ORDER_ALREADY_COMPLETED') {
          setIsConflict(true);
          setErrorMessage('Đơn hàng này đã được xác nhận hoàn tất trước đó.');
          void onRefreshOrders?.();
        } else if (code === 'PAYMENT_REVIEW_REQUIRED') {
          setIsConflict(true);
          setErrorMessage('Đơn hàng đang bị tạm giữ để đối soát thanh toán. Không thể giao món.');
          void onRefreshOrders?.();
        } else if (code === 'PICKUP_NOT_ALLOWED') {
          setErrorMessage('Đơn hàng chưa đủ điều kiện giao món (chưa sẵn sàng hoặc chưa thanh toán).');
        } else if (code === 'PICKUP_CREDENTIAL_UNAVAILABLE' || status === 503) {
          setErrorMessage('Dịch vụ mã nhận món tạm thời không khả dụng. Vui lòng liên hệ hỗ trợ.');
        } else if (code === 'DUPLICATE_REQUEST_CONFLICT') {
          setErrorMessage('Mã yêu cầu bị xung đột dữ liệu. Vui lòng kiểm tra lại thao tác.');
        } else if (code === 'RATE_LIMITED' || status === 429) {
          const waitSec = err.retryAfterSeconds ?? 15;
          setRetryAfterSeconds(waitSec);
          setErrorMessage(`Đã thử quá nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`);
        } else if (status === 409 || code === 'INVALID_STATE_TRANSITION') {
          setIsConflict(true);
          setErrorMessage('Trạng thái đơn hàng đã thay đổi trên hệ thống.');
          void onRefreshOrders?.();
        } else if (status >= 500 || code === 'INTERNAL_ERROR') {
          setErrorMessage(
            'Máy chủ chưa xác nhận được kết quả. Bấm lại để kiểm tra lại trạng thái.'
          );
        } else {
          setErrorMessage(err.error.message || 'Không thể xác minh mã nhận món.');
        }
      } else {
        setErrorMessage('Mất kết nối mạng. Hãy bấm thử lại để tiếp tục với đúng yêu cầu ban đầu.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    pickupCode, isSubmitting, errorMessage, isConflict, retryAfterSeconds,
    isClosing, inputRef, canSubmit, handleAnimatedClose, handleInputChange, handleSubmit,
  };
}
