'use client';
import { useRef, useState } from 'react';
import type { OrderDetail } from '@contracts';
import { getCustomerOrderTracking, OrderApiError } from '@/features/orders/api-client';
import { useAuthorizedSnapshot } from './use-authorized-snapshot';

export function useOrderTrackingSnapshot(orderId: string, initialOrder: OrderDetail | null) {
  type View = { id: string; order: OrderDetail | null; fault: { code: string | null; message: string } | null; loaded: boolean };
  const initialView: View = { id: orderId, order: initialOrder?.id === orderId ? initialOrder : null, fault: null, loaded: false };
  const [view, setView] = useState<View>(initialView);
  const { order, fault, loaded } = view.id === orderId ? view : initialView;
  const [isRefreshing, setIsRefreshing] = useState(false);
  const currentOrder = useRef(initialOrder);
  const sync = useAuthorizedSnapshot<{ order: OrderDetail }>({
    scope: 'guest-order:' + orderId, audience: 'guest', maxFailures: 3, stopStatuses: [404],
    shouldPoll: snapshot => !['completed','cancelled'].includes(snapshot.order.status),
    fetchSnapshot: async signal => ({
      order: await getCustomerOrderTracking(orderId, signal),
    }),
    onSnapshot: ({ order: fresh }) => {
      if (fresh.id !== orderId) return;
      if (currentOrder.current && currentOrder.current.id === fresh.id && currentOrder.current.version > fresh.version) return;
      currentOrder.current = fresh;
      setView({ id: orderId, order: fresh, fault: null, loaded: true });
    },
    onError: err => {
      const denied = err instanceof OrderApiError && [401,403,404,410].includes(err.status);
      setView(previous => ({ id: orderId, order: denied ? null : previous.id === orderId ? previous.order : null,
        loaded: true,
        fault: { code: err instanceof OrderApiError ? err.error.code : null,
          message: err instanceof OrderApiError ? err.error.message : 'Mất kết nối mạng. Đang thử cập nhật lại.' } }));
    },
  });
  const loadOrder = async (manual = false) => {
    if (manual) { setIsRefreshing(true); }
    try { await sync.retry(); } finally { if (manual) setIsRefreshing(false); }
  };
  return {
    order, errorMessage: fault?.message ?? null, errorCode: fault?.code ?? null,
    isLoading: !order && !loaded,
    isRefreshing, loadOrder, connectionState: sync.state,
  };
}
