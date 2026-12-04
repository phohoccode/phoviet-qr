import { useState, useCallback, useRef, useEffect } from 'react';
import type { OrderDetail, TakeawayPaymentViewState } from '@contracts';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import { paymentUiFromOrder } from '@/features/realtime/payment-snapshot';
import { getCustomerPayment, getCustomerOrderTracking, renewCustomerPayment, OrderApiError } from '@/features/orders/api-client';
import type { PaymentUiStatus, TakeawayPaymentDetails, TakeawayPaymentViewProps } from './types';

type Input = Pick<TakeawayPaymentViewProps, 'order' | 'payment' | 'uiStatus' | 'onCheckStatus' | 'onRetryNewPayment' | 'onPaymentRenewed'>;
const paymentScope = (payment: TakeawayPaymentViewState | TakeawayPaymentDetails | null, orderId: string) =>
  `${orderId}:${payment?.intentId ?? ''}:${payment?.expiresAt ?? ''}`;

const MANUAL_CHECK_COOLDOWN_MS = 2500;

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
  const isCashRequestedFromBase = Boolean(
    (currentOrder.type === 'takeaway' &&
      (currentOrder.cashPaymentRequested ||
        currentOrder.paymentMethod === 'cash')) ||
      (basePayment &&
        'cashPaymentRequested' in basePayment &&
        basePayment.cashPaymentRequested),
  );
  const currentPayment =
    !isCashRequestedFromBase &&
    currentOrder.status === 'pending_payment' &&
    instructionPayment &&
    instructionPayment.intentId &&
    basePayment?.intentId === instructionPayment.intentId &&
    basePayment.expiresAt === instructionPayment.expiresAt &&
    !('qrPayload' in basePayment && basePayment.qrPayload) &&
    !('checkoutUrl' in basePayment && basePayment.checkoutUrl) &&
    (!basePayment.status || basePayment.status === 'pending')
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

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' ? navigator.onLine : true,
  );
  const [isChecking, setIsChecking] = useState<boolean>(false);
  const [isCheckCooldown, setIsCheckCooldown] = useState<boolean>(false);
  const [manualCheckNotice, setManualCheckNotice] = useState<string | null>(null);
  const [isRetryingNewPayment, setIsRetryingNewPayment] = useState<boolean>(false);

  const renewalInFlight = useRef(false);
  const renewalController = useRef<AbortController | null>(null);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
      renewalController.current?.abort();
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
    };
  }, [initialOrder.id]);

  const expiryScope = paymentScope(currentPayment, currentOrder.id);
  const isExpiredLocal = expiredScope === expiryScope;
  const projectedStatus = paymentUiFromOrder(currentOrder);
  const baseStatus = externalUiStatus || (usesParentSnapshot ? projectedStatus : internalStatus);
  const activeStatus: PaymentUiStatus = projectedStatus === 'review_required' || projectedStatus === 'paid'
    ? projectedStatus
    : isExpiredLocal || projectedStatus === 'expired' || baseStatus === 'expired' || currentOrder.status === 'cancelled'
      ? 'expired'
      : baseStatus;
  const [renewalError, setRenewalError] = useState<string | null>(null);
  const [renewalReviewRequired, setRenewalReviewRequired] = useState(false);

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
    currentOrder.status === 'pending_payment' &&
    !isCashRequestedFromBase &&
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
      setManualCheckNotice(null);
      if (fresh.payment?.kind === 'takeaway') {
        setCurrentPayment(fresh.payment);
        if (
          fresh.payment.cashPaymentRequested ||
          (fresh.type === 'takeaway' && fresh.cashPaymentRequested) ||
          fresh.status !== 'pending_payment'
        ) {
          setInstructionPayment(null);
        }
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
    } finally {
      if (activeRef.current) setIsChecking(false);
    }
  }, [isChecking, onCheckStatus, retryPayment]);

  // Theo dõi trạng thái mạng trình duyệt để phản hồi kịp thời và tự động kiểm tra lại khi có mạng
  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const handleOnline = () => {
      if (!activeRef.current) return;
      setIsOnline(true);
      void handleCheckStatus();
    };
    const handleOffline = () => {
      if (!activeRef.current) return;
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [handleCheckStatus]);

  const handleManualCheckStatus = useCallback(async () => {
    if (isChecking || isCheckCooldown) return;
    setManualCheckNotice(null);
    await handleCheckStatus();
    if (!activeRef.current) return;

    const latestStatus = paymentUiFromOrder(orderRef.current);
    if (latestStatus === 'pending_payment') {
      setManualCheckNotice('Chưa ghi nhận giao dịch mới. Hệ thống vẫn đang tự động theo dõi.');
    }

    setIsCheckCooldown(true);
    if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
    cooldownTimer.current = setTimeout(() => {
      if (activeRef.current) setIsCheckCooldown(false);
    }, MANUAL_CHECK_COOLDOWN_MS);
  }, [isChecking, isCheckCooldown, handleCheckStatus]);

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
    setManualCheckNotice(null);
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
      if (activeRef.current) setIsRetryingNewPayment(false);
    }
  }, [paymentIntentId, currentOrder.id, onCheckStatus, onRetryNewPayment, onPaymentRenewed]);
  const isExpiredRetrying = isRetryingNewPayment;

  return {
    currentOrder,
    activeStatus: renewalReviewRequired ? 'review_required' as const : activeStatus,
    isOnline,
    isExpiredLocal,
    isChecking,
    isCheckCooldown,
    manualCheckNotice,
    isExpiredRetrying,
    renewalError,
    amountVnd,
    reference,
    expiresAt,
    checkoutUrl,
    qrPayload,
    accessDenied: deniedOrderId === initialOrder.id,
    handleCheckStatus,
    handleManualCheckStatus,
    handleExpiredTrigger,
    handleExpiredRefresh,
  };
}
