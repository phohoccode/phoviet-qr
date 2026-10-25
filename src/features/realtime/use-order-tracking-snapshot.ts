'use client';
import { useRef, useState } from 'react';
import type { OrderDetail } from '@contracts';
import { getCustomerOrderTracking, getPrivateOrderTracking, OrderApiError } from '@/features/orders/api-client';
import { isPaymentReviewRequired } from '@/lib/validations/orders';
import { useAuthorizedSnapshot } from './use-authorized-snapshot';

/** Private pickup GET remains separate from public projection. Bounded delivery
 * retries never synthesize credentials or substitute ticket/payment identifiers.
 */
export function useOrderTrackingSnapshot(orderId: string, initialOrder: OrderDetail | null) {
  type View = { id: string; order: OrderDetail | null; pickupCode: string | null; pickupMessage: string | null; fault: { code: string | null; message: string } | null; loaded: boolean };
  const initialView: View = { id: orderId, order: initialOrder?.id === orderId ? initialOrder : null, pickupCode: null, pickupMessage: null, fault: null, loaded: false };
  const [view, setView] = useState<View>(initialView);
  const { order, pickupCode, pickupMessage, fault, loaded } = view.id === orderId ? view : initialView;
  const [isRefreshing, setIsRefreshing] = useState(false);
  const attempts = useRef({ id: orderId, count: 0 });
  const currentOrder = useRef(initialOrder);
  const sync = useAuthorizedSnapshot<{ order: OrderDetail; code: string | null; failed: boolean }>({
    scope: 'guest-order:' + orderId, audience: 'guest', maxFailures: 3, stopStatuses: [404],
    shouldPoll: snapshot => !['completed','cancelled'].includes(snapshot.order.status),
    onResume: () => { attempts.current = { id: orderId, count: 0 }; },
    fetchSnapshot: async signal => {
      if (attempts.current.id !== orderId) attempts.current = { id: orderId, count: 0 };
      let resolved: OrderDetail; let code: string | null = null; let failed = false;
      if (attempts.current.count < 5) {
        try {
          const privateView = await getPrivateOrderTracking(orderId, signal);
          resolved = privateView.order; code = privateView.pickup?.code ?? null;
        } catch {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          attempts.current.count++; failed = true;
          resolved = await getCustomerOrderTracking(orderId, signal);
        }
      } else resolved = await getCustomerOrderTracking(orderId, signal);
      return { order: resolved, code, failed };
    },
    onSnapshot: ({ order: fresh, code, failed }) => {
      if (fresh.id !== orderId) return;
      if (currentOrder.current && currentOrder.current.id === fresh.id && currentOrder.current.version > fresh.version) return;
      currentOrder.current = fresh;
      const held = isPaymentReviewRequired(fresh);
      const eligible = fresh.type === 'takeaway' && !held && ['accepted','preparing','ready'].includes(fresh.status);
      let message: string | null = null;
      if (eligible && !code) {
        if (!failed && attempts.current.count < 5) attempts.current.count++;
        message = failed || attempts.current.count >= 5
          ? 'Chưa tải được mã nhận món. Bấm Làm mới để thử lại hoặc liên hệ quầy.'
          : 'Mã nhận món chưa sẵn sàng. Hệ thống sẽ thử lại; bạn có thể bấm Làm mới.';
      } else attempts.current.count = 0;
      setView({ id: orderId, order: fresh, pickupCode: eligible ? code : null, pickupMessage: message, fault: null, loaded: true });
    },
    onError: err => {
      const denied = err instanceof OrderApiError && [401,403,404,410].includes(err.status);
      setView(previous => ({ id: orderId, order: denied ? null : previous.id === orderId ? previous.order : null,
        pickupCode: null, loaded: true, pickupMessage: 'Chưa tải được mã nhận món. Bấm Làm mới để thử lại hoặc liên hệ quầy.',
        fault: { code: err instanceof OrderApiError ? err.error.code : null,
          message: err instanceof OrderApiError ? err.error.message : 'Mất kết nối mạng. Đang thử cập nhật lại.' } }));
    },
  });
  const loadOrder = async (manual = false) => {
    if (manual) { attempts.current = { id: orderId, count: 0 }; setIsRefreshing(true); }
    try { await sync.retry(); } finally { if (manual) setIsRefreshing(false); }
  };
  return {
    order, pickupCode, pickupMessage, errorMessage: fault?.message ?? null, errorCode: fault?.code ?? null,
    isLoading: !order && !loaded,
    isLoadingPickup: !loaded && Boolean(order?.type === 'takeaway' && !isPaymentReviewRequired(order)),
    isRefreshing, loadOrder, connectionState: sync.state,
  };
}
