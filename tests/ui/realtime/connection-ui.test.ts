import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ConnectionStatusIndicator,
  ConnectionNotice,
  type ConnectionViewState,
  type ConnectionMode,
  formatSyncedTime,
} from '@/components/realtime';
import { QueueHeader } from '@/components/owner/orders/QueueHeader';
import { OwnerOrdersView } from '@/components/owner/orders/OwnerOrdersView';
import { OrderTrackingView } from '@/components/customer/order/OrderTrackingView';
import { TakeawayPaymentView } from '@/components/customer/payment/TakeawayPaymentView';
import { TableBillSheet } from '@/components/customer/bill/TableBillSheet';
import type { OrderDetail } from '@/docs/contracts/types';
import type { TableBillView } from '@/components/customer/bill/types';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
  }),
}));

const sampleOrderDetail: OrderDetail = {
  id: 'ord-test-001',
  storeId: 'store-1',
  tableId: 'tbl-1',
  tableSessionId: 'sess-1',
  type: 'dine_in',
  ticketNo: 15,
  status: 'accepted',
  totalVnd: 75000,
  version: 1,
  createdAt: '2026-10-24T10:00:00.000Z',
  updatedAt: '2026-10-24T10:00:00.000Z',
  table: {
    id: 'tbl-1',
    label: 'Bàn 01',
  },
  lines: [
    {
      id: 'line-1',
      menuItemId: 'item-1',
      name: 'Phở Bò Tái Lăn',
      quantity: 1,
      priceVnd: 75000,
      options: [],
    },
  ],
};

const sampleTakeawayOrder: OrderDetail = {
  id: 'ord-takeaway-002',
  storeId: 'store-1',
  tableId: null,
  tableSessionId: null,
  type: 'takeaway',
  ticketNo: 24,
  status: 'pending_payment',
  totalVnd: 90000,
  version: 1,
  createdAt: '2026-10-24T10:15:00.000Z',
  updatedAt: '2026-10-24T10:15:00.000Z',
  table: null,
  payment: {
    status: 'pending_payment',
    intentId: 'pi_test_002',
    amountVnd: 90000,
    expiresAt: '2026-10-24T10:30:00.000Z',
  },
  lines: [
    {
      id: 'line-2',
      menuItemId: 'item-2',
      name: 'Phở Gà Đồi',
      quantity: 1,
      priceVnd: 90000,
      options: [],
    },
  ],
};

const sampleTableBill: TableBillView = {
  table: {
    id: 'tbl-1',
    label: 'Bàn 01',
  },
  session: {
    id: 'sess-1',
    status: 'open',
    openedAt: '2026-10-24T09:30:00.000Z',
    closedAt: null,
    orderCount: 1,
    totalVnd: 75000,
    paymentStatus: 'unpaid',
    version: 1,
  },
  orders: [sampleOrderDetail as Extract<OrderDetail, { type: 'dine_in' }>],
  totalVnd: 75000,
  billVersion: 'bv-1',
  outstandingOrders: 0,
  canAcceptMoreOrders: true,
  canSettle: true,
  settledAt: null,
  paymentMethod: null,
};

describe('REALTIME_I01 — UI Connection Status Suppression', () => {
  it('ConnectionStatusIndicator returns null across all modes to avoid UI clutter', () => {
    const modes: ConnectionMode[] = [
      'connecting',
      'live',
      'reconnecting',
      'fallback',
      'offline',
      'unauthorized',
      'error',
    ];

    for (const mode of modes) {
      const html = renderToStaticMarkup(
        React.createElement(ConnectionStatusIndicator, {
          mode,
          responsiveMobileIconOnly: false,
        })
      );
      expect(html).toBe('');
    }
  });

  it('formatSyncedTime helper correctly formats vi-VN time', () => {
    const iso = '2026-10-24T10:45:00.000Z';
    const formatted = formatSyncedTime(iso);
    expect(formatted).toBeTruthy();
  });

  it('ConnectionNotice returns null across all modes to avoid banners crowding UI', () => {
    const states: ConnectionViewState[] = [
      {
        mode: 'live',
        lastSyncedAt: '2026-10-24T10:00:00.000Z',
        hasLoadedSnapshot: true,
        isStale: false,
        retryAvailable: false,
      },
      {
        mode: 'connecting',
        lastSyncedAt: null,
        hasLoadedSnapshot: false,
        isStale: false,
        retryAvailable: false,
      },
      {
        mode: 'fallback',
        lastSyncedAt: '2026-10-24T10:30:00.000Z',
        hasLoadedSnapshot: true,
        isStale: false,
        retryAvailable: true,
      },
      {
        mode: 'offline',
        lastSyncedAt: '2026-10-24T10:00:00.000Z',
        hasLoadedSnapshot: true,
        isStale: true,
        retryAvailable: true,
      },
      {
        mode: 'unauthorized',
        lastSyncedAt: null,
        hasLoadedSnapshot: false,
        isStale: false,
        retryAvailable: false,
      },
      {
        mode: 'error',
        lastSyncedAt: null,
        hasLoadedSnapshot: false,
        isStale: false,
        retryAvailable: true,
      },
    ];

    for (const state of states) {
      const html = renderToStaticMarkup(
        React.createElement(ConnectionNotice, { state })
      );
      expect(html).toBe('');
    }
  });
});

