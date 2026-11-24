import { useState, useCallback, useRef, useEffect } from 'react';
import type { OrderDetail, TakeawayPaymentViewState } from '@contracts';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { paymentUiFromOrder } from '@/features/realtime/payment-snapshot';
import { getCustomerPayment, getCustomerOrderTracking, renewCustomerPayment, OrderApiError } from '@/features/orders/api-client';
import type { PaymentUiStatus, TakeawayPaymentDetails, TakeawayPaymentViewProps } from './types';
import { soundManager } from '@/lib/audio/sound-manager';
import { soundDeduplicator } from '@/lib/audio/sound-deduplicator';

type Input = Pick<TakeawayPaymentViewProps, 'order' | 'payment' | 'uiStatus' | 'onCheckStatus' | 'onRetryNewPayment' | 'onPaymentRenewed'>;
const paymentScope = (payment: TakeawayPaymentViewState | TakeawayPaymentDetails | null, orderId: string) =>
  `${orderId}:${payment?.intentId ?? ''}:${payment?.expiresAt ?? ''}`;

/** Synchronizes payment projections; paid/denied decisions always come from the server. */
export function useTakeawayPayment({
  order: initialOrder, payment: paymentProp, uiStatus: externalUiStatus,
  onCheckStatus, onRetryNewPayment, onPaymentRenewed,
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
  const currentPayment = instructionPayment && instructionPayment.intentId && basePayment?.intentId === instructionPayment.intentId && basePayment.expiresAt === instructionPayment.expiresAt &&
    !('qrPayload' in basePayment && basePayment.qrPayload) && !('checkoutUrl' in basePayment && basePayment.checkoutUrl) && (!basePayment.status || basePayment.status === 'pending')
    ? instructionPayment
    : basePayment;
  const [deniedOrderId, setDeniedOrderId] = useState<string | null>(null);
  const [expiredScope, setExpiredScope] = useState<string | null>(() => (
    initialPayment?.status === 'expired' ? paymentScope(initialPayment, initialOrder.id) : null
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

  const expiryScope = paymentScope(currentPayment, currentOrder.id);
  const isExpiredLocal = expiredScope === expiryScope;
  const projectedStatus = paymentUiFromOrder(currentOrder);
  const baseStatus = externalUiStatus || (usesParentSnapshot ? projectedStatus : internalStatus);
  const activeStatus: PaymentUiStatus = projectedStatus === 'review_required' || projectedStatus === 'paid'
    ? projectedStatus
    : isExpiredLocal || projectedStatus === 'expired' || baseStatus === 'expired' ? 'expired' : baseStatus;
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isRetryingNewPayment, setIsRetryingNewPayment] = useState<boolean>(false);
  const renewalInFlight = useRef(false);
  const renewalController = useRef<AbortController | null>(null);
  useEffect(() => () => { renewalController.current?.abort(); }, [initialOrder.id]);
  const [renewalError, setRenewalError] = useState<string | null>(null);
  const [renewalReviewRequired, setRenewalReviewRequired] = useState(false);

  // Baseline seeding cho đơn đã thanh toán trước đó
  const initialStatus = paymentUiFromOrder(initialOrder);
  useEffect(() => {
    if (initialStatus === 'paid' || initialPayment?.status === 'paid') {
      soundDeduplicator.seedBaseline([`payment-success:takeaway:${initialOrder.id}`]);
    }
  }, [initialOrder.id, initialStatus, initialPayment?.status]);

  // Phát âm thanh khi trạng thái thanh toán chuyển sang PAID thực sự từ backend
  useEffect(() => {
    if (activeStatus === 'paid') {
      if (soundDeduplicator.checkAndMark(`payment-success:takeaway:${currentOrder.id}`)) {
        void soundManager.playPaymentSuccess('customer');
      }
    }
  }, [activeStatus, currentOrder.id]);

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
          setExpiredScope(paymentScope(fresh, currentOrder.id));
          setInternalStatus('expired');
          return;
        }
        if (fresh.status === 'pending' && (fresh.qrPayload || fresh.checkoutUrl)) {
          setExpiredScope(scope => scope === paymentScope(fresh, currentOrder.id) ? null : scope);
          setInternalStatus('pending_payment');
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
  }, [paymentIntentId, needsPaymentInstructions, currentOrder.id, expiresAt]);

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
          setExpiredScope(paymentScope(fresh.payment, fresh.id));
          setInternalStatus('expired');
        } else if (fresh.payment.status === 'pending' && (!fresh.payment.expiresAt || Date.parse(fresh.payment.expiresAt) > Date.now())) {
          setExpiredScope(scope => scope === paymentScope(fresh.payment as TakeawayPaymentViewState, fresh.id) ? null : scope);
        }
      }
      setInternalStatus(paymentUiFromOrder(fresh));
    },
    onError: error => {
      if ([401, 403, 404, 410].includes((error as { status?: number }).status ?? 0)) {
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
    if (renewalInFlight.current) return;
    renewalInFlight.current = true;
    const controller = new AbortController();
    renewalController.current = controller;
    setIsRetryingNewPayment(true);
    setRenewalError(null);
    try {
      if (onRetryNewPayment) await onRetryNewPayment();
      else if (paymentIntentId) {
        const renewed = await renewCustomerPayment(paymentIntentId, controller.signal);
        if (controller.signal.aborted) return;
        // A fresh, still-valid intent or a payment that won the race is returned
        // unchanged; it remains authoritative and is never locally marked paid.
        if (renewed.id === currentOrder.id) {
          setCurrentOrder(renewed);
          setCurrentPayment(renewed.payment as TakeawayPaymentViewState);
          setInstructionPayment(null);
          setExpiredScope(null);
          setInternalStatus(paymentUiFromOrder(renewed));
          if (onCheckStatus) await onCheckStatus();
        } else onPaymentRenewed?.(renewed);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      setRenewalReviewRequired(error instanceof OrderApiError && error.error.code === 'PAYMENT_REVIEW_REQUIRED');
      setRenewalError(error instanceof OrderApiError ? error.message : 'Chưa thể làm mới mã thanh toán. Vui lòng thử lại.');
    } finally {
      renewalInFlight.current = false;
      setIsRetryingNewPayment(false);
    }
  }, [paymentIntentId, currentOrder.id, onCheckStatus, onRetryNewPayment, onPaymentRenewed]);
  const isExpiredRetrying = isRetryingNewPayment;

  return {
    currentOrder, activeStatus: renewalReviewRequired ? 'review_required' as const : activeStatus,
    isExpiredLocal, isChecking, isExpiredRetrying, renewalError,
    amountVnd, reference, expiresAt, checkoutUrl, qrPayload,
    accessDenied: deniedOrderId === initialOrder.id,
    handleCheckStatus, handleExpiredTrigger, handleExpiredRefresh,
  };
}
