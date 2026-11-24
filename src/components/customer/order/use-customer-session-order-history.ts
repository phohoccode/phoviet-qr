'use client';

import { useState } from 'react';
import type { CustomerSessionOrderHistory } from '@contracts';
import { fetchPublicSessionOrderHistory, MenuApiError } from '@/features/customer/api-client';
import { useAuthorizedSnapshot } from '@/features/realtime/use-authorized-snapshot';
import type { ConnectionViewState } from '@/features/realtime/types';
import { soundManager } from '@/lib/audio/sound-manager';
import { soundDeduplicator } from '@/lib/audio/sound-deduplicator';

export interface CustomerSessionOrderHistoryState {
  history: CustomerSessionOrderHistory | null;
  isLoading: boolean;
  isStale: boolean;
  errorMessage: string | null;
  errorCode: string | null;
  refetch: () => Promise<void>;
  connectionState: ConnectionViewState;
  isLoadingMore: boolean;
  loadMore: () => Promise<void>;
}

export function useCustomerSessionOrderHistory({
  qrCode,
  sessionId,
  enabled = true,
}: {
  qrCode: string;
  sessionId?: string;
  enabled?: boolean;
}): CustomerSessionOrderHistoryState {
  const key = `${qrCode}:${sessionId ?? ''}`;
  const [historyState, setHistoryState] = useState<{ key: string; value: CustomerSessionOrderHistory | null }>({ key: '', value: null });
  const [fault, setFault] = useState<{ key: string; code: string; message: string } | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const history = historyState.key === key ? historyState.value : null;
  const currentFault = fault?.key === key ? fault : null;
  const sync = useAuthorizedSnapshot({
    scope: `guest-session-orders:${key}`,
    audience: 'guest',
    enabled: enabled && Boolean(qrCode && sessionId),
    pollMs: 8000,
    fetchSnapshot: signal => fetchPublicSessionOrderHistory(qrCode, { sessionId, limit: 50 }, signal),
    onSnapshot: next => {
      setHistoryState(previous => {
        const current = previous.key === key ? previous.value : null;
        if (!current && next.orders.length > 0) {
          soundDeduplicator.seedBaseline(next.orders.map(o => `order-ready:${o.id}`));
        } else if (current) {
          for (const order of next.orders) {
            if (order.status === 'ready') {
              if (soundDeduplicator.checkAndMark(`order-ready:${order.id}`)) {
                void soundManager.playOrderReady('customer');
              }
            }
          }
        }
        const unchanged = current?.sessionId === next.sessionId && current.orders.length === next.orders.length &&
          current.orders.every((order, index) => order.id === next.orders[index]?.id && order.updatedAt === next.orders[index]?.updatedAt);
        return { key, value: unchanged ? current : next };
      });
      setFault(null);
    },
    onError: error => {
      setFault({
        key,
        code: error instanceof MenuApiError ? error.error.code : 'NETWORK_ERROR',
        message: error instanceof MenuApiError ? error.error.message : 'Mất kết nối với hệ thống. Đang thử cập nhật lại.',
      });
    },
  });
  const loadMore = async () => {
    if (isLoadingMore || !history?.nextCursor || !sessionId) return;
    setIsLoadingMore(true);
    try {
      const next = await fetchPublicSessionOrderHistory(qrCode, { sessionId, limit: 50, cursor: history.nextCursor });
      setHistoryState(previous => {
        if (previous.key !== key || !previous.value || previous.value.sessionId !== next.sessionId) return previous;
        const known = new Set(previous.value.orders.map(order => order.id));
        return {
          key,
          value: {
            ...next,
            orders: [...previous.value.orders, ...next.orders.filter(order => !known.has(order.id))],
          },
        };
      });
    } catch (error) {
      setFault({
        key,
        code: error instanceof MenuApiError ? error.error.code : 'NETWORK_ERROR',
        message: error instanceof MenuApiError ? error.error.message : 'Không thể tải thêm lượt gọi món.',
      });
    } finally {
      setIsLoadingMore(false);
    }
  };
  return {
    history,
    isLoading: enabled && Boolean(sessionId) && !sync.state.hasLoadedSnapshot && !currentFault,
    isStale: sync.isStale,
    errorMessage: currentFault?.message ?? null,
    errorCode: currentFault?.code ?? null,
    refetch: sync.retry,
    connectionState: sync.state,
    isLoadingMore,
    loadMore,
  };
}
