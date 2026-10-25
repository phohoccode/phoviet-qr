import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OwnerOrdersView } from '@/components/owner/orders/OwnerOrdersView';
import { OrderDetailPanel } from '@/components/owner/orders/OrderDetailPanel';
import type { OrderDetail } from '../../../docs/contracts/types';

describe('Owner Orders — Scrollable & Bounded Viewport Layout QA', () => {
  const sampleOrder: OrderDetail = {
    id: 'c3020000-0000-4000-8000-000000000001',
    storeId: 'store-01',
    type: 'dine_in',
    tableSessionId: 'sess-01',
    table: { id: 'tbl-01', label: 'Bàn 01' },
    status: 'accepted',
    statusLabel: 'Chờ làm',
    fulfillmentStatus: 'awaiting_preparation',
    paymentStatus: 'unpaid',
    ticketNo: 3,
    serviceDate: '2026-10-25',
    acceptedAt: '2026-10-25T08:00:00Z',
    totalVnd: 50000,
    itemCount: 1,
    createdAt: '2026-10-25T08:00:00Z',
    updatedAt: '2026-10-25T08:00:00Z',
    version: 1,
    lines: [
      {
        id: 'line-01',
        orderId: 'c3020000-0000-4000-8000-000000000001',
        menuItemId: 'item-01',
        name: 'Phở bò tái lăn',
        variantName: 'Tô vừa',
        quantity: 1,
        unitPriceVnd: 50000,
        lineTotalVnd: 50000,
        options: [],
        note: null,
      },
    ],
  };

  it('1. OwnerOrdersView renders order list within a bounded flex scroll container with custom-scrollbar', () => {
    const html = renderToStaticMarkup(
      React.createElement(OwnerOrdersView, {
        initialOrders: [sampleOrder],
      })
    );

    // Root container must have min-h-0 and overflow-hidden to prevent sprawling
    expect(html).toContain('min-h-0');
    expect(html).toContain('overflow-hidden');

    // Order list container must have overflow-y-auto and custom-scrollbar
    expect(html).toContain('overflow-y-auto');
    expect(html).toContain('custom-scrollbar');

    // Must contain ticket #003
    expect(html).toContain('#003');
  });

  it('2. OrderDetailPanel renders empty state without exceeding parent bounds', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderDetailPanel, {
        order: null,
      })
    );

    expect(html).toContain('Chưa chọn đơn hàng');
    expect(html).toContain('min-h-0');
    expect(html).toContain('overflow-hidden');
  });

  it('3. OrderDetailPanel renders item details with dedicated internal scroll and sticky header/footer', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderDetailPanel, {
        order: sampleOrder,
      })
    );

    expect(html).toContain('Phở bò tái lăn — Tô vừa');
    expect(html).toContain('Chi tiết món (1 phần)');
    expect(html).toContain('overflow-y-auto');
    expect(html).toContain('custom-scrollbar');
    expect(html).toContain('Tổng tiền:');
    expect(html).toContain('50.000 đ');
  });
});
