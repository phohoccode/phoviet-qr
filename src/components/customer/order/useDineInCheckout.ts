'use client';

/**
 * HOOK XỬ LÝ ĐẶT MÓN DINE-IN (P3-G01)
 *
 * Quản lý trạng thái:
 * - 'idle': Chưa gửi đơn
 * - 'submitting': Đang gửi POST /api/public/orders (khóa nút, spinner)
 * - 'uncertain': Timeout hoặc lỗi mạng chưa rõ kết quả -> giữ nguyên clientRequestId để retry
 * - 'error': Lỗi nghiệp vụ từ máy chủ (hết phiên bàn, giá đổi, hết món...)
 * - 'confirmed': Server trả 201 OrderDetail -> xóa giỏ hàng, chuyển sang vé đơn
 */

import { useState, useRef, useCallback } from 'react';
import type {
  CreateOrderV1Input,
  OrderDetail,
} from '@contracts';
import type { CartResult, OrderDraft } from '@/features/cart';
import { submitCustomerOrder } from '@/features/orders/api-client';
import {
  clearPendingIntentFromStorage,
  loadPendingIntentFromStorage,
  savePendingIntentToStorage,
} from './checkout-intent-storage';
import { getCheckoutFailure, type CheckoutErrorState } from './checkout-error-policy';

export type { CheckoutErrorState } from './checkout-error-policy';

export type CheckoutSubmissionStatus =
  | 'idle'
  | 'submitting'
  | 'uncertain'
  | 'confirmed'
  | 'error';

export interface UseDineInCheckoutProps {
  qrCode: string;
  isTableVerified: boolean;
  isTakeaway: boolean;
  unverifiedMessage?: string;
  prepareOrderDraft?: () => CartResult<OrderDraft>;
  clearCart?: () => CartResult<void>;
  refreshCart?: () => Promise<CartResult<void>>;
  onOrderConfirmed?: (order: OrderDetail) => void;
  isDemo?: boolean;
}

export type { PersistedPendingIntent } from './checkout-intent-storage';

