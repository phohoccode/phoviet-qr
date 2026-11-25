'use client';

import { useEffect, type Dispatch, type SetStateAction } from 'react';
import type { OrderDetail, QRResolution } from '../../../../docs/contracts/types';
import { getCustomerOrderTracking } from '@/features/orders/api-client';
import {
  isTerminalOrderStatus,
  saveActiveOrderSummary,
  subscribeActiveOrder,
  type ActiveOrderSummary,
} from './active-order-storage';

export function toActiveOrderSummary(
  order: OrderDetail,
  fallbackTableLabel?: string,
  fallbackSessionId?: string,
  updatedAt = order.updatedAt,
): ActiveOrderSummary {
  return {
    id: order.id,
    ticketNo: order.ticketNo ?? 0,
    status: order.status,
    itemCount: order.itemCount,
    totalVnd: order.totalVnd,
    tableLabel: fallbackTableLabel ?? (order.type === 'dine_in' ? order.table.label : undefined),
    sessionId: order.type === 'dine_in' ? order.tableSessionId : fallbackSessionId,
    updatedAt,
  };
}

interface UseActiveOrderSyncInput {
  qrCode: string;
  activeOrder: ActiveOrderSummary | null;
  resolution: QRResolution | null | undefined;
  setActiveOrder: Dispatch<SetStateAction<ActiveOrderSummary | null>>;
  pollEnabled?: boolean;
}

/**
 * Keeps the customer order summary current across tabs, visibility changes,
 * and the background tracking interval. The hook owns effect cleanup and
 * aborts an in-flight read when the tracked order changes or unmounts.
 */
export function useActiveOrderSync({
  qrCode,
  activeOrder,
  resolution,
  setActiveOrder,
  pollEnabled = true,
}: UseActiveOrderSyncInput): void {
  useEffect(() => subscribeActiveOrder(setActiveOrder), [setActiveOrder]);

  useEffect(() => {
    if (!pollEnabled || !activeOrder || isTerminalOrderStatus(activeOrder.status)) return;

    const controller = new AbortController();
    const orderId = activeOrder.id;
    const fallbackTableLabel = activeOrder.tableLabel;
    const fallbackSessionId = activeOrder.sessionId;
    const tableLabel = resolution?.type === 'table' ? resolution.table.label : undefined;
    let inFlight = false;

    const syncActiveOrder = async () => {
      if (inFlight || controller.signal.aborted) return;
      inFlight = true;
      try {
        const fresh = await getCustomerOrderTracking(orderId, controller.signal);
        if (controller.signal.aborted) return;
        const summary = toActiveOrderSummary(
          fresh,
          tableLabel ?? fresh.table?.label ?? fallbackTableLabel,
          fresh.type === 'dine_in' ? fresh.tableSessionId : fallbackSessionId,
          new Date().toISOString(),
        );
        setActiveOrder(summary);
        saveActiveOrderSummary(summary, qrCode);
      } catch {
        // Background refresh is best-effort; the visible order remains stable.
      } finally {
        inFlight = false;
      }
    };

    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) void syncActiveOrder();
    };
    const refreshOnFocus = () => {
      if (navigator.onLine) void syncActiveOrder();
    };
    const intervalId = window.setInterval(refreshIfVisible, 6000);

    document.addEventListener('visibilitychange', refreshIfVisible);
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      window.removeEventListener('focus', refreshOnFocus);
    };
  }, [activeOrder, pollEnabled, qrCode, resolution, setActiveOrder]);
}
