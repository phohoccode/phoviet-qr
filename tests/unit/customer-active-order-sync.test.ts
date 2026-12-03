import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearActiveOrderSummary,
  getActiveOrderSummary,
  saveActiveOrderSummary,
  subscribeActiveOrder,
  type ActiveOrderSummary,
} from '@/components/customer/order/active-order-storage';
import { toActiveOrderSummary } from '@/components/customer/order/use-active-order-sync';
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type OrderDetail,
} from '@contracts';

const timestamp = '2026-10-28T03:00:00.000Z';

function dineInOrder(): OrderDetail {
  return {
    id: 'c0300000-0000-4000-8000-000000000021',
    storeId: 's0300000-0000-4000-8000-000000000021',
    totalVnd: 45000,
    itemCount: 2,
    createdAt: timestamp,
    updatedAt: timestamp,
    version: 3,
    ticketNo: 12,
    serviceDate: '2026-10-28',
    acceptedAt: timestamp,
    status: 'preparing',
    statusLabel: ORDER_STATUS_LABELS.preparing,
    fulfillmentStatus: 'preparing',
    type: 'dine_in',
    tableSessionId: 'f0300000-0000-4000-8000-000000000021',
    table: { id: 't0300000-0000-4000-8000-000000000021', label: 'Bàn 5' },
    paymentStatus: 'unpaid',
    lines: [],
    note: null,
    payment: {
      kind: 'table_session',
      tableSessionId: 'f0300000-0000-4000-8000-000000000021',
      intentId: null,
      intentStatus: null,
      reconciliationRequired: false,
      amountVnd: 45000,
      currency: 'VND',
      updatedAt: timestamp,
      status: 'unpaid',
      statusLabel: PAYMENT_STATUS_LABELS.unpaid,
    },
  };
}

describe('toActiveOrderSummary', () => {
  it('maps the dine-in table and session fields', () => {
    const summary = toActiveOrderSummary(dineInOrder(), undefined, 'fallback-session');

    expect(summary).toMatchObject({
      id: 'c0300000-0000-4000-8000-000000000021',
      ticketNo: 12,
      status: 'preparing',
      itemCount: 2,
      totalVnd: 45000,
      tableLabel: 'Bàn 5',
      sessionId: 'f0300000-0000-4000-8000-000000000021',
    });
    expect(Number.isNaN(Date.parse(summary.updatedAt))).toBe(false);
  });

  it('preserves the current QR table label when the caller supplies it', () => {
    expect(toActiveOrderSummary(dineInOrder(), 'Current QR label').tableLabel).toBe('Current QR label');
  });

  it('uses caller fallbacks for takeaway orders without table/session data', () => {
    const order = {
      ...dineInOrder(),
      id: 'c0300000-0000-4000-8000-000000000022',
      type: 'takeaway' as const,
      tableSessionId: null,
      table: null,
      status: 'pending_payment' as const,
      statusLabel: ORDER_STATUS_LABELS.pending_payment,
      fulfillmentStatus: 'awaiting_preparation' as const,
      ticketNo: null,
      serviceDate: null,
      acceptedAt: null,
      paymentStatus: 'pending' as const,
      payment: {
        kind: 'takeaway' as const,
        intentId: 'i0300000-0000-4000-8000-000000000022',
        expiresAt: timestamp,
        intentStatus: 'pending' as const,
        reconciliationRequired: false,
        checkoutUrl: null,
        qrPayload: null,
        amountVnd: 45000,
        currency: 'VND' as const,
        updatedAt: timestamp,
        status: 'pending' as const,
        statusLabel: PAYMENT_STATUS_LABELS.pending,
      },
    } satisfies OrderDetail;

    const summary = toActiveOrderSummary(order, 'Mang về', 'unused-session');

    expect(summary).toMatchObject({
      id: order.id,
      ticketNo: 0,
      status: 'pending_payment',
      tableLabel: 'Mang về',
      sessionId: 'unused-session',
    });
  });
});

describe('active-order-storage multi-store QR isolation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('isolates sessionStorage keys and broadcast events per qrCode without leaking across stores', () => {
    const store = new Map<string, string>();
    const listeners = new Map<string, Set<(e: Event) => void>>();
    const mockWindow = {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
      addEventListener: (type: string, fn: (e: Event) => void) => {
        const set = listeners.get(type) ?? new Set();
        set.add(fn);
        listeners.set(type, set);
      },
      removeEventListener: (type: string, fn: (e: Event) => void) => {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent: (event: Event) => {
        for (const fn of listeners.get(event.type) ?? []) {
          fn(event);
        }
        return true;
      },
    };
    vi.stubGlobal('window', mockWindow);

    const storeAEvents: Array<ActiveOrderSummary | null> = [];
    const storeBEvents: Array<ActiveOrderSummary | null> = [];
    const unsubA = subscribeActiveOrder((s) => storeAEvents.push(s), 'qr-store-a');
    const unsubB = subscribeActiveOrder((s) => storeBEvents.push(s), 'qr-store-b');

    const orderA: ActiveOrderSummary = {
      id: 'order-a',
      ticketNo: 1,
      status: 'accepted',
      itemCount: 1,
      totalVnd: 50000,
    };
    const orderB: ActiveOrderSummary = {
      id: 'order-b',
      ticketNo: 2,
      status: 'preparing',
      itemCount: 2,
      totalVnd: 90000,
    };

    saveActiveOrderSummary(orderA, 'qr-store-a');
    saveActiveOrderSummary(orderB, 'qr-store-b');

    expect(store.has('pv_active_order')).toBe(false);
    expect(getActiveOrderSummary('qr-store-a')?.id).toBe('order-a');
    expect(getActiveOrderSummary('qr-store-b')?.id).toBe('order-b');
    expect(storeAEvents).toEqual([orderA]);
    expect(storeBEvents).toEqual([orderB]);

    clearActiveOrderSummary('qr-store-a');
    expect(getActiveOrderSummary('qr-store-a')).toBeNull();
    expect(getActiveOrderSummary('qr-store-b')?.id).toBe('order-b');
    expect(storeAEvents).toEqual([orderA, null]);
    expect(storeBEvents).toEqual([orderB]);

    unsubA();
    unsubB();
  });
});