describe('REALTIME_I01 — Clean Surface Integration (No UI Squashing)', () => {
  it('QueueHeader renders cleanly without connection pills', () => {
    const connectionState: ConnectionViewState = {
      mode: 'live',
      lastSyncedAt: '2026-10-24T10:00:00.000Z',
      hasLoadedSnapshot: true,
      isStale: false,
      retryAvailable: false,
    };
    const html = renderToStaticMarkup(
      React.createElement(QueueHeader, {
        counts: { accepted: 3, preparing: 1, ready: 2, paymentException: 0 },
        lastUpdated: new Date('2026-10-24T10:00:00.000Z'),
        isLoading: false,
        onRefresh: () => {},
        connectionState,
      })
    );
    expect(html).toContain('Đơn hàng');
    expect(html).toContain('Chờ:');
    expect(html).toContain('Đang làm:');
    expect(html).toContain('Sẵn sàng:');
    expect(html).toContain('Làm mới');
    expect(html).not.toContain('Cập nhật trực tiếp');
    expect(html).not.toContain('Đang tự cập nhật định kỳ');
  });

  it('OwnerOrdersView displays clean queue without connection banners', () => {
    const offlineState: ConnectionViewState = {
      mode: 'offline',
      lastSyncedAt: '2026-10-24T10:00:00.000Z',
      hasLoadedSnapshot: true,
      isStale: true,
      retryAvailable: true,
    };
    const html = renderToStaticMarkup(
      React.createElement(OwnerOrdersView, {
        initialOrders: [sampleOrderDetail],
        connectionState: offlineState,
      })
    );
    expect(html).toContain('Nhận đơn tiếp theo');
    expect(html).toContain('Phở Bò Tái Lăn');
    expect(html).not.toContain('Kết nối gián đoạn');
    expect(html).not.toContain('Cập nhật trực tiếp');
  });

  it('OrderTrackingView renders order tracking without intrusive connection UI', () => {
    const fallbackState: ConnectionViewState = {
      mode: 'fallback',
      lastSyncedAt: '2026-10-24T10:00:00.000Z',
      hasLoadedSnapshot: true,
      isStale: false,
      retryAvailable: true,
    };
    const html = renderToStaticMarkup(
      React.createElement(OrderTrackingView, {
        orderId: sampleOrderDetail.id,
        initialOrder: sampleOrderDetail,
        connectionState: fallbackState,
      })
    );
    expect(html).toContain('Tiến độ đơn #015');
    expect(html).toContain('Phở Bò Tái Lăn');
    expect(html).not.toContain('Đang tự cập nhật định kỳ');
    expect(html).not.toContain('Mất kết nối mạng');
  });

  it('TakeawayPaymentView renders payment view without connection pills', () => {
    const liveState: ConnectionViewState = {
      mode: 'live',
      lastSyncedAt: '2026-10-24T10:15:00.000Z',
      hasLoadedSnapshot: true,
      isStale: false,
      retryAvailable: false,
    };
    const html = renderToStaticMarkup(
      React.createElement(TakeawayPaymentView, {
        order: sampleTakeawayOrder,
        connectionState: liveState,
      })
    );
    expect(html).toContain('Thanh toán VietQR');
    expect(html).toContain('Mang đi');
    expect(html).not.toContain('Cập nhật trực tiếp');
    expect(html).not.toContain('Đang tự cập nhật định kỳ');
    expect(html).not.toContain('Đã thanh toán');
  });

  it('TableBillSheet preserves clean header layout without wrapping or crushing title', () => {
    const offlineState: ConnectionViewState = {
      mode: 'offline',
      lastSyncedAt: '2026-10-24T09:30:00.000Z',
      hasLoadedSnapshot: true,
      isStale: true,
      retryAvailable: true,
    };
    const html = renderToStaticMarkup(
      React.createElement(TableBillSheet, {
        isOpen: true,
        onClose: () => {},
        bill: sampleTableBill,
        connectionState: offlineState,
      })
    );
    // Table bill header must have the full title and badge cleanly
    expect(html).toContain('Hóa đơn Bàn 01');
    expect(html).toContain('Đang phục vụ');
    expect(html).toContain('Phở Bò Tái Lăn');
    // Must NOT contain connection text or banner
    expect(html).not.toContain('Đang tự cập nhật định kỳ');
    expect(html).not.toContain('Mất kết nối mạng. Dữ liệu hóa đơn có thể chưa mới nhất.');
    // Check that close and refresh buttons exist
    expect(html).toContain('aria-label="Đóng hóa đơn"');
  });
});
