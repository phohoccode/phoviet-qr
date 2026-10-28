import { useState, useCallback, useRef, useEffect } from 'react';
import type { OrderDetail, TakeawayPaymentViewState } from '@contracts';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { paymentUiFromOrder } from '@/features/realtime/payment-snapshot';
import { getCustomerPayment, getCustomerOrderTracking } from '@/features/orders/api-client';
import type { PaymentUiStatus, TakeawayPaymentDetails, TakeawayPaymentViewProps } from './types';

type Input = Pick<TakeawayPaymentViewProps, 'order' | 'payment' | 'uiStatus' | 'onCheckStatus' | 'onRetryNewPayment'>;

/** Synchronizes payment projections; paid/denied decisions always come from the server. */
export function useTakeawayPayment({
  order: initialOrder, payment: paymentProp, uiStatus: externalUiStatus,
  onCheckStatus, onRetryNewPayment,
}: Input) {
  const [storedOrder, setCurrentOrder] = useState<OrderDetail>(initialOrder);

  const usesParentSnapshot = Boolean(onCheckStatus) || storedOrder.id !== initialOrder.id;
  const currentOrder = usesParentSnapshot ? initialOrder : storedOrder;
  const orderRef = useRef(currentOrder);
  useEffect(() => { orderRef.current = currentOrder; }, [currentOrder]);
  const initialPayment = (paymentProp || (initialOrder.payment as TakeawayPaymentViewState)) ?? null;
  const [storedPayment, setCurrentPayment] = useState<TakeawayPaymentViewState | TakeawayPaymentDetails | null>(initialPayment);
  const [instructionPayment, setInstructionPayment] = useState<TakeawayPaymentViewState | TakeawayPaymentDetails | null>(null);
  const basePayment = usesParentSnapshot ? initialPayment : storedPayment;
  const currentPayment = instructionPayment && instructionPayment.intentId && basePayment?.intentId === instructionPayment.intentId && (!basePayment.status || basePayment.status === 'pending')
    ? instructionPayment
    : basePayment;
  const [deniedOrderId, setDeniedOrderId] = useState<string | null>(null);
  const [expiredScope, setExpiredScope] = useState<string | null>(() => (
    initialPayment?.status === 'expired' ? initialPayment.intentId ?? initialOrder.id : null
  ));

  // Suy luận trạng thái UI từ backend snapshot hoặc override từ bên ngoài
  const [internalStatus, setInternalStatus] = useState<PaymentUiStatus>(() => {
    if (externalUiStatus) return externalUiStatus;
    if (!initialPayment) return 'pending_payment';

    if (initialPayment.reconciliationRequired || initialPayment.status === 'exception' || initialOrder.status === 'payment_exception') {
      return 'review_required';
    }
    if (paymentUiFromOrder(initialOrder) === 'paid') {
      return 'paid';
    }
    if (initialPayment.status === 'expired') {
      return 'expired';
    }
    if (initialPayment.status === 'failed') {
      return 'failed';
    }
    return 'pending_payment';
  });

  const expiryScope = currentPayment?.intentId ?? initialOrder.id;
  const isExpiredLocal = expiredScope === expiryScope;
  const projectedStatus = paymentUiFromOrder(currentOrder);
  const baseStatus = externalUiStatus || (usesParentSnapshot ? projectedStatus : internalStatus);
  const activeStatus: PaymentUiStatus = projectedStatus === 'review_required' || projectedStatus === 'paid'
    ? projectedStatus
    : isExpiredLocal || baseStatus === 'expired' ? 'expired' : baseStatus;
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isRetryingNewPayment, setIsRetryingNewPayment] = useState<boolean>(false);

  const amountVnd = currentPayment?.amountVnd ?? currentOrder.totalVnd;
  // Theo handoff Codex P4-C01: intentId và order.id không phải là nội dung chuyển khoản, không dùng làm reference
  const reference = (currentPayment as { reference?: string | null })?.reference || null;
  const expiresAt = currentPayment?.expiresAt || null;
  const checkoutUrl = currentPayment && 'checkoutUrl' in currentPayment ? currentPayment.checkoutUrl : null;
  const qrPayload = currentPayment && 'qrPayload' in currentPayment ? currentPayment.qrPayload : null;

  // Order creation provisions provider instructions asynchronously. The order
  // projection may therefore contain a pending intent with both fields null;
  // poll the dedicated payment projection until instructions are available.
  const paymentIntentId = currentPayment?.intentId ?? null;
  const needsPaymentInstructions = Boolean(
    paymentIntentId &&
    currentPayment?.status === 'pending' &&
    !qrPayload &&
    !checkoutUrl,
  );
  useEffect(() => {
    if (!paymentIntentId || !needsPaymentInstructions) return;

    let cancelled = false;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const fresh = await getCustomerPayment(paymentIntentId, controller.signal, true);
        if (cancelled) return;
        setInstructionPayment(fresh);
        const expiresAtMs = Date.parse(fresh.expiresAt);
        if (fresh.status === 'expired' || (Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now())) {
          setExpiredScope(paymentIntentId);
          setInternalStatus('expired');
          return;
        }
        if (fresh.status === 'pending' && (fresh.qrPayload || fresh.checkoutUrl)) {
          setExpiredScope(scope => scope === paymentIntentId ? null : scope);
          return;
        }
        if (fresh.status === 'pending') timer = setTimeout(poll, 2500);
      } catch {
        if (!cancelled) timer = setTimeout(poll, 5000);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [paymentIntentId, needsPaymentInstructions]);

  // Order GET projects payment and order together. Parent tracking owns its
  // own scheduler when embedded, so this view never creates a second loop.
  const paymentSync = useAuthorizedSnapshot({
    scope: 'guest-payment:' + initialOrder.id, audience: 'guest', enabled: !onCheckStatus,
    pollMs: 5000,
    fetchSnapshot: signal => getCustomerOrderTracking(initialOrder.id, signal),
    onSnapshot: fresh => {
      if (fresh.id !== initialOrder.id) return;
      if (fresh.id === orderRef.current.id && fresh.version < orderRef.current.version) return;
      orderRef.current = fresh;
      setCurrentOrder(fresh);
      setDeniedOrderId(null);
      if (fresh.payment?.kind === 'takeaway') {
        setCurrentPayment(fresh.payment);
        if (fresh.payment.status === 'expired') {
          setExpiredScope(fresh.payment.intentId);
          setInternalStatus('expired');
        } else if (fresh.payment.status === 'pending' && (!fresh.payment.expiresAt || Date.parse(fresh.payment.expiresAt) > Date.now())) {
          setExpiredScope(scope => scope === fresh.payment.intentId ? null : scope);
        }
      }
      setInternalStatus(paymentUiFromOrder(fresh));
    },
    onError: error => {
      if ([401,403,404,410].includes((error as { status?: number }).status ?? 0)) {
        setCurrentPayment(null); setDeniedOrderId(initialOrder.id);
      }
      setInternalStatus('network_error');
    },
  });
  const { retry: retryPayment } = paymentSync;
  const handleCheckStatus = useCallback(async () => {
    if (isChecking) return;
    setIsChecking(true);
    try {
      if (onCheckStatus) await onCheckStatus();
      else await retryPayment();
    } finally { setIsChecking(false); }
  }, [isChecking, onCheckStatus, retryPayment]);

  const handleExpiredTrigger = async () => {
    setExpiredScope(expiryScope);
    setInternalStatus('expired');
    // Theo P4-C01: Đồng hồ đếm ngược cục bộ không tự ý chốt hết hạn nếu máy chủ chưa xác nhận
    await handleCheckStatus();
  };
  const handleExpiredRefresh = useCallback(async () => {
    if (onRetryNewPayment) {
      if (isRetryingNewPayment) return;
      setIsRetryingNewPayment(true);
      try {
        await onRetryNewPayment();
      } finally {
        setIsRetryingNewPayment(false);
      }
      return;
    }
    await handleCheckStatus();
  }, [handleCheckStatus, isRetryingNewPayment, onRetryNewPayment]);
  const isExpiredRetrying = onRetryNewPayment ? isRetryingNewPayment : isChecking;

  return {
    currentOrder, activeStatus, isExpiredLocal, isChecking, isExpiredRetrying,
    amountVnd, reference, expiresAt, checkoutUrl, qrPayload,
    accessDenied: deniedOrderId === initialOrder.id,
    handleCheckStatus, handleExpiredTrigger, handleExpiredRefresh,
  };
}