export function useDineInCheckout({
  qrCode,
  isTableVerified,
  isTakeaway,
  unverifiedMessage,
  prepareOrderDraft,
  clearCart,
  refreshCart,
  onOrderConfirmed,
}: UseDineInCheckoutProps) {
  // Check on mount if there is a saved pending intent
  const initialPendingIntent =
    typeof window !== 'undefined' && qrCode
      ? loadPendingIntentFromStorage(qrCode)
      : null;

  const [status, setStatus] = useState<CheckoutSubmissionStatus>(() =>
    initialPendingIntent ? 'uncertain' : 'idle'
  );
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState<CheckoutErrorState | null>(() =>
    initialPendingIntent
      ? {
          message:
            'Đơn trước đó chưa rõ kết quả gửi. Bấm "Kiểm tra lại trạng thái đơn" để xác nhận mà không lo gửi trùng.',
          canRetrySameKey: true,
        }
      : null
  );
  const [clientRequestId, setClientRequestId] = useState<string | null>(
    () => initialPendingIntent?.clientRequestId || null
  );
  const [pendingPayload, setPendingPayload] = useState<CreateOrderV1Input | null>(() =>
    initialPendingIntent
      ? {
          qrCode: initialPendingIntent.qrCode,
          clientRequestId: initialPendingIntent.clientRequestId,
          menuRevision: initialPendingIntent.menuRevision,
          items: initialPendingIntent.items,
          note: null,
        }
      : null
  );

  // Stable clientRequestId (UUID v4) giữ nguyên qua timeout / retry cùng intent (P3-C01/P3-C03)
  const clientRequestIdRef = useRef<string | null>(
    initialPendingIntent?.clientRequestId || null
  );
  // Snapshot payload ban đầu để retry nếu kết nối bị đứt
  const pendingPayloadRef = useRef<CreateOrderV1Input | null>(
    initialPendingIntent
      ? {
          qrCode: initialPendingIntent.qrCode,
          clientRequestId: initialPendingIntent.clientRequestId,
          menuRevision: initialPendingIntent.menuRevision,
          items: initialPendingIntent.items,
          note: null,
        }
      : null
  );
  // Khóa chống double-click: tái sử dụng promise đang thực thi
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);

  const resetCheckout = useCallback(() => {
    setStatus('idle');
    setError(null);
    clientRequestIdRef.current = null;
    pendingPayloadRef.current = null;
    setClientRequestId(null);
    setPendingPayload(null);
    clearPendingIntentFromStorage(qrCode);
  }, [qrCode]);

  const handleExecuteSubmit = useCallback(
    async (payload: CreateOrderV1Input) => {
      setStatus('submitting');
      setError(null);
      savePendingIntentToStorage(payload);

      try {
        const orderResult = await submitCustomerOrder(payload);

        // Thành công: Hủy ID chờ, xóa pending storage, lưu đơn đã chốt và làm sạch giỏ hàng
        clearPendingIntentFromStorage(qrCode);
        clientRequestIdRef.current = null;
        pendingPayloadRef.current = null;
        setClientRequestId(null);
        setPendingPayload(null);
        setConfirmedOrder(orderResult);
        setStatus('confirmed');
        clearCart?.();
        onOrderConfirmed?.(orderResult);
      } catch (err: unknown) {
        const failure = getCheckoutFailure(
          err,
          typeof navigator !== 'undefined' && !navigator.onLine,
        );
        if (failure.intent === 'keep') {
          savePendingIntentToStorage(payload);
          setStatus('uncertain');
          setError(failure.error);
          return;
        }

        if (failure.intent !== 'leave-storage') {
          clearPendingIntentFromStorage(qrCode);
        }
        if (failure.intent === 'refresh-menu') {
          clientRequestIdRef.current = null;
          pendingPayloadRef.current = null;
          setClientRequestId(null);
          setPendingPayload(null);
        }
        setStatus('error');
        setError(failure.error);
        if (failure.intent === 'refresh-menu') void refreshCart?.();
      }
    },
    [clearCart, onOrderConfirmed, qrCode, refreshCart]
  );

  const retryUncertainOrder = useCallback(async () => {
    if (inFlightPromiseRef.current) {
      return inFlightPromiseRef.current;
    }
    if (!pendingPayloadRef.current) {
      return;
    }
    const promise = handleExecuteSubmit(pendingPayloadRef.current);
    inFlightPromiseRef.current = promise;
    try {
      await promise;
    } finally {
      inFlightPromiseRef.current = null;
    }
  }, [handleExecuteSubmit]);

  const submitOrder = useCallback(async () => {
    if (inFlightPromiseRef.current) {
      return inFlightPromiseRef.current;
    }
    if (status === 'submitting') return;

    // F01: Khi đang ở trạng thái UNCERTAIN, KHÔNG tạo request ID mới! Chuyển thẳng sang retry
    if (status === 'uncertain' && pendingPayloadRef.current) {
      return retryUncertainOrder();
    }

    // Cho phép gửi đơn mang đi ở Phase 4 mà không yêu cầu xác thực bàn
    if (!isTakeaway && !isTableVerified) {
      setStatus('error');
      setError({
        message:
          unverifiedMessage || 'Vui lòng nhập mã PIN bàn trước khi gửi đơn.',
        isSessionError: true,
        canRetrySameKey: false,
      });
      return;
    }

    if (!prepareOrderDraft) {
      setStatus('error');
      setError({
        message: 'Giỏ hàng chưa sẵn sàng. Vui lòng thử lại.',
        canRetrySameKey: false,
      });
      return;
    }

    const draftResult = prepareOrderDraft();
    if (!draftResult.ok) {
      setStatus('error');
      setError({
        code: draftResult.issue.code,
        message:
          draftResult.issue.message ||
          'Giỏ hàng chưa đủ điều kiện đặt món. Vui lòng kiểm tra lại.',
        canRetrySameKey: false,
      });
      return;
    }

    // Sinh stable UUID v4 nếu chưa có
    if (!clientRequestIdRef.current) {
      const newId = crypto.randomUUID();
      clientRequestIdRef.current = newId;
      setClientRequestId(newId);
    }
    const targetRequestId = clientRequestIdRef.current;

    const payload: CreateOrderV1Input = {
      qrCode,
      clientRequestId: targetRequestId,
      menuRevision: draftResult.value.menuRevision,
      items: draftResult.value.items,
      note: draftResult.value.note ?? null,
    };
    pendingPayloadRef.current = payload;
    setPendingPayload(payload);

    const promise = handleExecuteSubmit(payload);
    inFlightPromiseRef.current = promise;
    try {
      await promise;
    } finally {
      inFlightPromiseRef.current = null;
    }
  }, [
    handleExecuteSubmit,
    isTableVerified,
    isTakeaway,
    unverifiedMessage,
    prepareOrderDraft,
    qrCode,
    retryUncertainOrder,
    status,
  ]);

  return {
    status,
    confirmedOrder,
    error,
    clientRequestId,
    pendingPayload,
    submitOrder,
    retryUncertainOrder,
    resetCheckout,
  };
}

export type DineInCheckoutInstance = ReturnType<typeof useDineInCheckout>;

