import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CustomerSessionOrderHistory } from '../../../src/components/customer/order/CustomerSessionOrderHistory';
import { CustomerActiveOrderCard } from '../../../src/components/customer/CustomerActiveOrderCard';
import type { CustomerSessionOrderHistory as SessionHistory } from '../../../docs/contracts/types';
import type { ActiveOrderSummary } from '../../../src/components/customer/order/active-order-storage';

const order = (number: number, status: SessionHistory['orders'][number]['status']): SessionHistory['orders'][number] => ({
  id: `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`,
  ticketNo: number,
  serviceDate: '2026-11-24',
  acceptedAt: `2026-11-24T10:${String(number).padStart(2, '0')}:00Z`,
  createdAt: `2026-11-24T10:${String(number).padStart(2, '0')}:00Z`,
  updatedAt: `2026-11-24T10:${String(number).padStart(2, '0')}:00Z`,
  status,
  statusLabel: status === 'cancelled' ? 'Đã hủy' : status === 'ready' ? 'Sẵn sàng' : 'Đang làm',
  fulfillmentStatus: status === 'cancelled' ? 'cancelled' : status === 'ready' ? 'ready' : 'preparing',
  itemCount: 1,
  note: null,
  lines: [{ id: `10000000-0000-4000-8000-${String(number).padStart(12, '0')}`, name: `Phở ${number}`, variantName: null, optionNames: [], quantity: 1, note: null }],
});

const sampleActiveOrder: ActiveOrderSummary = {
  id: 'order-uuid-015',
  ticketNo: 15,
  status: 'preparing',
  itemCount: 1,
  totalVnd: 35000,
  tableLabel: 'Bàn 01',
  sessionId: 'session-uuid-1',
  updatedAt: '2026-11-24T10:15:00Z',
};

describe('C02 customer session order history', () => {
  it('renders every call in newest-first order with its original status', () => {
    const history: SessionHistory = {
      sessionId: '20000000-0000-4000-8000-000000000001',
      sessionStatus: 'open',
      orders: [order(15, 'preparing'), order(14, 'ready'), order(13, 'cancelled'), order(12, 'completed')],
      nextCursor: null,
    };
    const html = renderToStaticMarkup(React.createElement(CustomerSessionOrderHistory, { history }));
    expect(html).toContain('Các lượt gọi món trong phiên');
    expect(html).toContain('Lượt #015');
    expect(html).toContain('Đã hủy');
    expect(html.indexOf('Lượt #015')).toBeLessThan(html.indexOf('Lượt #014'));
    expect(html.indexOf('Lượt #014')).toBeLessThan(html.indexOf('Lượt #013'));
    expect(html.indexOf('Lượt #013')).toBeLessThan(html.indexOf('Lượt #012'));
    expect(html).not.toContain('totalVnd');
    expect(html).not.toContain('Thanh toán');
  });

  it('keeps a closed session history visible', () => {
    const history: SessionHistory = {
      sessionId: '20000000-0000-4000-8000-000000000001',
      sessionStatus: 'closed',
      orders: [order(15, 'completed')],
      nextCursor: null,
    };
    const html = renderToStaticMarkup(React.createElement(CustomerSessionOrderHistory, { history }));
    expect(html).toContain('Đã kết thúc');
    expect(html).toContain('Lượt #015');
  });

  it('renders as a bottom sheet drawer when isOpen=true and null when isOpen=false', () => {
    const history: SessionHistory = {
      sessionId: '20000000-0000-4000-8000-000000000001',
      sessionStatus: 'open',
      orders: [order(15, 'preparing'), order(14, 'preparing')],
      nextCursor: null,
    };
    const openHtml = renderToStaticMarkup(
      React.createElement(CustomerSessionOrderHistory, {
        history,
        isOpen: true,
        tableLabel: 'Bàn 01',
      })
    );
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('Các lượt gọi món trong phiên');
    expect(openHtml).toContain('Bàn 01 · 2 lượt gọi trong phiên');
    expect(openHtml).toContain('Lượt #015');

    const closedHtml = renderToStaticMarkup(
      React.createElement(CustomerSessionOrderHistory, {
        history,
        isOpen: false,
      })
    );
    expect(closedHtml).toBe('');
  });

  it('CustomerActiveOrderCard displays single order with "Xem đơn" when ordersCount <= 1', () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerActiveOrderCard, {
        activeOrder: sampleActiveOrder,
        ordersCount: 1,
        tableLabel: 'Bàn 01',
        onTrack: () => {},
      })
    );
    expect(html).toContain('Đơn #015');
    expect(html).toContain('Đang làm');
    expect(html).toContain('Xem đơn');
    expect(html).not.toContain('Xem các lượt gọi');
  });

  it('CustomerActiveOrderCard displays multi-order summary with "Xem các lượt gọi" when ordersCount > 1', () => {
    const html = renderToStaticMarkup(
      React.createElement(CustomerActiveOrderCard, {
        activeOrder: sampleActiveOrder,
        ordersCount: 4,
        tableLabel: 'Bàn 01',
        onTrack: () => {},
        onViewAllOrders: () => {},
      })
    );
    expect(html).toContain('4 lượt gọi món');
    expect(html).toContain('Bàn 01 · 4 lượt trong phiên hiện tại');
    expect(html).toContain('Đang làm');
    expect(html).toContain('Xem các lượt gọi');
    expect(html).not.toContain('Xem đơn</span>');
  });
});
