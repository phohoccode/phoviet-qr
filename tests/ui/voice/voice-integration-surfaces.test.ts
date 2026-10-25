import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueueHeader } from '@/components/owner/orders/QueueHeader';
import { OwnerShell } from '@/components/owner/OwnerShell';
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

const sampleOrder: OrderDetail = {
  id: 'ord-voice-test-01',
  storeId: 'store-1',
  tableId: 'tbl-1',
  tableSessionId: 'sess-1',
  type: 'dine_in',
  ticketNo: 42,
  status: 'accepted',
  totalVnd: 65000,
  version: 1,
  createdAt: '2026-10-24T10:00:00.000Z',
  updatedAt: '2026-10-24T10:00:00.000Z',
  table: {
    id: 'tbl-1',
    label: 'Bàn 05',
  },
  lines: [
    {
      id: 'line-1',
      menuItemId: 'item-1',
      name: 'Phở Tái Nạm',
      quantity: 1,
      priceVnd: 65000,
      options: [],
    },
  ],
};

const sampleTakeawayOrder: OrderDetail = {
  id: 'ord-voice-test-02',
  storeId: 'store-1',
  tableId: null,
  tableSessionId: null,
  type: 'takeaway',
  ticketNo: 88,
  status: 'pending_payment',
  totalVnd: 70000,
  version: 1,
  createdAt: '2026-10-24T10:00:00.000Z',
  updatedAt: '2026-10-24T10:00:00.000Z',
  lines: [
    {
      id: 'line-2',
      menuItemId: 'item-2',
      name: 'Phở Gà Ta',
      quantity: 1,
      priceVnd: 70000,
      options: [],
    },
  ],
};

const sampleBill: TableBillView = {
  table: {
    id: 'tbl-1',
    label: 'Bàn 05',
  },
  session: {
    id: 'sess-1',
    status: 'open',
    paymentStatus: 'unpaid',
    openedAt: '2026-10-24T10:00:00.000Z',
    closedAt: null,
    orderCount: 1,
    totalVnd: 65000,
    version: 1,
  },
  orders: [sampleOrder as Extract<OrderDetail, { type: 'dine_in' }>],
  totalVnd: 65000,
  billVersion: 'bv-1',
  outstandingOrders: 0,
  canAcceptMoreOrders: true,
  canSettle: true,
  settledAt: null,
  paymentMethod: null,
};

describe('Voice Integration Surfaces — Layout & Presence Verification (VOICE — I02)', () => {
  it('1. QueueHeader (Owner Dashboard) includes VoiceControlPill next to Refresh', () => {
    const html = renderToStaticMarkup(
      React.createElement(QueueHeader, {
        counts: { accepted: 2, preparing: 1, ready: 0, paymentException: 0 },
        lastUpdated: new Date('2026-10-24T10:00:00.000Z'),
        isLoading: false,
        onRefresh: () => {},
      })
    );

    expect(html).toContain('data-audience="owner"');
    expect(html).toContain('Âm thanh: Tắt');
    expect(html).toContain('Làm mới');
  });

  it('2. OwnerShell Tab 4 (Settings) includes VoiceNotificationSettingsCard', () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerShell, {
        storeName: 'Phở Việt Nam',
        orders: [],
        initialTab: 'settings',
      })
    );

    expect(html).toContain('data-testid="voice-settings-card"');
    expect(html).toContain('Âm báo &amp; Giọng nói');
    expect(html).toContain('Thử giọng đọc');
  });

  it('3. OrderTrackingView (Guest Dine-in) includes VoiceControlPill in navigation header', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderTrackingView, {
        orderId: 'ord-voice-test-01',
        initialOrder: sampleOrder,
      })
    );

    expect(html).toContain('data-audience="guest"');
    expect(html).toContain('Âm thanh: Tắt');
    expect(html).toContain('Làm mới');
  });

  it('4. TakeawayPaymentView (Guest Takeaway) includes VoiceControlPill in header', () => {
    const html = renderToStaticMarkup(
      React.createElement(TakeawayPaymentView, {
        order: sampleTakeawayOrder,
      })
    );

    expect(html).toContain('data-audience="guest"');
    expect(html).toContain('Âm thanh: Tắt');
    expect(html).toContain('Mang đi');
  });

  it('5. TableBillSheet (Guest Dine-in Bill) includes VoiceControlPill in sheet header', () => {
    const html = renderToStaticMarkup(
      React.createElement(TableBillSheet, {
        isOpen: true,
        onClose: () => {},
        bill: sampleBill,
        onRefresh: () => {},
      })
    );

    expect(html).toContain('data-audience="guest"');
    expect(html).toContain('Âm thanh: Tắt');
    expect(html).toContain('Đóng hóa đơn');
  });
});
